import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { boletoCobrancas, paymentLinks, coupons, linkPayments } from '@/db/schema';
import { setWalletSettings } from '@/services/platform-settings';
import { getSaldoPorCarteira } from '@/services/ledger';
import { criarLink } from '@/services/payment-link';
import { criarCupom } from '@/services/coupon';
import { NotFoundError } from '@/lib/errors';
import type { AsaasBoletoClient, AsaasBoletoInput, AsaasBoletoResult } from '@/lib/payments/asaas/boleto';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';
import { criarBoleto, processBoletoWebhook, fulfillBoletoDelivery, getBoletoById } from './boleto';

const { sendBoletoEmail, sendDeliveryEmail } = vi.hoisted(() => ({
  sendBoletoEmail: vi.fn().mockResolvedValue(undefined),
  sendDeliveryEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/email/send', () => ({ sendBoletoEmail, sendDeliveryEmail }));

function fakeBoletoClient(): AsaasBoletoClient & { calls: { create: AsaasBoletoInput[]; cancel: string[] } } {
  const calls = { create: [] as AsaasBoletoInput[], cancel: [] as string[] };
  let seq = 0;
  return {
    calls,
    async create(input: AsaasBoletoInput): Promise<AsaasBoletoResult> {
      calls.create.push(input);
      seq += 1;
      return { paymentId: `pay_fake_${seq}`, bankSlipUrl: `https://fake.local/b/${seq}`, invoiceUrl: `https://fake.local/i/${seq}`, status: 'PENDING' };
    },
    async getIdentificationField(paymentId: string) {
      return { identificationField: `field-${paymentId}`, barCode: `bar-${paymentId}`, nossoNumero: `nn-${paymentId}` };
    },
    async getPixQrCode() {
      return { encodedImage: "aW1n", payload: "pix-copia-e-cola" };
    },
    async cancel(paymentId: string) {
      calls.cancel.push(paymentId);
    },
  };
}

function fakeCustomersClient(): AsaasCustomersClient {
  let seq = 0;
  return {
    async create() { seq += 1; return `cus_fake_${seq}`; },
    async find() { return null; },
  };
}

function futureDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const BASE_INPUT = {
  payerName: 'Fulano Pagador',
  payerCpfCnpj: '123.456.789-09',
  valorCents: 10000,
  dueDate: futureDate(5),
};

async function novoBoleto(userId: string, overrides: Partial<Parameters<typeof criarBoleto>[3]> = {}) {
  const boletoClient = fakeBoletoClient();
  const customersClient = fakeCustomersClient();
  return criarBoleto(testDb, boletoClient, customersClient, { userId, ...BASE_INPUT, ...overrides });
}

describe('processBoletoWebhook', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
  });

  it('PAYMENT_RECEIVED credita saldo Asaas e marca boleto pago (transacaoId + paidAt)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await novoBoleto(user.id);

    const result = await processBoletoWebhook(testDb, {
      providerEventId: 'asaas-evt-1', externalId: boleto.id, event: 'PAYMENT_RECEIVED', contraparte: 'Pagador Teste',
    });

    expect(result.processed).toBe(true);
    expect(result.creditedUserId).toBe(user.id);

    const saldo = await getSaldoPorCarteira(testDb, user.id);
    expect(saldo.asaas).toBe(boleto.liquidoCents);
    expect(saldo.onlyup).toBe(0);
    expect(saldo.ggpix).toBe(0);

    const [row] = await testDb.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, boleto.id));
    expect(row.status).toBe('paid');
    expect(row.paidAt).not.toBeNull();
    expect(row.transacaoId).not.toBeNull();
  });

  it('PAYMENT_CONFIRMED também credita (mesmo conjunto de eventos PAID)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await novoBoleto(user.id);

    const result = await processBoletoWebhook(testDb, {
      providerEventId: 'asaas-evt-confirmed', externalId: boleto.id, event: 'PAYMENT_CONFIRMED',
    });

    expect(result.processed).toBe(true);
    const saldo = await getSaldoPorCarteira(testDb, user.id);
    expect(saldo.asaas).toBe(boleto.liquidoCents);
  });

  it('idempotência: mesmo providerEventId 2x → segundo é no-op (processed:false), não credita de novo', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await novoBoleto(user.id);
    const ev = { providerEventId: 'asaas-evt-dup', externalId: boleto.id, event: 'PAYMENT_RECEIVED' };

    const first = await processBoletoWebhook(testDb, ev);
    const second = await processBoletoWebhook(testDb, ev);

    expect(first.processed).toBe(true);
    expect(second.processed).toBe(false);
    const saldo = await getSaldoPorCarteira(testDb, user.id);
    expect(saldo.asaas).toBe(boleto.liquidoCents);
  });

  it('boleto já paid → no-op (não credita de novo mesmo com providerEventId diferente)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await novoBoleto(user.id);

    await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-first', externalId: boleto.id, event: 'PAYMENT_RECEIVED' });
    const saldoAntes = await getSaldoPorCarteira(testDb, user.id);

    const result = await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-second', externalId: boleto.id, event: 'PAYMENT_CONFIRMED' });

    expect(result.processed).toBe(true);
    expect(result.creditedUserId).toBeUndefined();
    const saldoDepois = await getSaldoPorCarteira(testDb, user.id);
    expect(saldoDepois.asaas).toBe(saldoAntes.asaas);
  });

  it('PAYMENT_DELETED num boleto pending marca canceled e NÃO credita', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await novoBoleto(user.id);

    const result = await processBoletoWebhook(testDb, {
      providerEventId: 'asaas-evt-cancel-1', externalId: boleto.id, event: 'PAYMENT_DELETED',
    });

    expect(result.processed).toBe(true);
    expect(result.creditedUserId).toBeUndefined();
    const saldo = await getSaldoPorCarteira(testDb, user.id);
    expect(saldo.asaas).toBe(0);

    const [row] = await testDb.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, boleto.id));
    expect(row.status).toBe('canceled');
    expect(row.canceledAt).not.toBeNull();
  });

  it('PAYMENT_BANK_SLIP_CANCELLED também cancela sem creditar', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await novoBoleto(user.id);

    await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-cancel-2', externalId: boleto.id, event: 'PAYMENT_BANK_SLIP_CANCELLED' });

    const [row] = await testDb.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, boleto.id));
    expect(row.status).toBe('canceled');
    const saldo = await getSaldoPorCarteira(testDb, user.id);
    expect(saldo.asaas).toBe(0);
  });

  it('evento PAID chegando num boleto JÁ cancelado → no-op, NUNCA credita (guard status canceled)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await novoBoleto(user.id);

    // cancela primeiro (via webhook externo, ex: painel Asaas)
    await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-cancel-3', externalId: boleto.id, event: 'PAYMENT_DELETED' });

    // depois chega um PAYMENT_RECEIVED (providerEventId distinto) — não pode creditar
    const result = await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-paid-after-cancel', externalId: boleto.id, event: 'PAYMENT_RECEIVED' });

    expect(result.processed).toBe(true);
    expect(result.creditedUserId).toBeUndefined();
    const saldo = await getSaldoPorCarteira(testDb, user.id);
    expect(saldo.asaas).toBe(0);
    const [row] = await testDb.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, boleto.id));
    expect(row.status).toBe('canceled'); // continua cancelado, não vira paid
  });

  it('boleto inexistente lança NotFoundError', async () => {
    const { user } = await createUser({ saldo: 0 });
    await expect(
      processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-missing', externalId: '00000000-0000-0000-0000-000000000000', event: 'PAYMENT_RECEIVED' }),
    ).rejects.toBeInstanceOf(NotFoundError);
    void user;
  });

  it('link_payment com boleto_cobranca_id: ao pagar marca paid, incrementa usedCount e redeemedCount do cupom', async () => {
    const { user } = await createUser({ saldo: 0 });
    const { link } = await criarLink(testDb, {
      userId: user.id, title: 'Checkout Boleto',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
    });
    const cupom = await criarCupom(testDb, { userId: user.id, code: 'BOLETO10', discountType: 'fixed', discountValue: 500 });
    const boleto = await novoBoleto(user.id);
    const [lp] = await testDb.insert(linkPayments).values({
      paymentLinkId: link.id, boletoCobrancaId: boleto.id, couponId: cupom.id,
      payerName: boleto.payerName, payerEmail: 'comprador@example.com',
      grossAmountCents: boleto.valorCents, status: 'pending',
    }).returning();

    await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-link-1', externalId: boleto.id, event: 'PAYMENT_RECEIVED' });

    const [lpAfter] = await testDb.select().from(linkPayments).where(eq(linkPayments.id, lp.id));
    expect(lpAfter.status).toBe('paid');
    const [linkAfter] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, link.id));
    expect(linkAfter.usedCount).toBe(1);
    const [cupomAfter] = await testDb.select().from(coupons).where(eq(coupons.id, cupom.id));
    expect(cupomAfter.redeemedCount).toBe(1);
  });

  it('reentrega do link_payment não duplica contadores (idempotente via dedupe de webhook)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const { link } = await criarLink(testDb, {
      userId: user.id, title: 'Checkout Boleto',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
    });
    const boleto = await novoBoleto(user.id);
    await testDb.insert(linkPayments).values({
      paymentLinkId: link.id, boletoCobrancaId: boleto.id,
      payerName: boleto.payerName, grossAmountCents: boleto.valorCents, status: 'pending',
    });

    const ev = { providerEventId: 'asaas-evt-link-dup', externalId: boleto.id, event: 'PAYMENT_RECEIVED' };
    await processBoletoWebhook(testDb, ev);
    await processBoletoWebhook(testDb, ev);

    const [linkAfter] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, link.id));
    expect(linkAfter.usedCount).toBe(1);
  });
});

describe('fulfillBoletoDelivery', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
    sendBoletoEmail.mockClear();
    sendDeliveryEmail.mockClear();
  });

  it('boleto avulso com has_delivery: envia email e grava delivery_sent_at', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await novoBoleto(user.id, {
      payerEmail: 'pagador@example.com', hasDelivery: true, deliveryContent: 'seu conteúdo aqui',
    });
    await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-fulfill-1', externalId: boleto.id, event: 'PAYMENT_RECEIVED' });

    await fulfillBoletoDelivery(testDb, boleto.id);

    expect(sendDeliveryEmail).toHaveBeenCalledTimes(1);
    expect(sendDeliveryEmail).toHaveBeenCalledWith('pagador@example.com', expect.objectContaining({ deliveryContent: 'seu conteúdo aqui' }));
    const after = await getBoletoById(testDb, boleto.id);
    expect(after?.deliverySentAt).not.toBeNull();
  });

  it('é idempotente: segunda chamada não reenvia email (delivery_sent_at já setado)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await novoBoleto(user.id, {
      payerEmail: 'pagador@example.com', hasDelivery: true, deliveryContent: 'conteúdo',
    });
    await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-fulfill-2', externalId: boleto.id, event: 'PAYMENT_RECEIVED' });

    await fulfillBoletoDelivery(testDb, boleto.id);
    await fulfillBoletoDelivery(testDb, boleto.id);

    expect(sendDeliveryEmail).toHaveBeenCalledTimes(1);
  });

  it('não faz nada se o boleto ainda não foi pago', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boleto = await novoBoleto(user.id, {
      payerEmail: 'pagador@example.com', hasDelivery: true, deliveryContent: 'conteúdo',
    });

    await fulfillBoletoDelivery(testDb, boleto.id);

    expect(sendDeliveryEmail).not.toHaveBeenCalled();
  });

  it('boleto de checkout (via link_payment): entrega herdada do PLANO pago (linkPayments.planId → link_plans), não do link nem do boleto', async () => {
    const { user } = await createUser({ saldo: 0 });
    const { link, planos } = await criarLink(testDb, {
      userId: user.id, title: 'Produto Checkout',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'email_content', deliveryContent: 'conteúdo do plano' }],
    });
    const boleto = await novoBoleto(user.id); // boleto avulso, SEM hasDelivery próprio
    await testDb.insert(linkPayments).values({
      paymentLinkId: link.id, boletoCobrancaId: boleto.id, planId: planos[0].id,
      payerName: 'Comprador', payerEmail: 'comprador-checkout@example.com',
      grossAmountCents: boleto.valorCents, status: 'pending',
    });
    await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-fulfill-checkout', externalId: boleto.id, event: 'PAYMENT_RECEIVED' });

    await fulfillBoletoDelivery(testDb, boleto.id);

    expect(sendDeliveryEmail).toHaveBeenCalledTimes(1);
    expect(sendDeliveryEmail).toHaveBeenCalledWith('comprador-checkout@example.com', expect.objectContaining({ deliveryContent: 'conteúdo do plano' }));
    const after = await getBoletoById(testDb, boleto.id);
    expect(after?.deliverySentAt).not.toBeNull();
  });

  it('link com 2 planos, só o pago tem entrega configurada: usa a entrega DO PLANO PAGO, não a de outro plano do mesmo link', async () => {
    const { user } = await createUser({ saldo: 0 });
    const { link, planos } = await criarLink(testDb, {
      userId: user.id, title: 'Vitrine Checkout', checkoutTemplate: 'creator',
      planos: [
        { name: 'Básico', priceMode: 'fixed', amountCents: 2900, deliveryType: 'none' },
        { name: 'Premium', priceMode: 'fixed', amountCents: 9900, deliveryType: 'email_content', deliveryContent: 'conteúdo do Premium' },
      ],
    });
    const premium = planos.find((p) => p.name === 'Premium')!;
    const boleto = await novoBoleto(user.id);
    await testDb.insert(linkPayments).values({
      paymentLinkId: link.id, boletoCobrancaId: boleto.id, planId: premium.id,
      payerName: 'Comprador Premium', payerEmail: 'premium@example.com',
      grossAmountCents: boleto.valorCents, status: 'pending',
    });
    await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-fulfill-multiplan', externalId: boleto.id, event: 'PAYMENT_RECEIVED' });

    await fulfillBoletoDelivery(testDb, boleto.id);

    expect(sendDeliveryEmail).toHaveBeenCalledTimes(1);
    expect(sendDeliveryEmail).toHaveBeenCalledWith('premium@example.com', expect.objectContaining({ deliveryContent: 'conteúdo do Premium' }));
  });

  it('link com 2 planos, comprador paga o plano SEM entrega: não envia email mesmo o link tendo outro plano com entrega', async () => {
    const { user } = await createUser({ saldo: 0 });
    const { link, planos } = await criarLink(testDb, {
      userId: user.id, title: 'Vitrine Checkout 2', checkoutTemplate: 'creator',
      planos: [
        { name: 'Básico', priceMode: 'fixed', amountCents: 2900, deliveryType: 'none' },
        { name: 'Premium', priceMode: 'fixed', amountCents: 9900, deliveryType: 'email_content', deliveryContent: 'conteúdo do Premium' },
      ],
    });
    const basico = planos.find((p) => p.name === 'Básico')!;
    const boleto = await novoBoleto(user.id);
    await testDb.insert(linkPayments).values({
      paymentLinkId: link.id, boletoCobrancaId: boleto.id, planId: basico.id,
      payerName: 'Comprador Básico', payerEmail: 'basico@example.com',
      grossAmountCents: boleto.valorCents, status: 'pending',
    });
    await processBoletoWebhook(testDb, { providerEventId: 'asaas-evt-fulfill-multiplan-no-delivery', externalId: boleto.id, event: 'PAYMENT_RECEIVED' });

    await fulfillBoletoDelivery(testDb, boleto.id);

    expect(sendDeliveryEmail).not.toHaveBeenCalled();
  });
});
