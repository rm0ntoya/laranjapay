/** Matemática pura do simulador "quanto vou receber líquido" — mesma fórmula usada
 *  pra cobrar de verdade (percentual em bps + parcela fixa), só que sem tocar em
 *  nenhuma transação real. amountCents é o valor BRUTO que o comprador paga. */
export function simulateNetReceived(
  amountCents: number,
  fee: { percentBps: number; fixedCents: number },
): { grossCents: number; feeCents: number; netCents: number } {
  if (!Number.isFinite(amountCents) || amountCents < 0) {
    return { grossCents: 0, feeCents: 0, netCents: 0 };
  }
  const percentPart = Math.round((amountCents * fee.percentBps) / 10000);
  const feeCents = Math.min(amountCents, percentPart + fee.fixedCents);
  const netCents = amountCents - feeCents;
  return { grossCents: Math.round(amountCents), feeCents, netCents };
}

/** Caminho inverso: "quero receber X líquido, quanto devo cobrar do comprador?"
 *  Resolve gross = (net + fixed) / (1 - percent) e arredonda pro centavo acima
 *  (garante que o líquido nunca fica abaixo do desejado por causa de arredondamento). */
export function simulateGrossNeeded(
  netCents: number,
  fee: { percentBps: number; fixedCents: number },
): number {
  if (!Number.isFinite(netCents) || netCents < 0) return 0;
  const percent = fee.percentBps / 10000;
  if (percent >= 1) return Infinity;
  const gross = (netCents + fee.fixedCents) / (1 - percent);
  return Math.ceil(gross);
}
