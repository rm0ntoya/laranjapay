import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarBroadcastEmail } from '@/services/broadcast-email';
import { Route } from './broadcast-email';

vi.mock('@/lib/email/send', () => ({
  sendBroadcastEmail: vi.fn(async () => {}),
}));

const handlers = Route.options.server!.handlers as unknown as { POST: (args: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function makeRequest(headers: Record<string, string> = {}): Request {
  return new Request('https://app.example/api/cron/broadcast-email', {
    method: 'POST',
    headers,
  });
}

describe('POST /api/cron/broadcast-email', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    delete process.env.QSTASH_CURRENT_SIGNING_KEY;
    delete process.env.QSTASH_NEXT_SIGNING_KEY;
    process.env.APP_URL = 'https://app.example';
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.CRON_SECRET;
  });

  // Este endpoint é chamado pelo QStash, NÃO por um admin logado — não usa
  // adminMiddleware/sessão. Autenticação é por assinatura QStash (ou, em dev/local
  // sem chaves QStash configuradas, por CRON_SECRET). Mesmo padrão de
  // /api/cron/broadcast-whatsapp (Task 3).
  it('retorna 401 quando CRON_SECRET está configurado e o header authorization não bate', async () => {
    process.env.CRON_SECRET = 'super-secret';
    const res = await POST({ request: makeRequest({ authorization: 'Bearer wrong' }) });
    expect(res.status).toBe(401);
  });

  it('autoriza com o CRON_SECRET correto (fallback quando não há chaves QStash configuradas)', async () => {
    process.env.CRON_SECRET = 'super-secret';
    const res = await POST({ request: makeRequest({ authorization: 'Bearer super-secret' }) });
    expect(res.status).toBe(200);
  });

  it('sem CRON_SECRET nem chaves QStash, não bloqueia (mesmo comportamento dos demais crons deste diretório)', async () => {
    const res = await POST({ request: makeRequest() });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
  });

  it('retorna active:false quando não há broadcast queued/sending', async () => {
    const res = await POST({ request: makeRequest() });
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, active: false });
  });

  it('processa um lote do broadcast ativo mais antigo e retorna os contadores', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    await createUser();
    const broadcast = await criarBroadcastEmail(testDb, {
      adminId: admin.id, subject: 'oi', htmlBody: '<p>oi</p>',
    });

    const res = await POST({ request: makeRequest() });
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.active).toBe(true);
    expect(body.broadcastId).toBe(broadcast.id);
    expect(body.sent).toBe(2);
    expect(body.status).toBe('done');
  });
});
