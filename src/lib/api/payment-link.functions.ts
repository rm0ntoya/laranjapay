import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';
import type { DB } from '@/db/client';
import type { AsaasCardClient } from '@/lib/payments/asaas/card';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';
import type { CardCheckoutResult } from '@/services/card-checkout';

/** Exportado pra teste de contrato do schema (ver payment-link-schema.test.ts): garante
 *  que `wallet` omitido não colapsa pra um default que sobrescreveria o valor no update. */
export const baseLinkInput = {
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  priceMode: z.enum(['fixed', 'open', 'offer']),
  offerId: z.string().uuid().nullable().optional(),
  amountCents: z.number().int().positive().nullable().optional(),
  minAmountCents: z.number().int().positive().nullable().optional(),
  maxAmountCents: z.number().int().positive().nullable().optional(),
  feeMode: z.enum(['absorb', 'pass']).optional(),
  // SEM .default('onlyup'): o schema é compartilhado entre criar e atualizar. Com default,
  // omitir wallet num update virava 'onlyup' e sobrescrevia o valor existente do link
  // (quebrando links 'asaas'+acceptsBoleto no 1º edite). O default de criação fica no
  // serviço (criarLink: `args.wallet ?? "onlyup"`); no update, `args.wallet ?? existing.wallet`
  // preserva. Optional puro faz a chave sumir do parse quando omitida — que é o correto aqui.
  wallet: z.enum(['onlyup', 'ggpix', 'asaas']).optional(),
  bannerAssetId: z.string().uuid().nullable().optional(),
  primaryColor: z.string().optional(),
  accentColor: z.string().optional(),
  nameFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  emailFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  cpfFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  maxUses: z.number().int().nonnegative().nullable().optional(),
  checkoutTemplate: z.enum(['simples', 'creator', 'formal', 'completo']).optional(),
  creatorPacksJson: z.string().nullable().optional(),
  previewAssetIdsJson: z.string().nullable().optional(),
  hasDelivery: z.boolean().optional(),
  deliveryContent: z.string().max(2000).nullable().optional(),
  deliveryEmailSubject: z.string().max(200).nullable().optional(),
  deliveryEmailBody: z.string().max(5000).nullable().optional(),
  acceptsBoleto: z.boolean().optional(),
  acceptsCard: z.boolean().optional(),
  maxInstallments: z.number().int().min(1).max(12).optional(),
};

export const listarLinksFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarLinks } = await import('@/services/payment-link');
    return listarLinks(getDb(), context.userId);
  });

export const getLinkFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getLinkById } = await import('@/services/payment-link');
    return getLinkById(getDb(), { userId: context.userId, id: data.id });
  });

export const criarLinkFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object(baseLinkInput))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarLink } = await import('@/services/payment-link');
    return criarLink(getDb(), {
      userId: context.userId, ...data,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
    });
  });

export const atualizarLinkFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid(), ...baseLinkInput }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { atualizarLink } = await import('@/services/payment-link');
    return atualizarLink(getDb(), {
      userId: context.userId, ...data,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : data.expiresAt === null ? null : undefined,
    });
  });

export const pausarLinkFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { pausarLink } = await import('@/services/payment-link');
    await pausarLink(getDb(), { userId: context.userId, id: data.id });
    return { ok: true as const };
  });

export const ativarLinkFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { ativarLink } = await import('@/services/payment-link');
    await ativarLink(getDb(), { userId: context.userId, id: data.id });
    return { ok: true as const };
  });

// ---- Público (sem auth) ----

export const getCheckoutFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ slug: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCheckoutView } = await import('@/services/payment-link');
    return getCheckoutView(getDb(), data.slug);
  });

export const criarCheckoutCobrancaFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({
    slug: z.string().min(1).max(64),
    method: z.enum(['pix', 'boleto']).optional().default('pix'),
    payerName: z.string().max(120).optional(),
    payerEmail: z.string().max(160).optional(),
    payerCpf: z.string().max(20).optional(),
    amountCents: z.number().int().positive().optional(),
    couponCode: z.string().max(40).optional(),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const db = getDb();

    if (data.method === 'boleto') {
      const { DomainError } = await import('@/lib/errors');
      if (!data.payerName?.trim() || !data.payerCpf?.trim()) {
        throw new DomainError('nome e CPF são obrigatórios para boleto', 'PAYER_DOC_REQUIRED');
      }
      const { getAsaasBoleto, getAsaasCustomers } = await import('@/lib/payments/instance');
      const [boletoClient, customersClient] = await Promise.all([getAsaasBoleto(), getAsaasCustomers()]);
      const { criarBoletoCheckout } = await import('@/services/payment-link');
      const r = await criarBoletoCheckout(db, boletoClient, customersClient, {
        slug: data.slug,
        payerName: data.payerName,
        payerEmail: data.payerEmail,
        payerCpf: data.payerCpf,
        amountCents: data.amountCents,
        couponCode: data.couponCode,
        postbackUrl: `${process.env.APP_URL}/api/webhook/ggpix`,
      });
      return { method: 'boleto' as const, boletoId: r.boletoId, bankSlipUrl: r.bankSlipUrl, invoiceUrl: r.invoiceUrl };
    }

    const { getPix } = await import('@/lib/payments/instance');
    const pix = await getPix();
    const { criarCheckoutCobranca } = await import('@/services/payment-link');
    const { centsToReais } = await import('@/adapters/money');
    const r = await criarCheckoutCobranca(db, pix, {
      slug: data.slug,
      payerName: data.payerName,
      payerEmail: data.payerEmail,
      payerCpf: data.payerCpf,
      amountCents: data.amountCents,
      couponCode: data.couponCode,
      postbackUrl: `${process.env.APP_URL}/api/webhook/ggpix`,
    });
    return { method: 'pix' as const, cobrancaId: r.cobrancaId, qrCode: r.qrCode, valorExibicao: centsToReais(r.valorExibicaoCents) };
  });

export const getCheckoutStatusFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ cobrancaId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCheckoutStatus } = await import('@/services/payment-link');
    return getCheckoutStatus(getDb(), data.cobrancaId);
  });

// ---- Checkout de cartão (público, sem auth) ----

/** Exportado pra teste de contrato (ver card-checkout.functions.test.ts). */
export const cardCheckoutInputSchema = z.object({
  slug: z.string().min(1).max(64),
  payerName: z.string().min(3).max(120),
  payerEmail: z.string().email().max(160),
  payerCpf: z.string().max(20),
  postalCode: z.string().max(12),
  addressNumber: z.string().max(12),
  phone: z.string().max(20),
  amountCents: z.number().int().positive().optional(),
  couponCode: z.string().max(40).optional(),
  installmentCount: z.number().int().min(1).max(12).default(1),
  card: z.object({
    holderName: z.string().min(2).max(60),
    number: z.string().regex(/^\d{13,19}$/),
    expiryMonth: z.string().regex(/^(0?[1-9]|1[0-2])$/),
    expiryYear: z.string().regex(/^20\d{2}$/),
    ccv: z.string().regex(/^\d{3,4}$/),
  }),
});

/** Algoritmo de Luhn — valida o número do cartão antes de gastar uma chamada à Asaas. */
export function luhnOk(num: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = num.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return num.length >= 13 && num.length <= 19 && sum % 10 === 0;
}

/** Lógica completa do checkout de cartão: rate limit anti card-testing + validação
 *  Luhn/validade + delegação a `criarCardCheckout`. Extraída do handler do server fn pra
 *  ser testável sem depender de contexto de request HTTP real — `getRequestHeaders()` do
 *  TanStack Start só resolve dentro de uma requisição de verdade (indisponível em teste
 *  unitário puro), então o handler resolve o IP e repassa como argumento aqui. */
export async function processarCheckoutCartao(
  db: DB,
  cardClient: AsaasCardClient,
  customersClient: AsaasCustomersClient,
  ip: string,
  data: z.infer<typeof cardCheckoutInputSchema>,
): Promise<CardCheckoutResult> {
  const { checkRateLimit } = await import('@/lib/server/rate-limit');
  const { DomainError } = await import('@/lib/errors');

  // anti card-testing: 5/min por IP e 10/h por link+IP.
  if (
    !checkRateLimit(`cardchk:${ip}`, { limit: 5, windowMs: 60_000 }) ||
    !checkRateLimit(`cardchk:${data.slug}:${ip}`, { limit: 10, windowMs: 3_600_000 })
  ) {
    throw new DomainError('Muitas tentativas — aguarde um instante.', 'RATE_LIMITED');
  }

  if (!luhnOk(data.card.number)) {
    throw new DomainError('Número de cartão inválido.', 'INVALID_CARD_NUMBER');
  }

  const now = new Date();
  const expiry = new Date(Number(data.card.expiryYear), Number(data.card.expiryMonth), 0, 23, 59, 59);
  if (expiry < now) {
    throw new DomainError('Cartão vencido.', 'INVALID_CARD_EXPIRY');
  }

  const { criarCardCheckout } = await import('@/services/card-checkout');
  return criarCardCheckout(db, cardClient, customersClient, {
    slug: data.slug,
    payerName: data.payerName,
    payerEmail: data.payerEmail,
    payerCpf: data.payerCpf,
    postalCode: data.postalCode.replace(/\D/g, ''),
    addressNumber: data.addressNumber,
    phone: data.phone.replace(/\D/g, ''),
    amountCents: data.amountCents,
    couponCode: data.couponCode,
    installmentCount: data.installmentCount,
    remoteIp: ip,
    card: data.card,
  });
}

export const criarCheckoutCartaoFn = createServerFn({ method: 'POST' })
  .inputValidator(cardCheckoutInputSchema)
  .handler(async ({ data }) => {
    // IP do comprador: mesmo padrão já usado no repo (auth.functions.ts,
    // verification.functions.ts, partner.functions.ts) — getRequestHeaders() do TanStack
    // Start só resolve dentro do contexto de uma request HTTP real.
    const { getRequestHeaders } = await import('@tanstack/react-start/server');
    const { clientIpFrom } = await import('@/lib/server/rate-limit');
    const ip = clientIpFrom(getRequestHeaders());

    const { getDb } = await import('@/lib/server/db.server');
    const { getAsaasCard, getAsaasCustomers } = await import('@/lib/payments/instance');
    const [cardClient, customersClient] = await Promise.all([getAsaasCard(), getAsaasCustomers()]);

    return processarCheckoutCartao(getDb(), cardClient, customersClient, ip, data);
  });
