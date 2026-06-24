import { customAlphabet } from "nanoid";
import { DomainError } from "@/lib/errors";
import { MIN_PIX_CENTS } from "@/domain/fee/fee-engine";

const SLUG_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const nano = customAlphabet(SLUG_ALPHABET, 12);

export function generateSlug(): string {
  return nano();
}

export function isValidHexColor(s: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(s);
}

export type PriceMode = "fixed" | "open" | "offer";

export interface ResolvePriceInput {
  priceMode: PriceMode;
  amountCents?: number | null;
  offerPriceCents?: number | null;
  buyerAmountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
}

export function resolveBasePriceCents(input: ResolvePriceInput): number {
  let base: number;
  if (input.priceMode === "fixed") {
    base = input.amountCents ?? 0;
  } else if (input.priceMode === "offer") {
    base = input.offerPriceCents ?? 0;
  } else {
    const v = input.buyerAmountCents ?? 0;
    const min = input.minAmountCents ?? MIN_PIX_CENTS;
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
