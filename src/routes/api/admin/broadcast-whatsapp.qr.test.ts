import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';

vi.mock('@/lib/session', () => ({ getUserId: vi.fn() }));

import { getUserId } from '@/lib/session';
import { Route } from './broadcast-whatsapp.qr';

const handlers = Route.options.server!.handlers as unknown as { GET: () => Promise<Response> };
const GET = handlers.GET;

describe('GET /api/admin/broadcast-whatsapp/qr', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    process.env.WHATSAPP_SERVICE_URL = 'https://ec2.example.com';
    process.env.WHATSAPP_SERVICE_API_KEY = 'test-key';
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(getUserId).mockReset();
  });

  it('retorna 401 quando não há sessão', async () => {
    vi.mocked(getUserId).mockResolvedValue(undefined);
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('retorna 403 pra usuário comum (não-admin)', async () => {
    const { user } = await createUser({ role: 'user' });
    vi.mocked(getUserId).mockResolvedValue(user.id);
    const res = await GET();
    expect(res.status).toBe(403);
  });

  it('faz proxy do PNG do QR pra admin, sem vazar a api key pro browser', async () => {
    const { user } = await createUser({ role: 'admin' });
    vi.mocked(getUserId).mockResolvedValue(user.id);
    const pngBytes = new Uint8Array([1, 2, 3]);
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: async () => pngBytes.buffer,
    });
    vi.stubGlobal('fetch', mockFetch);

    const res = await GET();

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/png');
    const bodyBuf = new Uint8Array(await res.arrayBuffer());
    expect(Array.from(bodyBuf)).toEqual([1, 2, 3]);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe('https://ec2.example.com/sessions/admin-broadcast/qr');
    expect(opts.headers['x-api-key']).toBe('test-key');
    // a resposta HTTP não deve conter a api key em nenhum header exposto ao browser
    expect(res.headers.get('x-api-key')).toBeNull();
  });

  it('retorna 502 quando o EC2 não tem QR pendente pra sessão', async () => {
    const { user } = await createUser({ role: 'admin' });
    vi.mocked(getUserId).mockResolvedValue(user.id);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));

    const res = await GET();
    expect(res.status).toBe(502);
  });

  it('retorna 502 quando WHATSAPP_SERVICE_URL não está configurada', async () => {
    const { user } = await createUser({ role: 'admin' });
    vi.mocked(getUserId).mockResolvedValue(user.id);
    delete process.env.WHATSAPP_SERVICE_URL;

    const res = await GET();
    expect(res.status).toBe(502);
  });
});
