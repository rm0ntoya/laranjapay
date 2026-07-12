import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { paymentLinks } from '@/db/schema';
import { setWalletSettings } from '@/services/platform-settings';
import { criarLink } from '@/services/payment-link';
import { checkRateLimit, __resetRateLimits } from '@/lib/server/rate-limit';
import type { AsaasCardChargeInput, AsaasCardClient } from '@/lib/payments/asaas/card';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';
import { cardCheckoutInputSchema } from './payment-link.functions';
import { luhnOk, processarCheckoutCartao } from '@/services/card-checkout';

// ── fakes (mesmo padrão de src/services/card-checkout.test.ts) ─────────────

function fakeCardClient(opts: { refuse?: boolean } = {}): AsaasCardClient & { calls: AsaasCardChargeInput[] } {
  const calls: AsaasCardChargeInput[] = [];
  let seq = 0;
  return {
    calls,
    async charge(input: AsaasCardChargeInput) {
      calls.push(input);
      if (opts.refuse || input.creditCard.number.endsWith('0002')) {
        return { ok: false as const, refusedReason: 'Transação recusada pela adquirente' };
      }
      seq += 1;
      return {
        ok: true as const,
        paymentId: `pay_card_${seq}`,
        status: 'CONFIRMED',
        brand: 'VISA',
        last4: input.creditCard.number.slice(-4),
        netValueReais: null,
      };
    },
  };
}

function fakeCustomersClient(): AsaasCustomersClient {
  let seq = 0;
  return {
    async create() {
      seq += 1;
      return `cus_fake_${seq}`;
    },
    async find() {
      return null;
    },
  };
}

async function createCardLink(userId: string) {
  const l = await criarLink(testDb, {
    userId,
    title: 'Produto Cartão',
    priceMode: 'fixed',
    amountCents: 10000,
    wallet: 'asaas',
  });
  await testDb
    .update(paymentLinks)
    .set({ acceptsCard: true, maxInstallments: 12 })
    .where(eq(paymentLinks.id, l.id));
  return l;
}

const VALID_CARD_NUMBER = '4111111111111111'; // Luhn válido (Visa de teste)
const REFUSED_CARD_NUMBER = '4111111111070002'; // Luhn válido, termina em 0002 → mock recusa

function baseData(slug: string, overrides: Partial<Parameters<typeof cardCheckoutInputSchema.parse>[0]> = {}) {
  return {
    slug,
    payerName: 'Comprador Teste',
    payerEmail: 'comprador@test.com',
    payerCpf: '123.456.789-09',
    postalCode: '01310100',
    addressNumber: '100',
    phone: '11999998888',
    installmentCount: 1,
    card: {
      holderName: 'COMPRADOR TESTE',
      number: VALID_CARD_NUMBER,
      expiryMonth: '12',
      expiryYear: '2099',
      ccv: '842',
    },
    ...overrides,
  };
}

describe('cardCheckoutInputSchema (zod)', () => {
  it('rejeita número de cartão não-numérico', () => {
    const result = cardCheckoutInputSchema.safeParse(baseData('slug', { card: { ...baseData('slug').card, number: 'abcd1234abcd1234' } }));
    expect(result.success).toBe(false);
  });

  it('rejeita número de cartão curto demais', () => {
    const result = cardCheckoutInputSchema.safeParse(baseData('slug', { card: { ...baseData('slug').card, number: '4111111111' } }));
    expect(result.success).toBe(false);
  });

  it('aceita payload válido', () => {
    const result = cardCheckoutInputSchema.safeParse(baseData('slug'));
    expect(result.success).toBe(true);
  });
});

describe('luhnOk', () => {
  it('valida número correto', () => {
    expect(luhnOk('4111111111111111')).toBe(true);
  });

  it('rejeita número com checksum inválido', () => {
    expect(luhnOk('4111111111111112')).toBe(false);
  });

  it('rejeita comprimento fora de 13-19', () => {
    expect(luhnOk('411111')).toBe(false);
  });
});

describe('processarCheckoutCartao', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
    __resetRateLimits();
  });

  it('Luhn inválido → INVALID_CARD_NUMBER (sem chamar o client)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const cardClient = fakeCardClient();

    const data = cardCheckoutInputSchema.parse(
      baseData(link.slug, { card: { ...baseData(link.slug).card, number: '4111111111111112' } }),
    );

    await expect(
      processarCheckoutCartao(testDb, cardClient, fakeCustomersClient(), '203.0.113.10', data),
    ).rejects.toMatchObject({ code: 'INVALID_CARD_NUMBER' });
    expect(cardClient.calls).toHaveLength(0);
  });

  it('validade no passado → INVALID_CARD_EXPIRY', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const cardClient = fakeCardClient();

    const data = cardCheckoutInputSchema.parse(
      baseData(link.slug, { card: { ...baseData(link.slug).card, expiryMonth: '01', expiryYear: '2020' } }),
    );

    await expect(
      processarCheckoutCartao(testDb, cardClient, fakeCustomersClient(), '203.0.113.10', data),
    ).rejects.toMatchObject({ code: 'INVALID_CARD_EXPIRY' });
    expect(cardClient.calls).toHaveLength(0);
  });

  it('fluxo feliz: link acceptsCard=true retorna ok:true', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const cardClient = fakeCardClient();

    const data = cardCheckoutInputSchema.parse(baseData(link.slug));
    const res = await processarCheckoutCartao(testDb, cardClient, fakeCustomersClient(), '203.0.113.10', data);

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.status).toBe('confirmed');
    expect(res.valorExibicaoCents).toBe(10000);
  });

  it('recusa: retorna ok:false com refusedReason SEM lançar exceção', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const cardClient = fakeCardClient({ refuse: true });

    const data = cardCheckoutInputSchema.parse(baseData(link.slug, { card: { ...baseData(link.slug).card, number: REFUSED_CARD_NUMBER } }));
    const res = await processarCheckoutCartao(testDb, cardClient, fakeCustomersClient(), '203.0.113.10', data);

    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.refusedReason).toBeTruthy();
  });

  it('retorno nunca contém os dígitos do número do cartão nem o CVV (PCI)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const cardClient = fakeCardClient();

    const data = cardCheckoutInputSchema.parse(baseData(link.slug));
    const res = await processarCheckoutCartao(testDb, cardClient, fakeCustomersClient(), '203.0.113.10', data);

    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain(data.card.number);
    expect(serialized).not.toContain(data.card.ccv);
  });

  it('excesso de tentativas por IP dispara RATE_LIMITED', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const ip = '198.51.100.5';

    // consome o bucket de 5/min por IP antes de chamar a função.
    for (let i = 0; i < 5; i++) {
      checkRateLimit(`cardchk:${ip}`, { limit: 5, windowMs: 60_000 });
    }

    const data = cardCheckoutInputSchema.parse(baseData(link.slug));
    await expect(
      processarCheckoutCartao(testDb, fakeCardClient(), fakeCustomersClient(), ip, data),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('excesso de tentativas por slug+IP dispara RATE_LIMITED', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const ip = '198.51.100.6';

    // consome o bucket de 10/h por slug+IP antes de chamar a função.
    for (let i = 0; i < 10; i++) {
      checkRateLimit(`cardchk:${link.slug}:${ip}`, { limit: 10, windowMs: 3_600_000 });
    }

    const data = cardCheckoutInputSchema.parse(baseData(link.slug));
    await expect(
      processarCheckoutCartao(testDb, fakeCardClient(), fakeCustomersClient(), ip, data),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });
});
