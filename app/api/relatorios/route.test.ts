import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { transacoes, ledgerEntries } from '@/src/db/schema';
import { GET } from './route';

describe('GET /api/relatorios', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await GET(new Request('http://test/api/relatorios'));
    expect(res.status).toBe(401);
  });

  it('returns the report for the default 30-day window', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/relatorios'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.serie).toHaveLength(30);
    expect(body).toHaveProperty('totalTaxasCents');
    expect(body).toHaveProperty('volumeCents');
    expect(body).toHaveProperty('ticketMedioCents');
    expect(body).toHaveProperty('totalTransacoes');
  });

  it('applies de/ate/agrupamento filters', async () => {
    const { user, conta } = await createUser();
    sessionStore.userId = user.id;

    const [tx] = await testDb.insert(transacoes).values({
      userId: user.id, direcao: 'cash_in', estado: 'completed',
      valorBaseCents: 10000, taxaCents: 250, custoBspayCents: 0, liquidoCents: 9750,
      idempotencyKey: 'tx-1', createdAt: new Date('2026-06-02T12:00:00.000Z'),
    }).returning();
    await testDb.insert(ledgerEntries).values({
      contaId: conta.id, transacaoId: tx.id, categoria: 'bruto', valorCents: 9750,
      createdAt: tx.createdAt,
    });

    const res = await GET(new Request('http://test/api/relatorios?de=2026-06-01&ate=2026-06-02&agrupamento=dia'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.serie).toEqual([
      { periodo: '2026-06-01', entradasCents: 0, saidasCents: 0, saldoCents: 0 },
      { periodo: '2026-06-02', entradasCents: 10000, saidasCents: 0, saldoCents: 9750 },
    ]);
  });

  it('returns 400 for an invalid agrupamento', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/relatorios?agrupamento=ano'));
    expect(res.status).toBe(400);
  });

  it('returns 400 INVALID_PERIOD when ate is before de', async () => {
    const { user } = await createUser();
    sessionStore.userId = user.id;

    const res = await GET(new Request('http://test/api/relatorios?de=2026-06-10&ate=2026-06-01'));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('INVALID_PERIOD');
  });
});
