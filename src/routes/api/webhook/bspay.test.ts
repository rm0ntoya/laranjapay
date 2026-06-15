import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { createHmac } from 'crypto';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarCobranca } from '@/services/cobranca';
import { createMockBspay } from '@/lib/bspay/mock';
import { getSaldo } from '@/services/ledger';
import { cobrancas } from '@/db/schema';
import { Route } from './bspay';

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

const SECRET = process.env.BSPAY_WEBHOOK_SECRET!;
const POSTBACK = 'https://app.example/api/webhook/bspay';

function sign(rawBody: string) {
  return createHmac('sha256', SECRET).update(rawBody).digest('hex');
}

function webhookRequest(body: unknown, opts: { signature?: string | null } = {}) {
  const rawBody = JSON.stringify(body);
  const signature = opts.signature === undefined ? sign(rawBody) : opts.signature;
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (signature !== null) headers['x-webhook-signature'] = signature;
  return new Request('http://localhost/api/webhook/bspay', { method: 'POST', headers, body: rawBody });
}

describe('POST /api/webhook/bspay', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns 401 for an invalid signature', async () => {
    const res = await POST({ request: webhookRequest({}, { signature: 'deadbeef' }) });
    expect(res.status).toBe(401);
  });

  it('returns 401 when no signature header is sent', async () => {
    const res = await POST({ request: webhookRequest({}, { signature: null }) });
    expect(res.status).toBe(401);
  });

  it('credits the user when status is PAID', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const body = {
      requestBody: {
        transactionType: 'RECEIVEPIX',
        transactionId: 'tx-bspay-1',
        external_id: cob.id,
        amount: 100.0,
        paymentType: 'PIX',
        status: 'PAID',
        creditParty: { name: 'Pagador Teste', email: 'p@test.com', taxId: '123' },
      },
    };
    const res = await POST({ request: webhookRequest(body) });
    expect(res.status).toBe(200);

    expect(await getSaldo(testDb, user.id)).toBe(9750);
    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(row.status).toBe('paid');
  });

  it('is idempotent for the same transactionId', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const body = {
      requestBody: {
        transactionType: 'RECEIVEPIX',
        transactionId: 'tx-bspay-2',
        external_id: cob.id,
        amount: 100.0,
        paymentType: 'PIX',
        status: 'PAID',
      },
    };
    const res1 = await POST({ request: webhookRequest(body) });
    const res2 = await POST({ request: webhookRequest(body) });
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    expect(await getSaldo(testDb, user.id)).toBe(9750);
  });

  it('acks (200) for an unknown cobrança to avoid infinite retries', async () => {
    const body = {
      requestBody: {
        transactionType: 'RECEIVEPIX',
        transactionId: 'tx-bspay-unknown',
        external_id: 'does-not-exist',
        amount: 100.0,
        paymentType: 'PIX',
        status: 'PAID',
      },
    };
    const res = await POST({ request: webhookRequest(body) });
    expect(res.status).toBe(200);
  });
});
