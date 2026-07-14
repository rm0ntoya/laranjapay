export const TOTAL_RECEBIDO = 187450

export const TIERS = [
  { valor: 10_000, label: 'R$ 10k' },
  { valor: 100_000, label: 'R$ 100k' },
  { valor: 500_000, label: 'R$ 500k' },
  { valor: 1_000_000, label: 'R$ 1M' },
  { valor: 5_000_000, label: 'R$ 5M' },
  { valor: 10_000_000, label: 'R$ 10M' },
]

export const proximoTier = TIERS.find((t) => t.valor > TOTAL_RECEBIDO)
export const tierAnterior = [...TIERS].reverse().find((t) => t.valor <= TOTAL_RECEBIDO)
export const progressoPct = proximoTier
  ? Math.round(((TOTAL_RECEBIDO - (tierAnterior?.valor ?? 0)) / (proximoTier.valor - (tierAnterior?.valor ?? 0))) * 100)
  : 100
