import { assertCents } from '@/src/domain/money';
import type { FeeSchedule } from '@/src/domain/fee/fee-config';

/** fee(V) = ceil(V * bps / 10000) + fixed. Percentual arredonda PARA CIMA (favorece a casa). */
export function fee(baseCents: number, s: FeeSchedule): number {
  assertCents(baseCents);
  if (!Number.isInteger(s.percentBps) || s.percentBps < 0) throw new Error('invalid percentBps');
  assertCents(s.fixedCents);
  const pct = Math.ceil((baseCents * s.percentBps) / 10000);
  return pct + s.fixedCents;
}

export const MIN_CASH_IN_INVALID = 'cash-in value too low: net credit would be <= 0';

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
