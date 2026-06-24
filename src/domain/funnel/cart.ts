// src/domain/funnel/cart.ts
import type { SaleItem, PriceVariationConfig } from "./config-types";
import { MIN_PIX_CENTS } from "@/domain/fee/fee-engine";

export function computeCart(
  items: SaleItem[],
  opts?: { discountCents?: number },
): { subtotalCents: number; discountCents: number; totalCents: number } {
  const subtotalCents = items.reduce(
    (s, it) => s + Math.round(it.priceCents) * Math.max(1, Math.round(it.quantity)),
    0,
  );
  const discountCents = Math.min(Math.max(0, Math.round(opts?.discountCents ?? 0)), subtotalCents);
  return { subtotalCents, discountCents, totalCents: subtotalCents - discountCents };
}

export function applyDiscount(
  subtotalCents: number,
  d: { discountType: "percentage" | "fixed"; discountValue: number },
): number {
  const raw =
    d.discountType === "percentage"
      ? Math.floor((subtotalCents * d.discountValue) / 100)
      : Math.round(d.discountValue);
  return Math.min(Math.max(0, raw), subtotalCents);
}

export function applyPriceVariation(baseCents: number, v: PriceVariationConfig): number {
  if (!v.enabled || v.amountCents <= 0) return baseCents;
  let delta = v.amountCents;
  if (v.direction === "random")
    delta = Math.floor(Math.random() * (v.amountCents + 1)) * (Math.random() < 0.5 ? -1 : 1);
  else if (v.direction === "decrease") delta = -v.amountCents;
  return Math.max(MIN_PIX_CENTS, baseCents + delta);
}
