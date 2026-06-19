import { a as coupons } from "./payment-links-DNqLy5sm.mjs";
import { DomainError, ConflictError } from "./errors-DCp6SoFk.mjs";
import { a as and, e as eq, v as desc } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
import "./products-Cicf4h9Z.mjs";
import "./link-assets-DPpS-pFc.mjs";
import "./transacoes-4n2rYAxz.mjs";
import "./contas-DDIxwOxx.mjs";
function normalizeCouponCode(raw) {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}
function computeDiscountCents(baseCents, type, discountValue) {
  let d;
  if (type === "percent") {
    d = Math.floor(baseCents * discountValue / 1e4);
  } else {
    d = discountValue;
  }
  if (d < 0) d = 0;
  if (d > baseCents - 1) d = baseCents - 1;
  return d;
}
async function criarCupom(db, args) {
  const code = normalizeCouponCode(args.code);
  if (!code) throw new DomainError("código obrigatório", "INVALID_CODE");
  if (!Number.isInteger(args.discountValue) || args.discountValue <= 0) {
    throw new DomainError("valor de desconto inválido", "INVALID_DISCOUNT");
  }
  if (args.discountType === "percent" && args.discountValue > 1e4) {
    throw new DomainError("percentual acima de 100%", "INVALID_DISCOUNT");
  }
  try {
    const [row] = await db.insert(coupons).values({
      userId: args.userId,
      code,
      discountType: args.discountType,
      discountValue: args.discountValue,
      paymentLinkId: args.paymentLinkId ?? null,
      maxRedemptions: args.maxRedemptions ?? null,
      expiresAt: args.expiresAt ?? null
    }).returning();
    return row;
  } catch (err) {
    if (err instanceof Error && "code" in err && err.code === "23505") {
      throw new ConflictError("já existe um cupom com esse código");
    }
    throw err;
  }
}
async function listarCupons(db, userId) {
  return db.select().from(coupons).where(eq(coupons.userId, userId)).orderBy(desc(coupons.createdAt));
}
async function excluirCupom(db, args) {
  await db.delete(coupons).where(and(eq(coupons.id, args.id), eq(coupons.userId, args.userId)));
}
async function validateCoupon(db, args) {
  const code = normalizeCouponCode(args.code);
  const [c] = await db.select().from(coupons).where(and(eq(coupons.userId, args.userId), eq(coupons.code, code)));
  if (!c || !c.active) throw new DomainError("cupom inválido", "COUPON_INVALID");
  if (c.expiresAt && c.expiresAt.getTime() <= Date.now()) throw new DomainError("cupom expirado", "COUPON_EXPIRED");
  if (c.maxRedemptions != null && c.redeemedCount >= c.maxRedemptions) throw new DomainError("cupom esgotado", "COUPON_EXHAUSTED");
  if (c.paymentLinkId && c.paymentLinkId !== args.paymentLinkId) throw new DomainError("cupom não aplicável a este link", "COUPON_NOT_APPLICABLE");
  const discountCents = computeDiscountCents(args.baseCents, c.discountType, c.discountValue);
  return { coupon: c, discountCents };
}
export {
  criarCupom,
  excluirCupom,
  listarCupons,
  validateCoupon
};
