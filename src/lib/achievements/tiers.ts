// Marcos em centavos: 0, 10k, 100k, 500k, 1M, 5M, 10M (R$).
export const TIERS_CENTS = [0, 1_000_000, 10_000_000, 50_000_000, 100_000_000, 500_000_000, 1_000_000_000] as const;

export function tierAtual(totalCents: number): number {
  let cur: number = TIERS_CENTS[0];
  for (const t of TIERS_CENTS) if (totalCents >= t) cur = t;
  return cur;
}

export function proximoTier(totalCents: number): number | null {
  for (const t of TIERS_CENTS) if (totalCents < t) return t;
  return null;
}

/** Progresso (0-100) dentro da faixa [tierAtual, proximoTier]. 100 no topo. */
export function progressoPct(totalCents: number): number {
  const base = tierAtual(totalCents);
  const next = proximoTier(totalCents);
  if (next === null) return 100;
  const span = next - base;
  if (span <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((totalCents - base) / span) * 100)));
}
