import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { cardCobrancas } from '@/db/schema';
import { liberarSaldoCartaoVencido } from './card-balance-release';
import { listarCardVendas, listarCardVendasAdmin } from './card-vendas';

async function criarVenda(userId: string, over: Partial<typeof cardCobrancas.$inferInsert> = {}) {
  const [cob] = await testDb.insert(cardCobrancas).values({
    userId,
    valorCents: 7000,
    taxaCents: 300,
    liquidoCents: 6700,
    custoGatewayCents: 200,
    installmentCount: 1,
    status: 'confirmed',
    payerName: 'Comprador',
    payerCpfCnpj: '11144477735',
    payerEmail: 'comprador@t.com',
    cardBrand: 'VISA',
    cardLast4: '1234',
    asaasPaymentId: `pay_${Math.random().toString(36).slice(2)}`,
    confirmedAt: new Date(),
    ...over,
  }).returning();
  return cob;
}

describe('card-vendas', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lista as vendas do usuário com o pendente somado', async () => {
    const { user } = await createUser({ saldo: 0 });
    await criarVenda(user.id);
    await criarVenda(user.id, { valorCents: 5000, liquidoCents: 4800 });

    const r = await listarCardVendas(testDb, user.id);
    expect(r.total).toBe(2);
    expect(r.items).toHaveLength(2);
    expect(r.pendenteCents).toBe(6700 + 4800);
    expect(r.items[0].cardLast4).toBe('1234');
  });

  it('não vaza venda de outro usuário', async () => {
    const { user: a } = await createUser({ saldo: 0 });
    const { user: b } = await createUser({ saldo: 0 });
    await criarVenda(b.id);

    const r = await listarCardVendas(testDb, a.id);
    expect(r.total).toBe(0);
    expect(r.pendenteCents).toBe(0);
  });

  it('filtra por status', async () => {
    const { user } = await createUser({ saldo: 0 });
    await criarVenda(user.id);
    await criarVenda(user.id, { status: 'refused', refusedReason: 'INSUFFICIENT_FUNDS' });

    const recusadas = await listarCardVendas(testDb, user.id, { status: 'refused' });
    expect(recusadas.total).toBe(1);
    expect(recusadas.items[0].refusedReason).toBe('INSUFFICIENT_FUNDS');
  });

  // O join com `transacoes` é o que responde "essa venda já apareceu no extrato?" — a
  // pergunta que originou esta tela.
  it('transacaoId fica null até o cron liberar o saldo, e preenche depois', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarVenda(user.id, {
      status: 'received',
      receivedAt: new Date(),
      availableAt: new Date(Date.now() - 1000),
    });

    const antes = await listarCardVendas(testDb, user.id);
    expect(antes.items[0].transacaoId).toBeNull();

    await liberarSaldoCartaoVencido(testDb);

    const depois = await listarCardVendas(testDb, user.id);
    expect(depois.items[0].transacaoId).not.toBeNull();
    // Liberado deixa de contar como pendente (o dinheiro já está no saldo disponível).
    expect(depois.pendenteCents).toBe(0);
    const [row] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cob.id));
    expect(row.releasedAt).not.toBeNull();
  });

  it('admin enxerga vendas de todos os usuários com o e-mail do vendedor', async () => {
    const { user: a } = await createUser({ saldo: 0 });
    const { user: b } = await createUser({ saldo: 0 });
    await criarVenda(a.id);
    await criarVenda(b.id);

    const r = await listarCardVendasAdmin(testDb);
    expect(r.total).toBe(2);
    expect(r.pendenteCents).toBe(6700 * 2);
    expect(r.items.every((i) => typeof i.vendedorEmail === 'string')).toBe(true);
  });

  it('rejeita paginação inválida', async () => {
    const { user } = await createUser({ saldo: 0 });
    await expect(listarCardVendas(testDb, user.id, { limit: 0 })).rejects.toThrow();
    await expect(listarCardVendas(testDb, user.id, { limit: 101 })).rejects.toThrow();
    await expect(listarCardVendas(testDb, user.id, { offset: -1 })).rejects.toThrow();
  });
});
