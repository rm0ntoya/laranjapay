import { describe, it, expect, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { funilLink } from './payment-link-funnel';
import { criarLink } from './payment-link';
import { users, cobrancas, linkPayments, paymentLinkClicks } from '@/db/schema';

beforeEach(async () => {
  await ensureMigrated();
  await truncateAll();
});

describe('funilLink', () => {
  it('retorna zeros pra link sem nenhum clique/pagamento', async () => {
    const [u] = await testDb.insert(users).values({ email: 'a@a.com', cpf: '11144477735', passwordHash: 'x', username: 'ana' }).returning({ id: users.id });
    const { link, planos } = await criarLink(testDb, { userId: u.id, title: 'L', planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }] });
    const r = await funilLink(testDb, u.id, link.id);
    expect(r).toEqual({
      cliques: 0,
      checkoutsIniciados: 0,
      pagos: 0,
      receitaPorPlano: [{ planId: planos[0].id, planoNome: null, receitaCents: 0, pagamentos: 0 }],
    });
  });

  it('link de outro usuário não retorna dados (isolamento)', async () => {
    const [u1] = await testDb.insert(users).values({ email: 'a@a.com', cpf: '11144477735', passwordHash: 'x', username: 'ana' }).returning({ id: users.id });
    const [u2] = await testDb.insert(users).values({ email: 'b@b.com', cpf: '52998224725', passwordHash: 'x', username: 'bruno' }).returning({ id: users.id });
    const { link } = await criarLink(testDb, { userId: u1.id, title: 'L', planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }] });
    const r = await funilLink(testDb, u2.id, link.id);
    expect(r).toEqual({ cliques: 0, checkoutsIniciados: 0, pagos: 0, receitaPorPlano: [] });
  });

  it('agrega cliques/iniciados/pagos e receita por plano sem duplicar entre planos', async () => {
    const [u] = await testDb.insert(users).values({ email: 'a@a.com', cpf: '11144477735', passwordHash: 'x', username: 'ana' }).returning({ id: users.id });
    const { link, planos } = await criarLink(testDb, {
      userId: u.id,
      title: 'L',
      planos: [
        { name: 'Basico', priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' },
        { name: 'Pro', priceMode: 'fixed', amountCents: 5000, deliveryType: 'none' },
      ],
    });
    const [planoBasico, planoPro] = planos;

    await testDb.insert(paymentLinkClicks).values([
      { linkId: link.id },
      { linkId: link.id },
      { linkId: link.id },
    ]);

    async function inserirPagamento(status: 'pending' | 'paid', planId: string, grossAmountCents: number) {
      const [cob] = await testDb.insert(cobrancas).values({
        userId: u.id,
        valorBaseCents: grossAmountCents,
        taxaCents: 0,
        liquidoCents: grossAmountCents,
        status: 'pending',
        expiresAt: new Date(Date.now() + 60_000),
        paymentLinkId: link.id,
      }).returning();
      await testDb.insert(linkPayments).values({
        paymentLinkId: link.id,
        cobrancaId: cob.id,
        planId,
        grossAmountCents,
        discountCents: 0,
        status,
      });
    }

    // 2 checkouts iniciados (pending) + 2 pagos no plano Basico, 1 pago no plano Pro.
    await inserirPagamento('pending', planoBasico.id, 1000);
    await inserirPagamento('paid', planoBasico.id, 1000);
    await inserirPagamento('paid', planoBasico.id, 1000);
    await inserirPagamento('paid', planoPro.id, 5000);

    const r = await funilLink(testDb, u.id, link.id);
    expect(r.cliques).toBe(3);
    expect(r.checkoutsIniciados).toBe(4);
    expect(r.pagos).toBe(3);
    expect(r.receitaPorPlano).toHaveLength(2);
    const basico = r.receitaPorPlano.find((p) => p.planId === planoBasico.id);
    const pro = r.receitaPorPlano.find((p) => p.planId === planoPro.id);
    expect(basico).toEqual({ planId: planoBasico.id, planoNome: 'Basico', receitaCents: 2000, pagamentos: 2 });
    expect(pro).toEqual({ planId: planoPro.id, planoNome: 'Pro', receitaCents: 5000, pagamentos: 1 });
  });
});
