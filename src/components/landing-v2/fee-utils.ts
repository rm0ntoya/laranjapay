export function fmtBRL(n: number): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Extrai centavos de um input livre: só dígitos, máx 9 chars. */
export function parseCentavos(raw: string): number {
  return Number(raw.replace(/\D/g, "").slice(0, 9)) || 0;
}
