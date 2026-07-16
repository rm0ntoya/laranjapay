import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

/** Um plano de preço do link (ver `link_plans`/Task 4). `amountCents` só se aplica a
 *  priceMode='fixed'; `min/maxAmountCents` só a 'open' — `resolvePlanPrice` (domain, Task 3)
 *  é quem de fato veta cruzamento entre os dois. */
const planoInput = z.object({
  name: z.string().max(60).nullable(),
  priceMode: z.enum(['fixed', 'open']),
  amountCents: z.number().int().positive().nullable().optional(),
  minAmountCents: z.number().int().positive().nullable().optional(),
  maxAmountCents: z.number().int().positive().nullable().optional(),
  deliveryType: z.enum(['none', 'email_content']),
  deliveryContent: z.string().max(2000).nullable().optional(),
  deliveryEmailSubject: z.string().max(200).nullable().optional(),
  deliveryEmailBody: z.string().max(5000).nullable().optional(),
});

/** Exportado pra teste de contrato do schema (ver payment-link-schema.test.ts): garante
 *  que `wallet` omitido não colapsa pra um default que sobrescreveria o valor no update. */
export const baseLinkInput = {
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  // Preço nunca mais é um valor solto (priceMode/amountCents/offerId) no topo — sempre a
  // lista de planos (`link_plans`, Task 4/5). Fecha, na camada de input, a mesma
  // vulnerabilidade de preço manipulável que a Task 6 fechou na camada de checkout.
  planos: z.array(planoInput).min(1).max(5),
  feeMode: z.enum(['absorb', 'pass']).optional(),
  // SEM .default('onlyup'): o schema é compartilhado entre criar e atualizar. Com default,
  // omitir wallet num update virava 'onlyup' e sobrescrevia o valor existente do link
  // (quebrando links 'asaas'+acceptsBoleto no 1º edite). O default de criação fica no
  // serviço (criarLink: `args.wallet ?? "onlyup"`); no update, `args.wallet ?? existing.wallet`
  // preserva. Optional puro faz a chave sumir do parse quando omitida — que é o correto aqui.
  wallet: z.enum(['onlyup', 'ggpix', 'asaas']).optional(),
  bannerImageUrl: z.string().url().nullable().optional(),
  avatarImageUrl: z.string().url().nullable().optional(),
  previewImageUrls: z.array(z.string().url()).max(6).optional(),
  checkoutTheme: z.enum(['dark', 'light']).optional(),
  vitrineDisplayName: z.string().max(80).nullable().optional(),
  vitrineRatingLabel: z.string().max(40).nullable().optional(),
  vitrineContentLabel: z.string().max(40).nullable().optional(),
  primaryColor: z.string().optional(),
  accentColor: z.string().optional(),
  nameFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  emailFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  cpfFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  maxUses: z.number().int().nonnegative().nullable().optional(),
  checkoutTemplate: z.enum(['simples', 'creator', 'formal', 'completo']).optional(),
  acceptsBoleto: z.boolean().optional(),
  acceptsCard: z.boolean().optional(),
  maxInstallments: z.number().int().min(1).max(12).optional(),
  maxInstallmentsNoInterest: z.number().int().min(1).optional(),
};

export const listarLinksFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarLinks } = await import('@/services/payment-link');
    return listarLinks(getDb(), context.userId);
  });

/** Estatísticas agregadas dos links do usuário (receita, taxa de conversão) —
 *  ver Task 11 / src/services/payment-link-stats.ts. */
export const resumoLinksFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { resumoLinks } = await import('@/services/payment-link-stats');
    return resumoLinks(getDb(), context.userId);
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
    const db = getDb();
    const view = await getCheckoutView(db, data.slug);

    // Registro de clique (analytics de origem do link) — best-effort, nunca
    // pode derrubar o carregamento do checkout se falhar.
    if (view) {
      try {
        const { getRequestHeaders } = await import('@tanstack/react-start/server');
        const { clientIpFrom } = await import('@/lib/server/rate-limit');
        const { lookupGeo } = await import('@/lib/geo/ipinfo');
        const { lookupBrazilState } = await import('@/lib/geo/br-state');
        const { recordPaymentLinkClick } = await import('@/services/payment-link-clicks');
        const headers = getRequestHeaders();
        const ip = clientIpFrom(headers);
        const userAgent = String((headers as unknown as Record<string, string | undefined>)['user-agent'] ?? '');
        const referrer = String((headers as unknown as Record<string, string | undefined>)['referer'] ?? '');
        const geo = await lookupGeo(ip);
        // Estado (UF) só faz sentido — e só consultamos a 2ª API — pra tráfego
        // brasileiro (ipinfo Lite não cobre região; complementa via ip-api.com).
        const brState = geo?.countryCode === 'BR' ? await lookupBrazilState(ip) : null;
        await recordPaymentLinkClick(db, {
          linkId: view.linkId,
          ip: ip !== 'unknown' ? ip : null,
          userAgent,
          referrer,
          geo,
          brState,
        });
      } catch (err) {
        console.error('[checkout] falha ao registrar clique', String(err));
      }
    }

    return view;
  });

/** Resumo de cliques do link (total, visitantes únicos, por país, recentes) —
 *  só o dono do link vê. */
export const resumoCliquesLinkFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ linkId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { resumoCliquesLink } = await import('@/services/payment-link-clicks');
    return resumoCliquesLink(getDb(), context.userId, data.linkId);
  });

/** Funil de conversão do link (cliques → checkouts iniciados → pagos) + receita
 *  por plano — só o dono do link vê. */
export const funilLinkFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ linkId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { funilLink } = await import('@/services/payment-link-funnel');
    return funilLink(getDb(), context.userId, data.linkId);
  });

export const criarCheckoutCobrancaFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({
    slug: z.string().min(1).max(64),
    method: z.enum(['pix', 'boleto']).optional().default('pix'),
    payerName: z.string().max(120).optional(),
    payerEmail: z.string().max(160).optional(),
    payerCpf: z.string().max(20).optional(),
    planId: z.string().uuid(),
    // Valor livre do comprador — só tem efeito se o `planId` resolvido for priceMode='open'
    // (ver `resolvePlanPrice`/Task 3); planos 'fixed' ignoram isto. Não é mais um `amountCents`
    // solto que decide o preço sozinho (era a vulnerabilidade fechada na Task 6).
    buyerAmountCents: z.number().int().positive().optional(),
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
        planId: data.planId,
        amountCents: data.buyerAmountCents,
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
      planId: data.planId,
      amountCents: data.buyerAmountCents,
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

export const previewCardInstallmentsFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({
    slug: z.string().min(1).max(64),
    planId: z.string().uuid(),
    // Idem criarCheckoutCobrancaFn: só usado quando o plano resolvido for priceMode='open'.
    buyerAmountCents: z.number().int().positive().optional(),
    couponCode: z.string().max(40).optional(),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { previewCardInstallments } = await import('@/services/payment-link');
    return previewCardInstallments(getDb(), {
      slug: data.slug,
      planId: data.planId,
      amountCents: data.buyerAmountCents,
      couponCode: data.couponCode,
    });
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
  planId: z.string().uuid(),
  // Idem criarCheckoutCobrancaFn: só usado quando o plano resolvido for priceMode='open'.
  buyerAmountCents: z.number().int().positive().optional(),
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

    // processarCheckoutCartao mora em services/card-checkout.ts (não neste arquivo) — este
    // módulo é importado por componentes client (LinkEditor.tsx) pros outros server fns; um
    // export de função com corpo real (mesmo só com imports dinâmicos dentro) no topo deste
    // arquivo puxa a cadeia pro bundle do navegador e quebra o build (driver postgres não
    // roda no client). Import dinâmico aqui mantém esse arquivo só com stubs/schema puros.
    const { processarCheckoutCartao } = await import('@/services/card-checkout');
    return processarCheckoutCartao(getDb(), cardClient, customersClient, ip, {
      slug: data.slug,
      payerName: data.payerName,
      payerEmail: data.payerEmail,
      payerCpf: data.payerCpf,
      postalCode: data.postalCode,
      addressNumber: data.addressNumber,
      phone: data.phone,
      planId: data.planId,
      amountCents: data.buyerAmountCents,
      couponCode: data.couponCode,
      installmentCount: data.installmentCount,
      card: data.card,
    });
  });
