export function centsToReais(cents: number): number {
  return Math.round(cents) / 100;
}

export function reaisToCents(reais: number): number {
  if (!(reais >= 0) || !Number.isFinite(reais)) throw new Error('valor inválido');
  return Math.round(reais * 100);
}
