import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/services/provider-credentials', () => ({
  getCredential: vi.fn(),
}));
vi.mock('@/lib/server/db.server', () => ({ getDb: () => ({}) }));
vi.mock('@/lib/payments/ggpix/webhook-handler', () => ({
  handleGgpixWebhook: vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 })),
}));

import { Route } from './ggpix.$token';
import { getCredential } from '@/services/provider-credentials';

const handlers = Route.options.server!.handlers as unknown as {
  POST: (ctx: { request: Request; params: { token: string } }) => Promise<Response>;
};
const POST = handlers.POST;

function req(headers: Record<string, string> = {}, body = '{}') {
  return new Request('http://localhost/api/webhook/ggpix/tok', {
    method: 'POST', headers, body,
  });
}

describe('POST /api/webhook/ggpix/$token', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sem WEBHOOK_TOKEN configurado (nem banco nem env): rejeita 401', async () => {
    vi.mocked(getCredential).mockResolvedValue(undefined);
    const res = await POST({ request: req(), params: { token: 'anything' } });
    expect(res.status).toBe(401);
  });

  it('token do path não bate com o configurado: rejeita 401', async () => {
    vi.mocked(getCredential).mockImplementation(async (_db, _p, keyName) =>
      keyName === 'WEBHOOK_TOKEN' ? 'expected-token' : undefined,
    );
    const res = await POST({ request: req(), params: { token: 'wrong-token' } });
    expect(res.status).toBe(401);
  });

  it('token certo mas sem bearer nem HMAC configurados: rejeita (auth not configured)', async () => {
    vi.mocked(getCredential).mockImplementation(async (_db, _p, keyName) =>
      keyName === 'WEBHOOK_TOKEN' ? 'tok' : undefined,
    );
    const res = await POST({ request: req(), params: { token: 'tok' } });
    expect(res.status).toBe(401);
  });

  it('token certo + bearer certo: aceita e chama handleGgpixWebhook (200)', async () => {
    vi.mocked(getCredential).mockImplementation(async (_db, _p, keyName) => {
      if (keyName === 'WEBHOOK_TOKEN') return 'tok';
      if (keyName === 'WEBHOOK_BEARER_TOKEN') return 'secret-bearer';
      return undefined;
    });
    const res = await POST({
      request: req({ authorization: 'Bearer secret-bearer' }),
      params: { token: 'tok' },
    });
    expect(res.status).toBe(200);
  });

  it('token certo + bearer errado: rejeita 401', async () => {
    vi.mocked(getCredential).mockImplementation(async (_db, _p, keyName) => {
      if (keyName === 'WEBHOOK_TOKEN') return 'tok';
      if (keyName === 'WEBHOOK_BEARER_TOKEN') return 'secret-bearer';
      return undefined;
    });
    const res = await POST({
      request: req({ authorization: 'Bearer wrong' }),
      params: { token: 'tok' },
    });
    expect(res.status).toBe(401);
  });
});
