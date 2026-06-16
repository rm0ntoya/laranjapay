import { eq, and, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { AnyDb } from '@/services/ledger';
import { coupons, type Coupon } from '@/db/schema';
import { normalizeCouponCode, computeDiscountCents } from '@/domain/coupon';
import { DomainError, ConflictError } from '@/lib/errors';

export interface CriarCupomArgs {
  userId: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  paymentLinkId?: string | null;
  maxRedemptions?: number | null;
  expiresAt?: Date | null;
}

export async function criarCupom(db: DB, args: CriarCupomArgs): Promise<Coupon> {
  const code = normalizeCouponCode(args.code);
  if (!code) throw new DomainError('código obrigatório', 'INVALID_CODE');
  if (!Number.isInteger(args.discountValue) || args.discountValue <= 0) {
    throw new DomainError('valor de desconto inválido', 'INVALID_DISCOUNT');
  }
  if (args.discountType === 'percent' && args.discountValue > 10000) {
    throw new DomainError('percentual acima de 100%', 'INVALID_DISCOUNT');
  }
  try {
    const [row] = await db.insert(coupons).values({
      userId: args.userId, code, discountType: args.discountType, discountValue: args.discountValue,
      paymentLinkId: args.paymentLinkId ?? null,
      maxRedemptions: args.maxRedemptions ?? null, expiresAt: args.expiresAt ?? null,
    }).returning();
    return row;
  } catch (err) {
    if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
      throw new ConflictError('já existe um cupom com esse código');
    }
    throw err;
  }
}

export async function listarCupons(db: DB, userId: string): Promise<Coupon[]> {
  return db.select().from(coupons).where(eq(coupons.userId, userId)).orderBy(desc(coupons.createdAt));
}

export async function excluirCupom(db: DB, args: { userId: string; id: string }): Promise<void> {
  await db.delete(coupons).where(and(eq(coupons.id, args.id), eq(coupons.userId, args.userId)));
}

export interface ValidateCouponArgs {
  userId: string;
  paymentLinkId: string | null;
  code: string;
  baseCents: number;
}

/** Valida cupom e retorna o desconto. Use dentro da transação do checkout.
 *  Aceita AnyDb para rodar tanto fora quanto dentro de tx. */
export async function validateCoupon(db: AnyDb, args: ValidateCouponArgs): Promise<{ coupon: Coupon; discountCents: number }> {
  const code = normalizeCouponCode(args.code);
  const [c] = await db.select().from(coupons)
    .where(and(eq(coupons.userId, args.userId), eq(coupons.code, code)));
  if (!c || !c.active) throw new DomainError('cupom inválido', 'COUPON_INVALID');
  if (c.expiresAt && c.expiresAt.getTime() <= Date.now()) throw new DomainError('cupom expirado', 'COUPON_EXPIRED');
  if (c.maxRedemptions != null && c.redeemedCount >= c.maxRedemptions) throw new DomainError('cupom esgotado', 'COUPON_EXHAUSTED');
  if (c.paymentLinkId && c.paymentLinkId !== args.paymentLinkId) throw new DomainError('cupom não aplicável a este link', 'COUPON_NOT_APPLICABLE');
  const discountCents = computeDiscountCents(args.baseCents, c.discountType, c.discountValue);
  return { coupon: c, discountCents };
}
