import { assertCents } from "@/domain/money";
import type { FeeSchedule } from "@/domain/fee/fee-config";

/** fee(V) = ceil(V * bps / 10000) + fixed. Percentual arredonda PARA CIMA (favorece a casa). */
export function fee(baseCents: number, s: FeeSchedule): number {
  assertCents(baseCents);
  if (!Number.isInteger(s.percentBps) || s.percentBps < 0) throw new Error("invalid percentBps");
  assertCents(s.fixedCents);
  const pct = Math.ceil((baseCents * s.percentBps) / 10000);
  return pct + s.fixedCents;
}

export const MIN_CASH_IN_INVALID = "cash-in value too low: net credit would be <= 0";

/** Valor mínimo de PIX aceito pelo provedor (GGPix) para cash-in. Abaixo disso, /pix/in rejeita. */
export const MIN_PIX_CENTS = 500;

export interface CashInResult {
  payerPaysCents: number;
  feeCents: number;
  netCreditCents: number;
}

/** Modo "valor de face": usuário digita V que o pagador paga; recebe V - fee. */
export function cashInFace(valueCents: number, s: FeeSchedule): CashInResult {
  assertCents(valueCents);
  const feeCents = fee(valueCents, s);
  const netCreditCents = valueCents - feeCents;
  if (netCreditCents <= 0) throw new Error(MIN_CASH_IN_INVALID);
  return { payerPaysCents: valueCents, feeCents, netCreditCents };
}

/** Modo "líquido desejado": usuário quer receber N; calcula face G tal que G - fee(G) = N.
 *  Estimativa fechada + correção do arredondamento (ceil) por incremento. */
export function cashInNet(desiredNetCents: number, s: FeeSchedule): CashInResult {
  assertCents(desiredNetCents);
  if (desiredNetCents <= 0) throw new Error("desired net must be > 0");
  const denom = 1 - s.percentBps / 10000;
  if (denom <= 0) throw new Error("percentBps >= 100% is not invertible");
  let face = Math.ceil((desiredNetCents + s.fixedCents) / denom);
  // corrige para garantir net >= desejado (ajuste de no máx alguns centavos)
  while (face - fee(face, s) < desiredNetCents) face += 1;
  // garante que não pagamos a mais do que o necessário (mínimo face)
  while (face - 1 - fee(face - 1, s) >= desiredNetCents) face -= 1;
  const feeCents = fee(face, s);
  return { payerPaysCents: face, feeCents, netCreditCents: face - feeCents };
}

export interface CashOutResult {
  amountCents: number;
  feeCents: number;
  totalDebitCents: number;
}

/** Usuário informa A (o recebedor recebe A). Debita A + fee(A). */
export function cashOut(amountCents: number, s: FeeSchedule): CashOutResult {
  assertCents(amountCents);
  if (amountCents <= 0) throw new Error("amount must be > 0");
  const feeCents = fee(amountCents, s);
  return { amountCents, feeCents, totalDebitCents: amountCents + feeCents };
}

/** Maior A tal que A + fee(A) <= balance. Fórmula fechada + ajuste fino do ceil. */
export function aMax(balanceCents: number, s: FeeSchedule): number {
  assertCents(balanceCents);
  const raw = Math.floor(((balanceCents - s.fixedCents) * 10000) / (10000 + s.percentBps));
  let a = Math.max(0, raw);
  while (a > 0 && a + fee(a, s) > balanceCents) a -= 1;
  while (a + 1 + fee(a + 1, s) <= balanceCents) a += 1;
  return a;
}
