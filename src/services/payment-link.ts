import { eq, and, desc, sql, count, inArray, type SQL } from "drizzle-orm";
import type { DB, Tx } from "@/db/client";
import type { PixProvider, WalletId } from "@/lib/payments/types";
import type { AsaasBoletoClient } from "@/lib/payments/asaas/boleto";
import type { AsaasCustomersClient } from "@/lib/payments/asaas/customers";
import {
  paymentLinks,
  cobrancas,
  boletoCobrancas,
  linkPayments,
  users,
  linkSubscribers,
  linkPlans,
  type PaymentLink,
  type LinkPlan,
} from "@/db/schema";
import {
  generateSlug,
  isValidHexColor,
  resolvePlanPrice,
} from "@/domain/payment-link";
import { cashInFace, cashInNet, fee, MIN_PIX_CENTS } from "@/domain/fee/fee-engine";
import { validateCoupon } from "@/services/coupon";
import { DomainError, NotFoundError } from "@/lib/errors";
import { resolveCheckoutBySlug } from "@/services/checkout-resolver";
import { criarBoleto } from "@/services/boleto";
import { criarPlano, substituirPlanos, validarPlanos, listarPlanos } from "@/services/link-plans";
import {
  effectiveFieldModes,
  validateCheckoutFields,
  type EffectiveFieldModes,
  type FieldMode,
} from "@/domain/checkout-fields";

export interface PlanoInput {
  name: string | null;
  priceMode: "fixed" | "open";
  amountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
  deliveryType: "none" | "email_content" | "lovable_account";
  deliveryContent?: string | null;
  deliveryEmailSubject?: string | null;
  deliveryEmailBody?: string | null;
  /** Só para deliveryType='lovable_account'. Null = acesso vitalício. */
  lovableAccessDays?: number | null;
}

export interface CriarLinkArgs {
  userId: string;
  title: string;
  description?: string;
  planos: PlanoInput[];
  feeMode?: "absorb" | "pass";
  wallet?: WalletId;
  bannerImageUrl?: string | null;
  avatarImageUrl?: string | null;
  previewImageUrls?: string[];
  checkoutTheme?: "dark" | "light";
  vitrineDisplayName?: string | null;
  vitrineRatingLabel?: string | null;
  vitrineContentLabel?: string | null;
  primaryColor?: string;
  accentColor?: string;
  nameFieldMode?: FieldMode;
  emailFieldMode?: FieldMode;
  cpfFieldMode?: FieldMode;
  expiresAt?: Date | null;
  maxUses?: number | null;
  checkoutTemplate?: "simples" | "creator" | "formal" | "completo";
  acceptsBoleto?: boolean;
  acceptsCard?: boolean;
  maxInstallments?: number;
  maxInstallmentsNoInterest?: number;
}

function validateColors(args: { primaryColor?: string; accentColor?: string }): void {
  if (args.primaryColor && !isValidHexColor(args.primaryColor))
    throw new DomainError("cor primária inválida", "INVALID_COLOR");
  if (args.accentColor && !isValidHexColor(args.accentColor))
    throw new DomainError("cor de destaque inválida", "INVALID_COLOR");
}

function validatePreviewImageUrls(urls?: string[]): void {
  if (urls && urls.length > 6) {
    throw new DomainError("máximo de 6 imagens de prévia", "MUITAS_PREVIAS");
  }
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

/** Monta os valores de plano para inserção/substituição a partir do array bruto de
 *  `PlanoInput`: quando só há 1 plano ele é o default (sem nome — preço único do link);
 *  quando há vários, cada um carrega seu próprio `name` e `sortOrder` = índice. */
function buildPlanoRows(planos: PlanoInput[]): Omit<CriarPlanoArgsSemLink, never>[] {
  const isSingle = planos.length === 1;
  return planos.map((p, i) => ({
    name: isSingle ? null : p.name,
    priceMode: p.priceMode,
    amountCents: p.amountCents,
    minAmountCents: p.minAmountCents,
    maxAmountCents: p.maxAmountCents,
    isDefault: isSingle,
    sortOrder: i,
    deliveryType: p.deliveryType,
    deliveryContent: p.deliveryContent,
    deliveryEmailSubject: p.deliveryEmailSubject,
    deliveryEmailBody: p.deliveryEmailBody,
    lovableAccessDays: p.lovableAccessDays,
  }));
}

type CriarPlanoArgsSemLink = {
  name: string | null;
  priceMode: "fixed" | "open";
  amountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
  isDefault: boolean;
  sortOrder: number;
  deliveryType: "none" | "email_content" | "lovable_account";
  deliveryContent?: string | null;
  deliveryEmailSubject?: string | null;
  deliveryEmailBody?: string | null;
  /** Só para deliveryType='lovable_account'. Null = acesso vitalício. */
  lovableAccessDays?: number | null;
};

export async function criarLink(
  db: DB,
  args: CriarLinkArgs,
): Promise<{ link: PaymentLink; planos: LinkPlan[] }> {
  if (!args.title.trim()) throw new DomainError("título obrigatório", "INVALID_TITLE");
  validarPlanos(args.checkoutTemplate ?? "simples", args.planos);
  validateColors(args);
  validateAcceptsBoleto(args);
  validateMaxInstallments(args.maxInstallments, args.maxInstallmentsNoInterest);
  validatePreviewImageUrls(args.previewImageUrls);

  // retry de slug em colisão (unique)
  let link: PaymentLink | undefined;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await db
        .insert(paymentLinks)
        .values({
          userId: args.userId,
          slug: generateSlug(),
          title: args.title.trim(),
          description: args.description,
          feeMode: args.feeMode ?? "absorb",
          wallet: args.wallet ?? "onlyup",
          bannerImageUrl: args.bannerImageUrl ?? null,
          avatarImageUrl: args.avatarImageUrl ?? null,
          previewImageUrlsJson: args.previewImageUrls ? JSON.stringify(args.previewImageUrls) : null,
          checkoutTheme: args.checkoutTheme ?? "dark",
          vitrineDisplayName: args.vitrineDisplayName ?? null,
          vitrineRatingLabel: args.vitrineRatingLabel ?? null,
          vitrineContentLabel: args.vitrineContentLabel ?? null,
          primaryColor: args.primaryColor ?? "#10b981",
          accentColor: args.accentColor ?? "#0ea5e9",
          nameFieldMode: args.nameFieldMode ?? "required",
          emailFieldMode: args.emailFieldMode ?? "off",
          cpfFieldMode: args.cpfFieldMode ?? "off",
          expiresAt: args.expiresAt ?? null,
          maxUses: args.maxUses ?? null,
          checkoutTemplate: args.checkoutTemplate ?? "simples",
          acceptsBoleto: args.acceptsBoleto === true && (args.wallet ?? "onlyup") === "asaas",
          acceptsCard: args.acceptsCard ?? false,
          maxInstallments: args.acceptsCard ? (args.maxInstallments ?? 1) : 1,
          maxInstallmentsNoInterest: args.acceptsCard
            ? Math.min(args.maxInstallmentsNoInterest ?? 1, args.maxInstallments ?? 1)
            : 1,
        })
        .returning();
      link = row;
      break;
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
  if (!link) throw new DomainError("falha ao gerar link", "SLUG_COLLISION");

  const planoRows = buildPlanoRows(args.planos);
  const planos: LinkPlan[] = [];
  for (const p of planoRows) {
    planos.push(await criarPlano(db, { linkId: link.id, userId: args.userId, ...p }));
  }
  return { link, planos };
}

export type LinkPlanoResumo = Pick<LinkPlan, "id" | "amountCents" | "priceMode" | "minAmountCents" | "maxAmountCents">;

/** Lista os links do dono, cada um com um resumo (não os planos completos, o editor usa
 *  `getLinkById` pra isso) dos seus `link_plans` — desde a Task 2, `amountCents` saiu do
 *  link e passou a viver por plano; a listagem precisa disso pra exibir preço na UI
 *  (`app.links.index.tsx`) sem herdar um preço que não existe mais no link.
 *
 *  Links de revenda Lovable (`deliveryType: 'lovable_account'`) NUNCA aparecem aqui: eles
 *  são geridos exclusivamente por `/app/lovable` (que tem sua própria listagem,
 *  `listarLinksLovable`). O editor genérico `/app/links/:id` não conhece o campo
 *  `lovableAccessDays` nem o `deliveryType` extra — deixar um link desses vazar pra cá
 *  quebra o typecheck do wizard e, se resalvo por lá, apaga a validade vendida. */
export async function listarLinks(
  db: DB,
  userId: string,
): Promise<Array<PaymentLink & { planos: LinkPlanoResumo[] }>> {
  const links = await db
    .select()
    .from(paymentLinks)
    .where(eq(paymentLinks.userId, userId))
    .orderBy(desc(paymentLinks.createdAt));
  if (links.length === 0) return [];

  const plans = await db
    .select({
      linkId: linkPlans.linkId,
      id: linkPlans.id,
      amountCents: linkPlans.amountCents,
      priceMode: linkPlans.priceMode,
      minAmountCents: linkPlans.minAmountCents,
      maxAmountCents: linkPlans.maxAmountCents,
      deliveryType: linkPlans.deliveryType,
    })
    .from(linkPlans)
    .where(inArray(linkPlans.linkId, links.map((l) => l.id)))
    .orderBy(linkPlans.sortOrder);

  const byLink = new Map<string, LinkPlanoResumo[]>();
  const lovableLinkIds = new Set<string>();
  for (const p of plans) {
    if (p.deliveryType === 'lovable_account') lovableLinkIds.add(p.linkId);
    const list = byLink.get(p.linkId) ?? [];
    list.push({ id: p.id, amountCents: p.amountCents, priceMode: p.priceMode, minAmountCents: p.minAmountCents, maxAmountCents: p.maxAmountCents });
    byLink.set(p.linkId, list);
  }

  return links
    .filter((l) => !lovableLinkIds.has(l.id))
    .map((l) => ({ ...l, planos: byLink.get(l.id) ?? [] }));
}

async function getLinkRow(
  db: DB,
  args: { userId: string; id: string },
): Promise<PaymentLink | null> {
  const [row] = await db
    .select()
    .from(paymentLinks)
    .where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId)));
  return row ?? null;
}

/** Retorna o link junto com seus planos (`link_plans`) — o editor pós-criação (Task 9)
 *  precisa dos planos pra montar o `WizardState['planos']`; sem isso o front não teria
 *  como pré-preencher preço/entrega por plano na edição. */
export async function getLinkById(
  db: DB,
  args: { userId: string; id: string },
): Promise<{ link: PaymentLink; planos: LinkPlan[] } | null> {
  const link = await getLinkRow(db, args);
  if (!link) return null;
  const planos = await listarPlanos(db, link.id);
  return { link, planos };
}

export interface AtualizarLinkArgs extends Partial<Omit<CriarLinkArgs, "planos">> {
  userId: string;
  id: string;
  planos?: PlanoInput[];
}

export async function atualizarLink(
  db: DB,
  args: AtualizarLinkArgs,
): Promise<{ link: PaymentLink; planos: LinkPlan[] }> {
  const existing = await getLinkRow(db, { userId: args.userId, id: args.id });
  if (!existing) throw new NotFoundError("link não encontrado");
  validateColors(args);
  validatePreviewImageUrls(args.previewImageUrls);

  const effectiveWallet = (args.wallet ?? existing.wallet) as WalletId;
  const effectiveAcceptsCard = args.acceptsCard ?? existing.acceptsCard;
  const effectiveMaxInstallments = effectiveAcceptsCard
    ? (args.maxInstallments ?? existing.maxInstallments)
    : 1;
  const effectiveMaxInstallmentsNoInterest = effectiveAcceptsCard
    ? Math.min(args.maxInstallmentsNoInterest ?? existing.maxInstallmentsNoInterest, effectiveMaxInstallments)
    : 1;
  const effectiveAcceptsBoleto =
    (args.acceptsBoleto ?? existing.acceptsBoleto) && effectiveWallet === "asaas";

  validateAcceptsBoleto({ acceptsBoleto: args.acceptsBoleto ?? existing.acceptsBoleto, wallet: effectiveWallet });
  validateMaxInstallments(effectiveMaxInstallments, effectiveMaxInstallmentsNoInterest);

  const template = args.checkoutTemplate ?? existing.checkoutTemplate;
  if (args.planos) validarPlanos(template, args.planos);

  const [row] = await db
    .update(paymentLinks)
    .set({
      title: args.title?.trim() ?? existing.title,
      description: args.description ?? existing.description,
      feeMode: args.feeMode ?? existing.feeMode,
      wallet: args.wallet ?? existing.wallet,
      bannerImageUrl: args.bannerImageUrl === undefined ? existing.bannerImageUrl : args.bannerImageUrl,
      avatarImageUrl: args.avatarImageUrl === undefined ? existing.avatarImageUrl : args.avatarImageUrl,
      previewImageUrlsJson: args.previewImageUrls === undefined
        ? existing.previewImageUrlsJson
        : JSON.stringify(args.previewImageUrls),
      checkoutTheme: args.checkoutTheme ?? existing.checkoutTheme,
      vitrineDisplayName: args.vitrineDisplayName === undefined ? existing.vitrineDisplayName : args.vitrineDisplayName,
      vitrineRatingLabel: args.vitrineRatingLabel === undefined ? existing.vitrineRatingLabel : args.vitrineRatingLabel,
      vitrineContentLabel: args.vitrineContentLabel === undefined ? existing.vitrineContentLabel : args.vitrineContentLabel,
      primaryColor: args.primaryColor ?? existing.primaryColor,
      accentColor: args.accentColor ?? existing.accentColor,
      nameFieldMode: args.nameFieldMode ?? existing.nameFieldMode,
      emailFieldMode: args.emailFieldMode ?? existing.emailFieldMode,
      cpfFieldMode: args.cpfFieldMode ?? existing.cpfFieldMode,
      expiresAt: args.expiresAt === undefined ? existing.expiresAt : args.expiresAt,
      maxUses: args.maxUses === undefined ? existing.maxUses : args.maxUses,
      checkoutTemplate: args.checkoutTemplate ?? existing.checkoutTemplate,
      acceptsBoleto: effectiveAcceptsBoleto,
      acceptsCard: effectiveAcceptsCard,
      maxInstallments: effectiveMaxInstallments,
      maxInstallmentsNoInterest: effectiveMaxInstallmentsNoInterest,
      updatedAt: new Date(),
    })
    .where(eq(paymentLinks.id, args.id))
    .returning();

  let planos = await listarPlanos(db, args.id);
  if (args.planos) {
    const planoRows = buildPlanoRows(args.planos);
    planos = await substituirPlanos(db, { linkId: args.id, userId: args.userId, planos: planoRows });
  }
  return { link: row, planos };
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

export interface CheckoutViewPlano {
  id: string;
  name: string | null;
  priceMode: "fixed" | "open";
  amountCents: number | null;
  minAmountCents: number | null;
  maxAmountCents: number | null;
}

export interface CheckoutView {
  linkId: string;
  slug: string;
  title: string;
  description: string | null;
  planos: CheckoutViewPlano[];
  feeMode: "absorb" | "pass";
  bannerImageUrl: string | null;
  avatarImageUrl: string | null;
  previewImageUrls: string[];
  checkoutTheme: "dark" | "light";
  vitrineDisplayName: string | null;
  vitrineRatingLabel: string | null;
  vitrineContentLabel: string | null;
  primaryColor: string;
  accentColor: string;
  fields: { name: FieldMode; email: FieldMode; cpf: FieldMode };
  expired: boolean;
  paused: boolean;
  exhausted: boolean;
  checkoutTemplate: "simples" | "creator" | "formal" | "completo";
  subscriberCount: number;
  acceptsBoleto: boolean;
  acceptsCard: boolean;
  maxInstallments: number;
  maxInstallmentsNoInterest: number;
}

/** Dados públicos do checkout. NÃO expõe userId nem custo interno. Preço nunca é um valor
 *  solto no topo — sempre a lista de planos (`link_plans`), servindo de base pra o front
 *  sempre mandar `planId` explícito nas mutations de cobrança (fecha a vulnerabilidade de
 *  preço manipulável do Creator antigo, ver `resolveCheckoutPricing`). */
export async function getCheckoutView(db: DB, slug: string): Promise<CheckoutView | null> {
  let resolved;
  try {
    resolved = await resolveCheckoutBySlug(db, slug);
  } catch {
    return null;
  }
  const { link: l } = resolved;

  // Count subscribers for this link
  const [countRow] = await db
    .select({ cnt: count(linkSubscribers.id) })
    .from(linkSubscribers)
    .where(eq(linkSubscribers.linkId, l.id));

  const planos = await listarPlanos(db, l.id);

  return {
    linkId: l.id,
    slug: l.slug,
    title: l.title,
    description: l.description,
    planos: planos.map((p) => ({
      id: p.id,
      name: p.name,
      priceMode: p.priceMode,
      amountCents: p.amountCents,
      minAmountCents: p.minAmountCents,
      maxAmountCents: p.maxAmountCents,
    })),
    feeMode: l.feeMode,
    bannerImageUrl: l.bannerImageUrl,
    avatarImageUrl: l.avatarImageUrl,
    previewImageUrls: l.previewImageUrlsJson ? JSON.parse(l.previewImageUrlsJson) as string[] : [],
    checkoutTheme: (l.checkoutTheme as "dark" | "light") ?? "dark",
    vitrineDisplayName: l.vitrineDisplayName,
    vitrineRatingLabel: l.vitrineRatingLabel,
    vitrineContentLabel: l.vitrineContentLabel,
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
  planId: string;
  payerName?: string;
  payerEmail?: string;
  payerCpf?: string;
  amountCents?: number; // só usado de fato se o plano resolvido for priceMode='open'
  couponCode?: string;
  postbackUrl: string;
}

export interface CheckoutResult {
  cobrancaId: string;
  qrCode: string;
  valorExibicaoCents: number; // o que o comprador paga
}

/** Pricing compartilhado do checkout (PIX/boleto/cartão/…): SEMPRE resolve o preço a partir
 *  de um `planId` explícito, escopado ao link (um `planId` de outro link é rejeitado com
 *  PLAN_NOT_FOUND — sem isso, um atacante poderia apontar pro plano mais barato de OUTRO link
 *  do mesmo lojista). `resolvePlanPrice` (Task 3) garante que planos `fixed` NUNCA aceitam
 *  `buyerAmountCents` — é a correção estrutural da vulnerabilidade do Creator antigo, onde o
 *  valor vinha solto do cliente. Aplica o cupom por cima e lança INVALID_AMOUNT se o valor
 *  final ficar <= 0. Roda dentro da transação de checkout do caller. */
export async function resolveCheckoutPricing(
  tx: Tx,
  l: PaymentLink,
  args: { planId: string; buyerAmountCents?: number; couponCode?: string },
): Promise<{ baseCents: number; discountCents: number; couponId: string | null; planId: string }> {
  const [plan] = await tx
    .select()
    .from(linkPlans)
    .where(and(eq(linkPlans.id, args.planId), eq(linkPlans.linkId, l.id)));
  if (!plan) throw new NotFoundError("PLAN_NOT_FOUND");

  const baseBefore = resolvePlanPrice(plan, args.buyerAmountCents);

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
  return { baseCents, discountCents, couponId, planId: plan.id };
}

/** Preview de parcelas do cartão para exibição ao comprador: para cada parcela de 1 até
 *  `maxInstallments` do link, calcula o valor total e por parcela, indicando se está dentro
 *  do limite "sem juros" (lojista absorve a taxa) ou se o repasse é aplicado ao comprador. */
export async function previewCardInstallments(
  db: DB,
  args: { slug: string; planId: string; amountCents?: number; couponCode?: string },
): Promise<{ installments: number; buyerTotalCents: number; perInstallmentCents: number; noInterest: boolean }[]> {
  const { link: l } = await resolveCheckoutBySlug(db, args.slug);
  const { baseCents: base } = await db.transaction((tx) =>
    resolveCheckoutPricing(tx, l, { planId: args.planId, buyerAmountCents: args.amountCents, couponCode: args.couponCode }),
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

    const { baseCents: base, discountCents, couponId, planId } = await resolveCheckoutPricing(tx, l, {
      planId: args.planId,
      buyerAmountCents: args.amountCents,
      couponCode: args.couponCode,
    });

    const { resolveFeeConfig } = await import("@/services/fee");
    const feeCfg = await resolveFeeConfig(tx, l.userId);

    // Venda de acesso Lovable tem margem própria da plataforma (spec 2026-07-28):
    // a taxa é percentual puro, configurável no admin, e SUBSTITUI a taxa de cash-in
    // do usuário. `custoGatewayCents` continua vindo do supplier: é custo real do
    // provedor PIX, não margem.
    const [planoPago] = planId
      ? await tx.select({ deliveryType: linkPlans.deliveryType }).from(linkPlans).where(eq(linkPlans.id, planId))
      : [];
    let cashInSchedule = feeCfg.cashIn;
    if (planoPago?.deliveryType === "lovable_account") {
      const { getLovableSettings } = await import("@/services/platform-settings");
      const { feeBps } = await getLovableSettings(tx);
      cashInSchedule = { percentBps: feeBps, fixedCents: 0 };
    }

    const result =
      l.feeMode === "pass" ? cashInNet(base, cashInSchedule) : cashInFace(base, cashInSchedule);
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
      planId,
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

    const { baseCents: base, discountCents, couponId, planId } = await resolveCheckoutPricing(tx, l, {
      planId: args.planId,
      buyerAmountCents: args.amountCents,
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
      planId,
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
    planId: computed.planId,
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
 *  (`sendCardDeliveryIfEnabled` em card-checkout.ts). A entrega é lida do PLANO pago
 *  (`link_plans`, via `linkPayments.planId`) — não mais do link, que perdeu as colunas
 *  hasDelivery/deliveryContent/etc na Task 2 (cada plano tem sua própria entrega desde a
 *  Task 6/7). No-op se o link não tem entrega, o plano não foi resolvido (planId null —
 *  pagamentos anteriores à Task 12), ou o pagador não deixou email. */
export async function sendDeliveryForLinkPayment(db: DB, where: SQL): Promise<void> {
  const row = await db
    .select({
      linkPaymentId: linkPayments.id,
      deliveryType: linkPlans.deliveryType,
      deliveryContent: linkPlans.deliveryContent,
      deliveryEmailSubject: linkPlans.deliveryEmailSubject,
      deliveryEmailBody: linkPlans.deliveryEmailBody,
      productName: paymentLinks.title,
      payerEmail: linkPayments.payerEmail,
      payerName: linkPayments.payerName,
    })
    .from(linkPayments)
    .innerJoin(paymentLinks, eq(linkPayments.paymentLinkId, paymentLinks.id))
    .leftJoin(linkPlans, eq(linkPayments.planId, linkPlans.id))
    .where(where)
    .limit(1)
    .then((r) => r[0] ?? null);

  if (!row) return;

  // Venda de acesso Lovable: provisiona a conta na Lambda e manda a credencial.
  // `provisionarVenda` nunca lança — o pagamento já foi creditado.
  if (row.deliveryType === 'lovable_account') {
    const { provisionarVenda } = await import('@/services/lovable');
    await provisionarVenda(db, { linkPaymentId: row.linkPaymentId });
    return;
  }

  if (row.deliveryType !== 'email_content' || !row.deliveryContent || !row.payerEmail) return;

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
