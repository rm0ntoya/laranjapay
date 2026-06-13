import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { criarCobranca } from '@/src/services/cobranca';
import { createMockBspay } from '@/src/lib/bspay/mock';
import { getSaldo } from '@/src/services/ledger';
import { cobrancas } from '@/src/db/schema';
import { POST } from './route';

const TOKEN = process.env.BSPAY_WEBHOOK_TOKEN!;

function webhookRequest(token: string, body: unknown) {
  return new Request(`http://localhost/api/webhooks/bspay/${token}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
}

describe('POST /api/webhooks/bspay/[token]', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns 404 for an invalid token', async () => {
    const res = await POST(webhookRequest('wrong-token', {}), { params: Promise.resolve({ token: 'wrong-token' }) });
    expect(res.status).toBe(404);
  });

  it('credits the user when status is PAID', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: 'http://x/webhook' });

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
    const res = await POST(webhookRequest(TOKEN, body), { params: Promise.resolve({ token: TOKEN }) });
    expect(res.status).toBe(200);

    expect(await getSaldo(testDb, user.id)).toBe(9750);
    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(row.status).toBe('paid');
  });

  it('is idempotent for the same transactionId', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockBspay();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: 'http://x/webhook' });

    const body = {
      requestBody: { transactionType: 'RECEIVEPIX', transactionId: 'tx-bspay-2', external_id: cob.id, amount: 100.0, paymentType: 'PIX', status: 'PAID' },
    };
    await POST(webhookRequest(TOKEN, body), { params: Promise.resolve({ token: TOKEN }) });
    await POST(webhookRequest(TOKEN, body), { params: Promise.resolve({ token: TOKEN }) });

    expect(await getSaldo(testDb, user.id)).toBe(9750);
  });
});
