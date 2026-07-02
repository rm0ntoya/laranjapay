import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users, linkAssets } from '@/db/schema';
import { criarBroadcastWhatsapp } from '@/services/broadcast-whatsapp';
import { Route } from './broadcast-whatsapp';

const handlers = Route.options.server!.handlers as unknown as { POST: (args: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function makeRequest(headers: Record<string, string> = {}): Request {
  return new Request('https://app.example/api/cron/broadcast-whatsapp', {
    method: 'POST',
    headers,
  });
}

describe('POST /api/cron/broadcast-whatsapp', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    delete process.env.QSTASH_CURRENT_SIGNING_KEY;
    delete process.env.QSTASH_NEXT_SIGNING_KEY;
    process.env.WHATSAPP_SERVICE_URL = 'https://ec2.example.com';
    process.env.WHATSAPP_SERVICE_API_KEY = 'test-key';
    process.env.APP_URL = 'https://app.example';
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.CRON_SECRET;
  });

  // Este endpoint é chamado pelo QStash, NÃO por um admin logado — não usa
  // adminMiddleware/sessão. Autenticação é por assinatura QStash (ou, em dev/local
  // sem chaves QStash configuradas, por CRON_SECRET). Nenhuma cookie/sessão de admin
  // entra aqui, diferente de criarBroadcastWhatsappFn (que usa adminMiddleware).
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
    const { user: u1 } = await createUser();
    await testDb.update(users).set({ whatsapp: '11988887777' }).where(eq(users.id, u1.id));
    const [asset] = await testDb.insert(linkAssets).values({
      userId: admin.id, mime: 'image/png', sizeBytes: 3, data: Buffer.from([1, 2, 3]),
    }).returning();
    const broadcast = await criarBroadcastWhatsapp(testDb, {
      adminId: admin.id, imageAssetId: asset.id, caption: 'oi',
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, text: async () => '' }));

    const res = await POST({ request: makeRequest() });
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.active).toBe(true);
    expect(body.broadcastId).toBe(broadcast.id);
    expect(body.sent).toBe(1);
    expect(body.status).toBe('done');
  });
});
