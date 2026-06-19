import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { p as paymentLinks, c as cobrancas, l as linkPayments } from "./payment-links-DNqLy5sm.mjs";
import { p as products } from "./products-Cicf4h9Z.mjs";
import { c as customAlphabet } from "../_libs/nanoid.mjs";
import { DomainError, NotFoundError } from "./errors-DCp6SoFk.mjs";
import { a as cashInNet, c as cashInFace } from "./fee-engine-nDIOvC5J.mjs";
import { validateCoupon } from "./coupon-DGo_vK0Q.mjs";
import { e as eq, v as desc, a as and } from "../_libs/drizzle-orm.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
import "./link-assets-DPpS-pFc.mjs";
import "./transacoes-4n2rYAxz.mjs";
import "./contas-DDIxwOxx.mjs";
import "node:crypto";
const SLUG_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const nano = customAlphabet(SLUG_ALPHABET, 12);
function generateSlug() {
  return nano();
}
function isValidHexColor(s) {
  return /^#[0-9a-fA-F]{6}$/.test(s);
}
function resolveBasePriceCents(input) {
  let base;
  if (input.priceMode === "fixed") {
    base = input.amountCents ?? 0;
  } else if (input.priceMode === "product") {
    base = input.productPriceCents ?? 0;
  } else {
    const v = input.buyerAmountCents ?? 0;
    const min = input.minAmountCents ?? 1;
    const max = input.maxAmountCents ?? Number.MAX_SAFE_INTEGER;
    if (v < min) throw new DomainError("valor abaixo do mínimo permitido", "AMOUNT_BELOW_MIN");
    if (v > max) throw new DomainError("valor acima do máximo permitido", "AMOUNT_ABOVE_MAX");
    base = v;
  }
  if (!Number.isInteger(base) || base <= 0) {
    throw new DomainError("preço inválido", "INVALID_AMOUNT");
  }
  return base;
}
function validatePricing(args) {
  if (args.priceMode === "fixed") {
    if (!args.amountCents || args.amountCents <= 0) throw new DomainError("informe o valor do link", "INVALID_AMOUNT");
  } else if (args.priceMode === "product") {
    if (!args.productId) throw new DomainError("selecione um produto", "PRODUCT_REQUIRED");
  } else {
    const min = args.minAmountCents ?? 0;
    const max = args.maxAmountCents ?? 0;
    if (min <= 0 || max <= 0 || min > max) throw new DomainError("faixa de valores inválida", "INVALID_RANGE");
  }
}
function validateColors(args) {
  if (args.primaryColor && !isValidHexColor(args.primaryColor)) throw new DomainError("cor primária inválida", "INVALID_COLOR");
  if (args.accentColor && !isValidHexColor(args.accentColor)) throw new DomainError("cor de destaque inválida", "INVALID_COLOR");
}
async function criarLink(db, args) {
  if (!args.title.trim()) throw new DomainError("título obrigatório", "INVALID_TITLE");
  validatePricing(args);
  validateColors(args);
  if (args.priceMode === "product" && args.productId) {
    const [p] = await db.select({ id: products.id }).from(products).where(and(eq(products.id, args.productId), eq(products.userId, args.userId)));
    if (!p) throw new NotFoundError("produto não encontrado");
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await db.insert(paymentLinks).values({
        userId: args.userId,
        slug: generateSlug(),
        title: args.title.trim(),
        description: args.description,
        priceMode: args.priceMode,
        productId: args.productId ?? null,
        amountCents: args.amountCents ?? null,
        minAmountCents: args.minAmountCents ?? null,
        maxAmountCents: args.maxAmountCents ?? null,
        feeMode: args.feeMode ?? "absorb",
        bannerAssetId: args.bannerAssetId ?? null,
        primaryColor: args.primaryColor ?? "#10b981",
        accentColor: args.accentColor ?? "#0ea5e9",
        collectPayerName: args.collectPayerName ?? true,
        expiresAt: args.expiresAt ?? null,
        maxUses: args.maxUses ?? null
      }).returning();
      return row;
    } catch (err) {
      if (err instanceof Error && "code" in err && err.code === "23505" && attempt < 4) continue;
      throw err;
    }
  }
  throw new DomainError("falha ao gerar link", "SLUG_COLLISION");
}
async function listarLinks(db, userId) {
  return db.select().from(paymentLinks).where(eq(paymentLinks.userId, userId)).orderBy(desc(paymentLinks.createdAt));
}
async function getLinkById(db, args) {
  const [row] = await db.select().from(paymentLinks).where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId)));
  return row ?? null;
}
async function atualizarLink(db, args) {
  const existing = await getLinkById(db, { userId: args.userId, id: args.id });
  if (!existing) throw new NotFoundError("link não encontrado");
  validateColors(args);
  const merged = { ...existing, ...args };
  validatePricing(merged);
  const [row] = await db.update(paymentLinks).set({
    title: args.title?.trim() ?? existing.title,
    description: args.description ?? existing.description,
    priceMode: args.priceMode ?? existing.priceMode,
    productId: args.productId === void 0 ? existing.productId : args.productId,
    amountCents: args.amountCents === void 0 ? existing.amountCents : args.amountCents,
    minAmountCents: args.minAmountCents === void 0 ? existing.minAmountCents : args.minAmountCents,
    maxAmountCents: args.maxAmountCents === void 0 ? existing.maxAmountCents : args.maxAmountCents,
    feeMode: args.feeMode ?? existing.feeMode,
    bannerAssetId: args.bannerAssetId === void 0 ? existing.bannerAssetId : args.bannerAssetId,
    primaryColor: args.primaryColor ?? existing.primaryColor,
    accentColor: args.accentColor ?? existing.accentColor,
    collectPayerName: args.collectPayerName ?? existing.collectPayerName,
    expiresAt: args.expiresAt === void 0 ? existing.expiresAt : args.expiresAt,
    maxUses: args.maxUses === void 0 ? existing.maxUses : args.maxUses,
    updatedAt: /* @__PURE__ */ new Date()
  }).where(eq(paymentLinks.id, args.id)).returning();
  return row;
}
async function pausarLink(db, args) {
  const res = await db.update(paymentLinks).set({ status: "paused", updatedAt: /* @__PURE__ */ new Date() }).where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId))).returning({ id: paymentLinks.id });
  if (res.length === 0) throw new NotFoundError("link não encontrado");
}
async function ativarLink(db, args) {
  const res = await db.update(paymentLinks).set({ status: "active", updatedAt: /* @__PURE__ */ new Date() }).where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId))).returning({ id: paymentLinks.id });
  if (res.length === 0) throw new NotFoundError("link não encontrado");
}
async function getCheckoutView(db, slug) {
  const [l] = await db.select().from(paymentLinks).where(eq(paymentLinks.slug, slug));
  if (!l) return null;
  let amountCents = l.amountCents;
  if (l.priceMode === "product" && l.productId) {
    const [p] = await db.select({ price: products.priceCents }).from(products).where(eq(products.id, l.productId));
    amountCents = p?.price ?? null;
  }
  return {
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
    collectPayerName: l.collectPayerName,
    expired: !!l.expiresAt && l.expiresAt.getTime() <= Date.now(),
    paused: l.status === "paused",
    exhausted: l.maxUses != null && l.usedCount >= l.maxUses
  };
}
const COBRANCA_TTL_MS = 30 * 60 * 1e3;
async function criarCheckoutCobranca(db, bspay, args) {
  const computed = await db.transaction(async (tx) => {
    const [l] = await tx.select().from(paymentLinks).where(eq(paymentLinks.slug, args.slug));
    if (!l) throw new NotFoundError("link não encontrado");
    if (l.status !== "active") throw new DomainError("link indisponível", "LINK_PAUSED");
    if (l.expiresAt && l.expiresAt.getTime() <= Date.now()) throw new DomainError("link expirado", "LINK_EXPIRED");
    if (l.maxUses != null && l.usedCount >= l.maxUses) throw new DomainError("link esgotado", "LINK_EXHAUSTED");
    let productPriceCents = l.amountCents;
    if (l.priceMode === "product" && l.productId) {
      const [p] = await tx.select({ price: products.priceCents }).from(products).where(eq(products.id, l.productId));
      productPriceCents = p?.price ?? null;
    }
    const baseBefore = resolveBasePriceCents({
      priceMode: l.priceMode,
      amountCents: l.amountCents,
      productPriceCents,
      buyerAmountCents: args.amountCents,
      minAmountCents: l.minAmountCents,
      maxAmountCents: l.maxAmountCents
    });
    let discountCents = 0;
    let couponId = null;
    if (args.couponCode && args.couponCode.trim()) {
      const v = await validateCoupon(tx, { userId: l.userId, paymentLinkId: l.id, code: args.couponCode, baseCents: baseBefore });
      discountCents = v.discountCents;
      couponId = v.coupon.id;
    }
    const base = baseBefore - discountCents;
    if (base <= 0) throw new DomainError("valor final inválido", "INVALID_AMOUNT");
    const { resolveFeeConfig } = await import("./fee-B6O1z0Y9.mjs");
    const feeCfg = await resolveFeeConfig(tx, l.userId);
    const result = l.feeMode === "pass" ? cashInNet(base, feeCfg.cashIn) : cashInFace(base, feeCfg.cashIn);
    const [seller] = await tx.select({ name: users.fullName, cpf: users.cpf }).from(users).where(eq(users.id, l.userId));
    const [cob] = await tx.insert(cobrancas).values({
      userId: l.userId,
      valorBaseCents: result.payerPaysCents,
      taxaCents: result.feeCents,
      liquidoCents: result.netCreditCents,
      descricao: l.title,
      status: "pending",
      expiresAt: new Date(Date.now() + COBRANCA_TTL_MS),
      paymentLinkId: l.id
    }).returning();
    await tx.insert(linkPayments).values({
      paymentLinkId: l.id,
      cobrancaId: cob.id,
      couponId,
      payerName: args.payerName ?? null,
      grossAmountCents: result.payerPaysCents,
      discountCents
    });
    return {
      cobrancaId: cob.id,
      payerPaysCents: result.payerPaysCents,
      payerName: args.payerName ?? seller?.name ?? "Cliente",
      payerDoc: seller?.cpf ?? "",
      externalId: cob.id
    };
  });
  const qr = await bspay.createQrCode({
    amountCents: computed.payerPaysCents,
    externalId: computed.externalId,
    payer: { name: computed.payerName, document: computed.payerDoc }
  });
  await db.update(cobrancas).set({ bspayRef: qr.bspayRef, qrCode: qr.copyPaste }).where(eq(cobrancas.id, computed.cobrancaId));
  return { cobrancaId: computed.cobrancaId, qrCode: qr.copyPaste, valorExibicaoCents: computed.payerPaysCents };
}
async function getCheckoutStatus(db, cobrancaId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cobrancaId)) return { status: "not_found" };
  const [c] = await db.select({ status: cobrancas.status }).from(cobrancas).where(eq(cobrancas.id, cobrancaId));
  return { status: c?.status ?? "not_found" };
}
export {
  ativarLink,
  atualizarLink,
  criarCheckoutCobranca,
  criarLink,
  getCheckoutStatus,
  getCheckoutView,
  getLinkById,
  listarLinks,
  pausarLink
};
