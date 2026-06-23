import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { criarLink, criarCheckoutCobranca, getCheckoutStatus } from './payment-link';
import { criarCupom } from './coupon';
import { criarProduto, atualizarOferta } from './product';
import { cobrancas, linkPayments } from '@/db/schema';

const bspay = createMockGgpix();
const POSTBACK = 'https://app.example/api/webhook/bspay';

describe('checkout transacional', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('absorb: comprador paga o valor de face, cobrança criada', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 10000, feeMode: 'absorb' });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'João', postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(10000); // comprador paga 10000
    expect(cob.taxaCents).toBeGreaterThan(0);
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.grossAmountCents).toBe(10000);
  });

  it('pass: comprador paga face > base; líquido ~ base', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 10000, feeMode: 'pass' });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'João', postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBeGreaterThan(10000); // comprador cobre a taxa
    expect(cob.liquidoCents).toBeGreaterThanOrEqual(10000); // vendedor recebe ~ base
  });

  it('cupom aplica desconto e vincula link_payment', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 10000, feeMode: 'absorb' });
    await criarCupom(testDb, { userId: user.id, code: 'OFF10', discountType: 'percent', discountValue: 1000 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', couponCode: 'OFF10', postbackUrl: POSTBACK });
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.discountCents).toBe(1000);
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(9000); // 10000 - 1000
  });

  it('modo open usa valor do comprador dentro da faixa', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'open', minAmountCents: 1000, maxAmountCents: 5000 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', amountCents: 2500, postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(2500);
  });

  it('rejeita link pausado', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000 });
    await testDb.update((await import('@/db/schema')).paymentLinks).set({ status: 'paused' }).where(eq((await import('@/db/schema')).paymentLinks.id, l.id));
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow();
  });

  it('rejeita link expirado', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000, expiresAt: new Date(Date.now() - 1000) });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow();
  });

  it('rejeita link esgotado (maxUses atingido)', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000, maxUses: 0 });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow();
  });

  it('getCheckoutStatus retorna status da cobrança', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK });
    expect((await getCheckoutStatus(testDb, r.cobrancaId)).status).toBe('pending');
  });

  it('rejeita quando email é required e não foi enviado', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000, emailFieldMode: 'required' });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow('email obrigatório');
  });

  it('rejeita CPF com checksum inválido mesmo quando opcional', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000, cpfFieldMode: 'optional' });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', payerCpf: '111.111.111-11', postbackUrl: POSTBACK })).rejects.toThrow('CPF inválido');
  });

  it('persiste payerEmail e payerCpf normalizados quando válidos', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, {
      userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000,
      emailFieldMode: 'required', cpfFieldMode: 'required',
    });
    const r = await criarCheckoutCobranca(testDb, bspay, {
      slug: l.slug, payerName: 'J', payerEmail: 'j@example.com', payerCpf: '529.982.247-25', postbackUrl: POSTBACK,
    });
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.payerEmail).toBe('j@example.com');
    expect(lp.payerCpf).toBe('52998224725');
  });

  it('campo off é ignorado mesmo se enviado no payload', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000 }); // emailFieldMode default 'off'
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', payerEmail: 'should-be-dropped@x.com', postbackUrl: POSTBACK });
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.payerEmail).toBeNull();
  });

  it('priceMode offer usa o preço da oferta ativa', async () => {
    const { user } = await createUser({});
    const { defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    await atualizarOferta(testDb, { userId: user.id, offerId: defaultOffer.id, priceCents: 7000 });
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'offer', offerId: defaultOffer.id });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(7000);
  });

  it('priceMode offer com oferta inativa (pendente) rejeita o checkout', async () => {
    const { user } = await createUser({});
    const { defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'offer', offerId: defaultOffer.id });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow('oferta indisponível');
  });
});
