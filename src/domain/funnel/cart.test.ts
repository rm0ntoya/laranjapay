// src/domain/funnel/cart.test.ts
import { describe, it, expect } from "vitest";
import { computeCart, applyDiscount, applyPriceVariation } from "./cart";
import type { SaleItem } from "./config-types";

const item = (priceCents: number, quantity = 1): SaleItem => ({
  id: "x",
  type: "plan",
  name: "P",
  priceCents,
  quantity,
});

describe("cart", () => {
  it("soma subtotal e total sem desconto", () => {
    expect(computeCart([item(1000), item(500, 2)])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      totalCents: 2000,
    });
  });
  it("aplica desconto e nunca deixa total negativo", () => {
    expect(computeCart([item(1000)], { discountCents: 1500 })).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      totalCents: 0,
    });
  });
  it("applyDiscount percentual usa floor", () => {
    expect(applyDiscount(1000, { discountType: "percentage", discountValue: 33 })).toBe(330);
  });
  it("applyDiscount fixo clampa ao subtotal", () => {
    expect(applyDiscount(1000, { discountType: "fixed", discountValue: 5000 })).toBe(1000);
  });
  it("applyPriceVariation increase nunca abaixo do minimo", () => {
    expect(
      applyPriceVariation(900, { enabled: true, amountCents: 50, direction: "increase" }),
    ).toBeGreaterThanOrEqual(500);
    expect(
      applyPriceVariation(900, { enabled: true, amountCents: 50, direction: "increase" }),
    ).toBe(950);
  });
  it("variation desligada retorna base", () => {
    expect(
      applyPriceVariation(900, { enabled: false, amountCents: 50, direction: "increase" }),
    ).toBe(900);
  });
});
