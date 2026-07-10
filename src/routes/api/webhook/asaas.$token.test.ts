import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/services/provider-credentials', () => ({
  getCredential: vi.fn(),
}));
vi.mock('@/lib/server/db.server', () => ({ getDb: () => ({}) }));
vi.mock('@/lib/payments/asaas/webhook-handler', () => ({
  handleAsaasWebhook: vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 })),
}));

import { Route } from './asaas.$token';
import { getCredential } from '@/services/provider-credentials';
import { handleAsaasWebhook } from '@/lib/payments/asaas/webhook-handler';

const handlers = Route.options.server!.handlers as unknown as {
  POST: (ctx: { request: Request; params: { token: string } }) => Promise<Response>;
};
const POST = handlers.POST;

function req(headers: Record<string, string> = {}, body = '{}') {
  return new Request('http://localhost/api/webhook/asaas/tok', {
    method: 'POST', headers, body,
  });
}

describe('POST /api/webhook/asaas/$token', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sem WEBHOOK_TOKEN configurado (nem banco nem env): rejeita 403', async () => {
    vi.mocked(getCredential).mockResolvedValue(undefined);
    const res = await POST({ request: req(), params: { token: 'anything' } });
    expect(res.status).toBe(403);
  });

  it('token do path não bate com o configurado: rejeita 403', async () => {
    vi.mocked(getCredential).mockResolvedValue('expected-token');
    const res = await POST({ request: req(), params: { token: 'wrong-token' } });
    expect(res.status).toBe(403);
  });

  it('token do path certo mas header asaas-access-token errado: rejeita 403', async () => {
    vi.mocked(getCredential).mockResolvedValue('tok');
    const res = await POST({
      request: req({ 'asaas-access-token': 'wrong' }),
      params: { token: 'tok' },
    });
    expect(res.status).toBe(403);
  });

  it('token do path certo + header asaas-access-token certo: aceita e chama handleAsaasWebhook (200)', async () => {
    vi.mocked(getCredential).mockResolvedValue('tok');
    const res = await POST({
      request: req({ 'asaas-access-token': 'tok' }),
      params: { token: 'tok' },
    });
    expect(res.status).toBe(200);
    expect(handleAsaasWebhook).toHaveBeenCalledTimes(1);
  });
});
