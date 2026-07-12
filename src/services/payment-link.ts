import { eq, and, desc, sql, count, type SQL } from "drizzle-orm";
import type { DB, Tx } from "@/db/client";
import type { PixProvider, WalletId } from "@/lib/payments/types";
import type { AsaasBoletoClient } from "@/lib/payments/asaas/boleto";
import type { AsaasCustomersClient } from "@/lib/payments/asaas/customers";
import {
  paymentLinks,
  products,
  offers,
  cobrancas,
  boletoCobrancas,
  linkPayments,
  users,
  linkSubscribers,
  type PaymentLink,
  type CreatorPack,
} from "@/db/schema";
import {
  generateSlug,
  isValidHexColor,
  resolveBasePriceCents,
  type PriceMode,
} from "@/domain/payment-link";
import { cashInFace, cashInNet, fee, MIN_PIX_CENTS } from "@/domain/fee/fee-engine";
import { validateCoupon } from "@/services/coupon";
import { DomainError, NotFoundError } from "@/lib/errors";
import { resolveCheckoutBySlug } from "@/services/checkout-resolver";
import { criarBoleto } from "@/services/boleto";
import {
  effectiveFieldModes,
  validateCheckoutFields,
  type EffectiveFieldModes,
  type FieldMode,
} from "@/domain/checkout-fields";

export interface CriarLinkArgs {
  userId: string;
  title: string;
  description?: string;
  priceMode: PriceMode;
  offerId?: string | null;
  amountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
  feeMode?: "absorb" | "pass";
  wallet?: WalletId;
  bannerAssetId?: string | null;
  primaryColor?: string;
  accentColor?: string;
  nameFieldMode?: FieldMode;
  emailFieldMode?: FieldMode;
  cpfFieldMode?: FieldMode;
  expiresAt?: Date | null;
  maxUses?: number | null;
  checkoutTemplate?: "simples" | "creator" | "formal" | "completo";
  creatorPacksJson?: string | null;
  previewAssetIdsJson?: string | null;
  hasDelivery?: boolean;
  deliveryContent?: string | null;
  deliveryEmailSubject?: string | null;
  deliveryEmailBody?: string | null;
  acceptsBoleto?: boolean;
  acceptsCard?: boolean;
  maxInstallments?: number;
  maxInstallmentsNoInterest?: number;
}

function validatePricing(args: CriarLinkArgs): void {
  if (args.priceMode === "fixed") {
    if (!args.amountCents || args.amountCents < MIN_PIX_CENTS) {
      throw new DomainError(
        `valor mínimo é R$ ${(MIN_PIX_CENTS / 100).toFixed(2).replace(".", ",")}`,
        "INVALID_AMOUNT",
      );
    }
  } else if (args.priceMode === "offer") {
    if (!args.offerId) throw new DomainError("selecione uma oferta", "OFFER_REQUIRED");
  } else {
    const min = args.minAmountCents ?? 0;
    const max = args.maxAmountCents ?? 0;
    if (min < MIN_PIX_CENTS || max < MIN_PIX_CENTS || min > max) {
      throw new DomainError(
        `faixa de valores inválida (mínimo R$ ${(MIN_PIX_CENTS / 100).toFixed(2).replace(".", ",")})`,
        "INVALID_RANGE",
      );
    }
  }
}

function validateColors(args: { primaryColor?: string; accentColor?: string }): void {
  if (args.primaryColor && !isValidHexColor(args.primaryColor))
    throw new DomainError("cor primária inválida", "INVALID_COLOR");
  if (args.accentColor && !isValidHexColor(args.accentColor))
    throw new DomainError("cor de destaque inválida", "INVALID_COLOR");
}

/** Boleto no checkout do link só é possível na carteira Asaas (única que emite boleto). */
function validateAcceptsBoleto(args: { acceptsBoleto?: boolean; wallet?: WalletId }): void {
  if (args.acceptsBoleto === true && args.wallet !== "asaas") {
    throw new DomainError("aceitar boleto exige a carteira PIX Turbo", "BOLETO_REQUIRES_ASAAS");
  }
}

function validateMaxInstallments(maxInstallments?: number, maxNoInterest?: number): void {
  if (maxInstallments !== undefined) {
    if (!Number.isInteger(maxInstallments) || maxInstallments < 1 || maxInstallments > 12) {
      throw new DomainError("parcelamento inválido", "INVALID_INSTALLMENTS");
    }
  }
  if (maxNoInterest !== undefined) {
    const teto = maxInstallments ?? 12;
    if (!Number.isInteger(maxNoInterest) || maxNoInterest < 1 || maxNoInterest > teto) {
      throw new DomainError("parcelas sem juros inválidas", "INVALID_NO_INTEREST");
    }
  }
}

export async function criarLink(db: DB, args: CriarLinkArgs): Promise<PaymentLink> {
  if (!args.title.trim()) throw new DomainError("título obrigatório", "INVALID_TITLE");
  validatePricing(args);
  validateColors(args);
  validateAcceptsBoleto(args);
  validateMaxInstallments(args.maxInstallments, args.maxInstallmentsNoInterest);
  if (args.priceMode === "offer" && args.offerId) {
    const [o] = await db
      .select({ id: offers.id })
      .from(offers)
      .innerJoin(products, eq(offers.productId, products.id))
      .where(and(eq(offers.id, args.offerId), eq(products.userId, args.userId)));
    if (!o) throw new NotFoundError("oferta não encontrada");
  }
  // retry de slug em colisão (unique)
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await db
        .insert(paymentLinks)
        .values({
          userId: args.userId,
          slug: generateSlug(),
          title: args.title.trim(),
          description: args.description,
          priceMode: args.priceMode,
          offerId: args.offerId ?? null,
          amountCents: args.amountCents ?? null,
          minAmountCents: args.minAmountCents ?? null,
          maxAmountCents: args.maxAmountCents ?? null,
          feeMode: args.feeMode ?? "absorb",
          wallet: args.wallet ?? "onlyup",
          bannerAssetId: args.bannerAssetId ?? null,
          primaryColor: args.primaryColor ?? "#10b981",
          accentColor: args.accentColor ?? "#0ea5e9",
          nameFieldMode: args.nameFieldMode ?? "required",
          emailFieldMode: args.emailFieldMode ?? "off",
          cpfFieldMode: args.cpfFieldMode ?? "off",
          expiresAt: args.expiresAt ?? null,
          maxUses: args.maxUses ?? null,
          checkoutTemplate: args.checkoutTemplate ?? "simples",
          creatorPacksJson: args.creatorPacksJson ?? null,
          previewAssetIdsJson: args.previewAssetIdsJson ?? null,
          hasDelivery: args.hasDelivery ?? false,
          deliveryContent: args.deliveryContent ?? null,
          deliveryEmailSubject: args.deliveryEmailSubject ?? null,
          deliveryEmailBody: args.deliveryEmailBody ?? null,
          acceptsBoleto: args.acceptsBoleto ?? false,
          acceptsCard: args.acceptsCard ?? false,
          maxInstallments: args.maxInstallments ?? 1,
          maxInstallmentsNoInterest: args.maxInstallmentsNoInterest ?? 1,
        })
        .returning();
      return row;
    } catch (err) {
      if (
        err instanceof Error &&
        "code" in err &&
        (err as { code?: string }).code === "23505" &&
        attempt < 4
      )
        continue;
      throw err;
    }
  }
  throw new DomainError("falha ao gerar link", "SLUG_COLLISION");
}

export async function listarLinks(db: DB, userId: string): Promise<PaymentLink[]> {
  return db
    .select()
    .from(paymentLinks)
    .where(eq(paymentLinks.userId, userId))
    .orderBy(desc(paymentLinks.createdAt));
}

export async function getLinkById(
  db: DB,
  args: { userId: string; id: string },
): Promise<PaymentLink | null> {
  const [row] = await db
    .select()
    .from(paymentLinks)
    .where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId)));
  return row ?? null;
}

export interface AtualizarLinkArgs extends Partial<CriarLinkArgs> {
  userId: string;
  id: string;
}

export async function atualizarLink(db: DB, args: AtualizarLinkArgs): Promise<PaymentLink> {
  const existing = await getLinkById(db, { userId: args.userId, id: args.id });
  if (!existing) throw new NotFoundError("link não encontrado");
  validateColors(args);
  const merged = { ...existing, ...args } as CriarLinkArgs;
  validatePricing(merged);
  validateAcceptsBoleto(merged);
  validateMaxInstallments(merged.maxInstallments, merged.maxInstallmentsNoInterest);
  const [row] = await db
    .update(paymentLinks)
    .set({
      title: args.title?.trim() ?? existing.title,
      description: args.description ?? existing.description,
      priceMode: args.priceMode ?? existing.priceMode,
      offerId: args.offerId === undefined ? existing.offerId : args.offerId,
      amountCents: args.amountCents === undefined ? existing.amountCents : args.amountCents,
      minAmountCents:
        args.minAmountCents === undefined ? existing.minAmountCents : args.minAmountCents,
      maxAmountCents:
        args.maxAmountCents === undefined ? existing.maxAmountCents : args.maxAmountCents,
      feeMode: args.feeMode ?? existing.feeMode,
      wallet: args.wallet ?? existing.wallet,
      bannerAssetId: args.bannerAssetId === undefined ? existing.bannerAssetId : args.bannerAssetId,
      primaryColor: args.primaryColor ?? existing.primaryColor,
      accentColor: args.accentColor ?? existing.accentColor,
      nameFieldMode: args.nameFieldMode ?? existing.nameFieldMode,
      emailFieldMode: args.emailFieldMode ?? existing.emailFieldMode,
      cpfFieldMode: args.cpfFieldMode ?? existing.cpfFieldMode,
      expiresAt: args.expiresAt === undefined ? existing.expiresAt : args.expiresAt,
      maxUses: args.maxUses === undefined ? existing.maxUses : args.maxUses,
      checkoutTemplate: args.checkoutTemplate ?? existing.checkoutTemplate,
      creatorPacksJson: args.creatorPacksJson === undefined ? existing.creatorPacksJson : args.creatorPacksJson,
      previewAssetIdsJson: args.previewAssetIdsJson === undefined ? existing.previewAssetIdsJson : args.previewAssetIdsJson,
      hasDelivery: args.hasDelivery !== undefined ? args.hasDelivery : existing.hasDelivery,
      deliveryContent: args.deliveryContent === undefined ? existing.deliveryContent : args.deliveryContent,
      deliveryEmailSubject: args.deliveryEmailSubject === undefined ? existing.deliveryEmailSubject : args.deliveryEmailSubject,
      deliveryEmailBody: args.deliveryEmailBody === undefined ? existing.deliveryEmailBody : args.deliveryEmailBody,
      acceptsBoleto: args.acceptsBoleto === undefined ? existing.acceptsBoleto : args.acceptsBoleto,
      acceptsCard: args.acceptsCard === undefined ? existing.acceptsCard : args.acceptsCard,
      maxInstallments: args.maxInstallments === undefined ? existing.maxInstallments : args.maxInstallments,
      maxInstallmentsNoInterest: args.maxInstallmentsNoInterest === undefined ? existing.maxInstallmentsNoInterest : args.maxInstallmentsNoInterest,
      updatedAt: new Date(),
    })
    .where(eq(paymentLinks.id, args.id))
    .returning();
  return row;
}

export async function pausarLink(db: DB, args: { userId: string; id: string }): Promise<void> {
  const res = await db
    .update(paymentLinks)
    .set({ status: "paused", updatedAt: new Date() })
    .where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId)))
    .returning({ id: paymentLinks.id });
  if (res.length === 0) throw new NotFoundError("link não encontrado");
}

export async function ativarLink(db: DB, args: { userId: string; id: string }): Promise<void> {
  const res = await db
    .update(paymentLinks)
    .set({ status: "active", updatedAt: new Date() })
    .where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId)))
    .returning({ id: paymentLinks.id });
  if (res.length === 0) throw new NotFoundError("link não encontrado");
}

export interface CheckoutView {
  linkId: string;
  slug: string;
  title: string;
  description: string | null;
  priceMode: PriceMode;
  amountCents: number | null;
  minAmountCents: number | null;
  maxAmountCents: number | null;
  feeMode: "absorb" | "pass";
  bannerAssetId: string | null;
  primaryColor: string;
  accentColor: string;
  fields: { name: FieldMode; email: FieldMode; cpf: FieldMode };
  expired: boolean;
  paused: boolean;
  exhausted: boolean;
  checkoutTemplate: "simples" | "creator" | "formal" | "completo";
  creatorPacks: CreatorPack[] | null;
  previewAssetIds: string[];
  hasDelivery: boolean;
  avatarAssetId: string | null;
  subscriberCount: number;
  acceptsBoleto: boolean;
  acceptsCard: boolean;
  maxInstallments: number;
  maxInstallmentsNoInterest: number;
}

/** Dados públicos do checkout. NÃO expõe userId nem custo interno. */
export async function getCheckoutView(db: DB, slug: string): Promise<CheckoutView | null> {
  let resolved;
  try {
    resolved = await resolveCheckoutBySlug(db, slug);
  } catch {
    return null;
  }
  const { link: l, offer } = resolved;

  // Fetch avatar from users table
  const [userRow] = await db
    .select({ avatarAssetId: users.avatarAssetId })
    .from(users)
    .where(eq(users.id, l.userId));

  // Count subscribers for this link
  const [countRow] = await db
    .select({ cnt: count(linkSubscribers.id) })
    .from(linkSubscribers)
    .where(eq(linkSubscribers.linkId, l.id));

  const amountCents = l.priceMode === "offer" ? (offer?.priceCents ?? null) : l.amountCents;
  return {
    linkId: l.id,
    slug: l.slug,
    title: l.title,
    description: l.description,
    priceMode: l.priceMode,
    amountCents,
    minAmountCents: l.minAmountCents,
    maxAmountCents: l.maxAmountCents,
    feeMode: l.feeMode,
    bannerAssetId: l.bannerAssetId,
    primaryColor: l.primaryColor,
    accentColor: l.accentColor,
    fields: effectiveFieldModes({
      nameFieldMode: l.nameFieldMode,
      emailFieldMode: l.emailFieldMode,
      cpfFieldMode: l.cpfFieldMode,
      hasDigitalDelivery: false,
    }),
    expired: !!l.expiresAt && l.expiresAt.getTime() <= Date.now(),
    paused: l.status === "paused",
    exhausted: l.maxUses != null && l.usedCount >= l.maxUses,
    checkoutTemplate: l.checkoutTemplate ?? "simples",
    creatorPacks: l.creatorPacksJson ? JSON.parse(l.creatorPacksJson) as CreatorPack[] : null,
    previewAssetIds: l.previewAssetIdsJson ? JSON.parse(l.previewAssetIdsJson) as string[] : [],
    hasDelivery: l.hasDelivery ?? false,
    avatarAssetId: userRow?.avatarAssetId ?? null,
    subscriberCount: Number(countRow?.cnt ?? 0),
    acceptsBoleto: l.acceptsBoleto,
    acceptsCard: l.acceptsCard,
    maxInstallments: l.maxInstallments,
    maxInstallmentsNoInterest: l.maxInstallmentsNoInterest,
  };
}

// ── Task 10: Checkout transacional ─────────────────────────────────────────

const COBRANCA_TTL_MS = 30 * 60 * 1000;

export interface CriarCheckoutArgs {
  slug: string;
  payerName?: string;
  payerEmail?: string;
  payerCpf?: string;
  amountCents?: number; // só modo open
  couponCode?: string;
  postbackUrl: string;
}

export interface CheckoutResult {
  cobrancaId: string;
  qrCode: string;
  valorExibicaoCents: number; // o que o comprador paga
}

/** Pricing compartilhado do checkout (PIX/boleto/…): valida a oferta quando `priceMode`
 *  é 'offer', resolve o preço-base e aplica o cupom. Lança INVALID_AMOUNT se o valor
 *  final ficar <= 0. Roda dentro da transação de checkout do caller. */
export async function resolveCheckoutPricing(
  tx: Tx,
  l: PaymentLink,
  args: { amountCents?: number; couponCode?: string },
): Promise<{ baseCents: number; discountCents: number; couponId: string | null }> {
  let offerPriceCents: number | null = l.amountCents;
  if (l.priceMode === "offer" && l.offerId) {
    const [o] = await tx
      .select({ price: offers.priceCents, isActive: offers.isActive })
      .from(offers)
      .where(eq(offers.id, l.offerId));
    if (!o || !o.isActive) throw new DomainError("oferta indisponível", "OFFER_INACTIVE");
    offerPriceCents = o.price ?? null;
  }
  const baseBefore = resolveBasePriceCents({
    priceMode: l.priceMode,
    amountCents: l.amountCents,
    offerPriceCents,
    buyerAmountCents: args.amountCents,
    minAmountCents: l.minAmountCents,
    maxAmountCents: l.maxAmountCents,
  });

  let discountCents = 0;
  let couponId: string | null = null;
  if (args.couponCode && args.couponCode.trim()) {
    const v = await validateCoupon(tx, {
      userId: l.userId,
      paymentLinkId: l.id,
      code: args.couponCode,
      baseCents: baseBefore,
    });
    discountCents = v.discountCents;
    couponId = v.coupon.id;
  }
  const baseCents = baseBefore - discountCents;
  if (baseCents <= 0) throw new DomainError("valor final inválido", "INVALID_AMOUNT");
  return { baseCents, discountCents, couponId };
}

/** Preview de parcelas do cartão para exibição ao comprador: para cada parcela de 1 até
 *  `maxInstallments` do link, calcula o valor total e por parcela, indicando se está dentro
 *  do limite "sem juros" (lojista absorve a taxa) ou se o repasse é aplicado ao comprador. */
export async function previewCardInstallments(
  db: DB,
  args: { slug: string; amountCents?: number; couponCode?: string },
): Promise<{ installments: number; buyerTotalCents: number; perInstallmentCents: number; noInterest: boolean }[]> {
  const { link: l } = await resolveCheckoutBySlug(db, args.slug);
  const { baseCents: base } = await db.transaction((tx) =>
    resolveCheckoutPricing(tx, l, { amountCents: args.amountCents, couponCode: args.couponCode }),
  );
  const { resolveCardFee } = await import("@/services/card-fee");

  const rows: { installments: number; buyerTotalCents: number; perInstallmentCents: number; noInterest: boolean }[] = [];
  for (let n = 1; n <= l.maxInstallments; n++) {
    const { charged } = await resolveCardFee(db, n);
    const noInterest = n <= l.maxInstallmentsNoInterest;
    const buyerTotalCents = noInterest ? cashInFace(base, charged).payerPaysCents : cashInNet(base, charged).payerPaysCents;
    rows.push({ installments: n, buyerTotalCents, perInstallmentCents: Math.round(buyerTotalCents / n), noInterest });
  }
  return rows;
}

/** Cria a cobrança PIX de um checkout. Transacional: revalida link (status/validade/maxUses),
 *  resolve preço, aplica cupom, calcula taxa por feeMode, insere cobrança + link_payment. */
export async function criarCheckoutCobranca(
  db: DB,
  pix: PixProvider,
  args: CriarCheckoutArgs,
): Promise<CheckoutResult> {
  const computed = await db.transaction(async (tx) => {
    const [l] = await tx.select().from(paymentLinks).where(eq(paymentLinks.slug, args.slug));
    if (!l) throw new NotFoundError("link não encontrado");
    if (l.status !== "active") throw new DomainError("link indisponível", "LINK_PAUSED");
    if (l.expiresAt && l.expiresAt.getTime() <= Date.now())
      throw new DomainError("link expirado", "LINK_EXPIRED");
    if (l.maxUses != null && l.usedCount >= l.maxUses)
      throw new DomainError("link esgotado", "LINK_EXHAUSTED");

    const modes = effectiveFieldModes({
      nameFieldMode: l.nameFieldMode,
      emailFieldMode: l.emailFieldMode,
      cpfFieldMode: l.cpfFieldMode,
      hasDigitalDelivery: false,
    });
    const payer = validateCheckoutFields(modes, {
      payerName: args.payerName,
      payerEmail: args.payerEmail,
      payerCpf: args.payerCpf,
    });

    const { baseCents: base, discountCents, couponId } = await resolveCheckoutPricing(tx, l, {
      amountCents: args.amountCents,
      couponCode: args.couponCode,
    });

    const { resolveFeeConfig } = await import("@/services/fee");
    const feeCfg = await resolveFeeConfig(tx, l.userId);
    const result =
      l.feeMode === "pass" ? cashInNet(base, feeCfg.cashIn) : cashInFace(base, feeCfg.cashIn);
    const custoGatewayCents = fee(result.payerPaysCents, feeCfg.supplierCashIn);

    const [seller] = await tx
      .select({ name: users.fullName, cpf: users.cpf })
      .from(users)
      .where(eq(users.id, l.userId));

    const [cob] = await tx
      .insert(cobrancas)
      .values({
        userId: l.userId,
        valorBaseCents: result.payerPaysCents,
        taxaCents: result.feeCents,
        liquidoCents: result.netCreditCents,
        custoGatewayCents,
        descricao: l.title,
        status: "pending",
        expiresAt: new Date(Date.now() + COBRANCA_TTL_MS),
        paymentLinkId: l.id,
      })
      .returning();

    await tx.insert(linkPayments).values({
      paymentLinkId: l.id,
      cobrancaId: cob.id,
      couponId,
      payerName: payer.payerName,
      payerEmail: payer.payerEmail,
      payerCpf: payer.payerCpf,
      grossAmountCents: result.payerPaysCents,
      discountCents,
    });

    return {
      cobrancaId: cob.id,
      payerPaysCents: result.payerPaysCents,
      payerName: payer.payerName ?? seller?.name ?? "Cliente",
      payerDoc: seller?.cpf ?? "",
      externalId: cob.id,
      descricao: l.title ?? "Pagamento LaranjaPay",
    };
  });

  // QR fora da transação (chamada externa); atualiza a cobrança com o payload
  const qr = await pix.cashIn({
    amountCents: computed.payerPaysCents,
    externalId: computed.externalId,
    description: computed.descricao,
    payer: { name: computed.payerName, document: computed.payerDoc },
  });
  await db
    .update(cobrancas)
    .set({ providerRef: qr.providerRef, qrCode: qr.copyPaste })
    .where(eq(cobrancas.id, computed.cobrancaId));

  return {
    cobrancaId: computed.cobrancaId,
    qrCode: qr.copyPaste,
    valorExibicaoCents: computed.payerPaysCents,
  };
}

/** Vencimento padrão do boleto de checkout: hoje + 3 dias, dia-calendário de São Paulo
 *  (mesma técnica TZ-safe usada em boleto.ts — evita reparse via fuso do host). */
function dueDatePlus3DaysSaoPaulo(): string {
  const todayISOSP = new Date().toLocaleString("en-CA", { timeZone: "America/Sao_Paulo" }).slice(0, 10);
  const due = new Date(todayISOSP + "T00:00:00-03:00");
  due.setUTCDate(due.getUTCDate() + 3);
  return due.toISOString().slice(0, 10);
}

export interface CheckoutBoletoResult {
  boletoId: string;
  bankSlipUrl: string | null;
  invoiceUrl: string | null;
}

/** Cria o boleto de um checkout. Análogo a `criarCheckoutCobranca`: revalida link
 *  (status/validade/maxUses/acceptsBoleto), resolve preço + cupom, mas delega a emissão
 *  em si (fee, cliente Asaas, insert em boleto_cobrancas) pra `criarBoleto`. Boleto NÃO
 *  carrega entrega (hasDelivery:false) — a entrega do checkout é herdada do link por
 *  `fulfillBoletoDelivery` no momento do pagamento. */
export async function criarBoletoCheckout(
  db: DB,
  boletoClient: AsaasBoletoClient,
  customersClient: AsaasCustomersClient,
  args: CriarCheckoutArgs,
): Promise<CheckoutBoletoResult> {
  const computed = await db.transaction(async (tx) => {
    const [l] = await tx.select().from(paymentLinks).where(eq(paymentLinks.slug, args.slug));
    if (!l) throw new NotFoundError("link não encontrado");
    if (l.status !== "active") throw new DomainError("link indisponível", "LINK_PAUSED");
    if (l.expiresAt && l.expiresAt.getTime() <= Date.now())
      throw new DomainError("link expirado", "LINK_EXPIRED");
    if (l.maxUses != null && l.usedCount >= l.maxUses)
      throw new DomainError("link esgotado", "LINK_EXHAUSTED");
    if (!l.acceptsBoleto) throw new DomainError("link não aceita boleto", "BOLETO_NOT_ACCEPTED");

    const modes = effectiveFieldModes({
      nameFieldMode: l.nameFieldMode,
      emailFieldMode: l.emailFieldMode,
      cpfFieldMode: l.cpfFieldMode,
      hasDigitalDelivery: false,
    });
    // boleto não existe sem documento do pagador: nome+CPF são sempre obrigatórios aqui,
    // independente do field mode configurado no link (que rege o checkout PIX).
    const boletoModes: EffectiveFieldModes = { ...modes, name: "required", cpf: "required" };
    // name+cpf 'required' acima já garantem que validateCheckoutFields lança
    // NAME_REQUIRED/CPF_REQUIRED se ausentes — não precisa de checagem manual redundante.
    const payer = validateCheckoutFields(boletoModes, {
      payerName: args.payerName,
      payerEmail: args.payerEmail,
      payerCpf: args.payerCpf,
    });

    const { baseCents: base, discountCents, couponId } = await resolveCheckoutPricing(tx, l, {
      amountCents: args.amountCents,
      couponCode: args.couponCode,
    });

    // Respeita o feeMode do link (paridade com o checkout PIX): em 'pass', o pagador
    // paga a taxa por cima — o face impresso no boleto é o gross-up (`cashInNet`), de modo
    // que criarBoleto (cashInFace internamente) credite ~base ao merchant. Em 'absorb', o
    // face é o próprio base e a taxa sai do recebível. Sem isto, boleto sempre cobrava só o
    // base (absorb), gerando assimetria de preço vs PIX no mesmo link pass-mode.
    const { resolveFeeConfig } = await import("@/services/fee");
    const feeCfg = await resolveFeeConfig(tx, l.userId, "asaas");
    const faceCents =
      l.feeMode === "pass" ? cashInNet(base, feeCfg.cashIn).payerPaysCents : base;

    return {
      linkId: l.id,
      userId: l.userId,
      title: l.title,
      payerName: payer.payerName as string,
      payerEmail: payer.payerEmail,
      payerCpf: payer.payerCpf as string,
      valorCents: faceCents,
      discountCents,
      couponId,
    };
  });

  // Emissão fora da transação (chamadas externas: cliente Asaas + boletoClient.create).
  const boleto = await criarBoleto(db, boletoClient, customersClient, {
    userId: computed.userId,
    payerName: computed.payerName,
    payerCpfCnpj: computed.payerCpf,
    payerEmail: computed.payerEmail ?? undefined,
    valorCents: computed.valorCents,
    descricao: computed.title,
    dueDate: dueDatePlus3DaysSaoPaulo(),
    sendEmailOnCreate: false,
    hasDelivery: false,
  });

  await db.insert(linkPayments).values({
    paymentLinkId: computed.linkId,
    boletoCobrancaId: boleto.id,
    couponId: computed.couponId,
    payerName: computed.payerName,
    payerEmail: computed.payerEmail,
    payerCpf: computed.payerCpf,
    grossAmountCents: computed.valorCents,
    discountCents: computed.discountCents,
  });

  return {
    boletoId: boleto.id,
    bankSlipUrl: boleto.bankSlipUrl,
    invoiceUrl: boleto.invoiceUrl,
  };
}

/** Entrega digital do link para UMA link_payment, localizada pelo predicado `where`
 *  (ex.: `eq(linkPayments.cobrancaId, id)` ou `eq(linkPayments.cardCobrancaId, id)`).
 *  Compartilhada entre o checkout PIX (`sendDeliveryIfEnabled`) e o de cartão
 *  (`sendCardDeliveryIfEnabled` em card-checkout.ts). No-op se o link não tem entrega
 *  ou o pagador não deixou email. */
export async function sendDeliveryForLinkPayment(db: DB, where: SQL): Promise<void> {
  const row = await db
    .select({
      hasDelivery: paymentLinks.hasDelivery,
      deliveryContent: paymentLinks.deliveryContent,
      deliveryEmailSubject: paymentLinks.deliveryEmailSubject,
      deliveryEmailBody: paymentLinks.deliveryEmailBody,
      productName: paymentLinks.title,
      payerEmail: linkPayments.payerEmail,
      payerName: linkPayments.payerName,
    })
    .from(linkPayments)
    .innerJoin(paymentLinks, eq(linkPayments.paymentLinkId, paymentLinks.id))
    .where(where)
    .limit(1)
    .then((r) => r[0] ?? null);

  if (!row || !row.hasDelivery || !row.deliveryContent || !row.payerEmail) return;

  const { sendDeliveryEmail } = await import('@/lib/email/send');
  await sendDeliveryEmail(row.payerEmail, {
    productName: row.productName,
    buyerName: row.payerName,
    deliveryContent: row.deliveryContent,
    customSubject: row.deliveryEmailSubject,
    customBody: row.deliveryEmailBody,
  });
}

export async function sendDeliveryIfEnabled(db: DB, cobrancaId: string): Promise<void> {
  return sendDeliveryForLinkPayment(db, eq(linkPayments.cobrancaId, cobrancaId));
}

/** Status do checkout pra polling. Aceita tanto o id de uma cobrança PIX quanto o id de
 *  um boleto — o caller (front) usa o mesmo id retornado na criação, sem saber o método. */
export async function getCheckoutStatus(db: DB, chargeId: string): Promise<{ status: string }> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(chargeId))
    return { status: "not_found" };
  const [c] = await db
    .select({ status: cobrancas.status })
    .from(cobrancas)
    .where(eq(cobrancas.id, chargeId));
  if (c) return { status: c.status };

  const [b] = await db
    .select({ status: boletoCobrancas.status })
    .from(boletoCobrancas)
    .where(eq(boletoCobrancas.id, chargeId));
  if (b) return { status: b.status };

  return { status: "not_found" };
}
