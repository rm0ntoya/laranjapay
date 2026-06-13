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
