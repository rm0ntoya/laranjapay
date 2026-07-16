import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { criarLink, criarCheckoutCobranca, resolveCheckoutPricing, getCheckoutStatus } from './payment-link';
import { criarCupom } from './coupon';
import { cobrancas, linkPayments, paymentLinks } from '@/db/schema';

const bspay = createMockGgpix();
const POSTBACK = 'https://app.example/api/webhook/bspay';

describe('checkout transacional', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('absorb: comprador paga o valor de face, cobrança criada', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X', feeMode: 'absorb',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
    });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'João', postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(10000); // comprador paga 10000
    expect(cob.taxaCents).toBeGreaterThan(0);
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.grossAmountCents).toBe(10000);
  });

  it('pass: comprador paga face > base; líquido ~ base', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X', feeMode: 'pass',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
    });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'João', postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBeGreaterThan(10000); // comprador cobre a taxa
    expect(cob.liquidoCents).toBeGreaterThanOrEqual(10000); // vendedor recebe ~ base
  });

  it('cupom aplica desconto e vincula link_payment', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X', feeMode: 'absorb',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
    });
    await criarCupom(testDb, { userId: user.id, code: 'OFF10', discountType: 'percent', discountValue: 1000 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'J', couponCode: 'OFF10', postbackUrl: POSTBACK });
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.discountCents).toBe(1000);
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(9000); // 10000 - 1000
  });

  it('modo open usa valor do comprador dentro da faixa', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X',
      planos: [{ name: null, priceMode: 'open', minAmountCents: 1000, maxAmountCents: 5000, deliveryType: 'none' }],
    });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'J', amountCents: 2500, postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(2500);
  });

  it('rejeita link pausado', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    await testDb.update(paymentLinks).set({ status: 'paused' }).where(eq(paymentLinks.id, l.id));
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow();
  });

  it('rejeita link expirado', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X', expiresAt: new Date(Date.now() - 1000),
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow();
  });

  it('rejeita link esgotado (maxUses atingido)', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X', maxUses: 0,
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow();
  });

  it('getCheckoutStatus retorna status da cobrança', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'J', postbackUrl: POSTBACK });
    expect((await getCheckoutStatus(testDb, r.cobrancaId)).status).toBe('pending');
  });

  it('rejeita quando email é required e não foi enviado', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X', emailFieldMode: 'required',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow('email obrigatório');
  });

  it('rejeita CPF com checksum inválido mesmo quando opcional', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X', cpfFieldMode: 'optional',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'J', payerCpf: '111.111.111-11', postbackUrl: POSTBACK })).rejects.toThrow('CPF inválido');
  });

  it('persiste payerEmail e payerCpf normalizados quando válidos', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X',
      emailFieldMode: 'required', cpfFieldMode: 'required',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    const r = await criarCheckoutCobranca(testDb, bspay, {
      slug: l.slug, planId: planos[0].id, payerName: 'J', payerEmail: 'j@example.com', payerCpf: '529.982.247-25', postbackUrl: POSTBACK,
    });
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.payerEmail).toBe('j@example.com');
    expect(lp.payerCpf).toBe('52998224725');
  });

  it('campo off é ignorado mesmo se enviado no payload', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'X', // emailFieldMode default 'off'
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, planId: planos[0].id, payerName: 'J', payerEmail: 'should-be-dropped@x.com', postbackUrl: POSTBACK });
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.payerEmail).toBeNull();
  });

  // ── SEGURANÇA ──────────────────────────────────────────────────────────────────────
  // O sistema antigo permitia planos "fixed" disfarçados de múltiplos packs (Creator)
  // onde o preço final vinha de um `amountCents` livre mandado pelo comprador — um
  // atacante interceptando o checkout podia pagar qualquer valor. `resolvePlanPrice`
  // (Task 3) fecha isso na origem: planos fixed IGNORAM buyerAmountCents estruturalmente.
  // Os 2 testes abaixo provam isso end-to-end em `resolveCheckoutPricing`.

  it('SEGURANÇA: resolveCheckoutPricing cobra o preço do plano, mesmo se o comprador mandar buyerAmountCents diferente', async () => {
    const { user } = await createUser({});
    const { link, planos } = await criarLink(testDb, {
      userId: user.id, title: 'Pack', checkoutTemplate: 'creator',
      planos: [
        { name: 'Básico', priceMode: 'fixed', amountCents: 2900, deliveryType: 'none' },
        { name: 'VIP', priceMode: 'fixed', amountCents: 9900, deliveryType: 'none' },
      ],
    });
    const basico = planos.find((p) => p.name === 'Básico')!;

    // Tenta pagar o plano Básico (R$29) mandando planId correto mas simulando manipulação —
    // resolveCheckoutPricing NUNCA deveria aceitar um buyerAmountCents pra plano fixed.
    const result = await testDb.transaction((tx) =>
      resolveCheckoutPricing(tx, link, { planId: basico.id, buyerAmountCents: 100 /* 1 real, tentativa de fraude */ }),
    );
    expect(result.baseCents).toBe(2900); // preço do plano, NUNCA o valor "sugerido" pelo comprador
  });

  it('SEGURANÇA: rejeita planId de outro link (PLAN_NOT_FOUND)', async () => {
    const { user } = await createUser({});
    const { link: linkA } = await criarLink(testDb, {
      userId: user.id, title: 'A',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    const { planos: planosB } = await criarLink(testDb, {
      userId: user.id, title: 'B',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 2000, deliveryType: 'none' }],
    });
    await expect(
      testDb.transaction((tx) => resolveCheckoutPricing(tx, linkA, { planId: planosB[0].id })),
    ).rejects.toThrow('PLAN_NOT_FOUND');
  });

  it('SEGURANÇA: criarCheckoutCobranca de ponta a ponta cobra o preço do plano mesmo com amountCents manipulado', async () => {
    const { user } = await createUser({});
    const { link: l, planos } = await criarLink(testDb, {
      userId: user.id, title: 'Pack', checkoutTemplate: 'creator',
      planos: [
        { name: 'Básico', priceMode: 'fixed', amountCents: 2900, deliveryType: 'none' },
        { name: 'VIP', priceMode: 'fixed', amountCents: 9900, deliveryType: 'none' },
      ],
    });
    const basico = planos.find((p) => p.name === 'Básico')!;
    const r = await criarCheckoutCobranca(testDb, bspay, {
      slug: l.slug, planId: basico.id, amountCents: 100, payerName: 'Fraudador', postbackUrl: POSTBACK,
    });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(2900); // nunca 100
  });
});
