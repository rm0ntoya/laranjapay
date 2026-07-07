import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Route } from './notificacao-teste-deliver';

vi.mock('@/services/push', () => ({ sendPushToUser: vi.fn(async () => {}) }));
vi.mock('@/services/web-push', () => ({ sendWebPushToUser: vi.fn(async () => {}) }));
vi.mock('@/lib/server/db.server', () => ({ getDb: () => ({}) }));

const handlers = Route.options.server!.handlers as unknown as { POST: (args: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function makeRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://app.example/api/cron/notificacao-teste-deliver', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

describe('POST /api/cron/notificacao-teste-deliver', () => {
  beforeEach(() => {
    delete process.env.QSTASH_CURRENT_SIGNING_KEY;
    delete process.env.QSTASH_NEXT_SIGNING_KEY;
    vi.clearAllMocks();
  });
  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it('retorna 401 quando CRON_SECRET está configurado e o header authorization não bate', async () => {
    process.env.CRON_SECRET = 'super-secret';
    const res = await POST({ request: makeRequest({}, { authorization: 'Bearer wrong' }) });
    expect(res.status).toBe(401);
  });

  it('autoriza com CRON_SECRET correto mesmo quando chaves QStash estão configuradas (chamador EC2)', async () => {
    process.env.CRON_SECRET = 'super-secret';
    process.env.QSTASH_CURRENT_SIGNING_KEY = 'algo';
    const res = await POST({
      request: makeRequest(
        { userId: 'u1', canal: 'ambos', title: 't', body: 'b' },
        { authorization: 'Bearer super-secret' },
      ),
    });
    expect(res.status).toBe(200);
  });

  it('retorna 400 para payload inválido', async () => {
    const res = await POST({ request: makeRequest({ userId: 'u1' }) });
    expect(res.status).toBe(400);
  });

  it('canal ambos dispara sendPushToUser e sendWebPushToUser', async () => {
    const { sendPushToUser } = await import('@/services/push');
    const { sendWebPushToUser } = await import('@/services/web-push');
    const res = await POST({
      request: makeRequest({ userId: 'u1', canal: 'ambos', title: 'PIX recebido', body: 'Você recebeu R$ 10,00' }),
    });
    expect(res.status).toBe(200);
    expect(sendPushToUser).toHaveBeenCalledWith(expect.anything(), 'u1', 'PIX recebido', 'Você recebeu R$ 10,00');
    expect(sendWebPushToUser).toHaveBeenCalledWith(expect.anything(), 'u1', 'PIX recebido', 'Você recebeu R$ 10,00');
  });

  it('canal expo só dispara sendPushToUser', async () => {
    const { sendPushToUser } = await import('@/services/push');
    const { sendWebPushToUser } = await import('@/services/web-push');
    await POST({ request: makeRequest({ userId: 'u1', canal: 'expo', title: 't', body: 'b' }) });
    expect(sendPushToUser).toHaveBeenCalled();
    expect(sendWebPushToUser).not.toHaveBeenCalled();
  });

  it('canal webpush só dispara sendWebPushToUser', async () => {
    const { sendPushToUser } = await import('@/services/push');
    const { sendWebPushToUser } = await import('@/services/web-push');
    await POST({ request: makeRequest({ userId: 'u1', canal: 'webpush', title: 't', body: 'b' }) });
    expect(sendWebPushToUser).toHaveBeenCalled();
    expect(sendPushToUser).not.toHaveBeenCalled();
  });

  it('nunca lança se o envio falhar (best-effort)', async () => {
    const { sendPushToUser } = await import('@/services/push');
    vi.mocked(sendPushToUser).mockRejectedValueOnce(new Error('expo fora do ar'));
    const res = await POST({ request: makeRequest({ userId: 'u1', canal: 'ambos', title: 't', body: 'b' }) });
    expect(res.status).toBe(200);
  });
});
