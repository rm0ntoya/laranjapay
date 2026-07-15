// Conversões da linha digitável (47 dígitos) do boleto bancário.
//
// A linha digitável é um rearranjo determinístico do código de barras (44 dígitos)
// definido pela FEBRABAN — dá pra reconstruir o código de barras sem chamar a API:
//
//   barras:  BBB M D FFFF VVVVVVVVVV CCCCCCCCCCCCCCCCCCCCCCCCC
//            banco(3) moeda(1) dvGeral(1) fator(4) valor(10) campoLivre(25)
//   linha:   [BBB M CL0-4 dv1] [CL5-14 dv2] [CL15-24 dv3] [dvGeral] [fator+valor]
//
// dv1-dv3 são módulo-10 de cada campo; são validados aqui antes de reconstruir.

/** Módulo 10 (FEBRABAN) — DV dos campos 1-3 da linha digitável. */
export function modulo10(digits: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    const p = Number(digits[i]) * weight;
    sum += p > 9 ? p - 9 : p;
    weight = weight === 2 ? 1 : 2;
  }
  return (10 - (sum % 10)) % 10;
}

/** Remove tudo que não é dígito. */
export function somenteDigitos(s: string): string {
  return s.replace(/\D/g, "");
}

/**
 * Reconstrói o código de barras (44 dígitos) a partir da linha digitável (47).
 * Valida os DVs módulo-10 dos três campos; retorna null se a linha for inválida.
 */
export function linhaDigitavelParaCodigoBarras(linha: string): string | null {
  const d = somenteDigitos(linha);
  if (d.length !== 47) return null;

  const campo1 = d.slice(0, 9);
  const dv1 = Number(d[9]);
  const campo2 = d.slice(10, 20);
  const dv2 = Number(d[20]);
  const campo3 = d.slice(21, 31);
  const dv3 = Number(d[31]);
  const dvGeral = d[32];
  const fatorValor = d.slice(33, 47);

  if (modulo10(campo1) !== dv1 || modulo10(campo2) !== dv2 || modulo10(campo3) !== dv3) {
    return null;
  }

  const banco = campo1.slice(0, 3);
  const moeda = campo1.slice(3, 4);
  const campoLivre = campo1.slice(4, 9) + campo2 + campo3;

  return `${banco}${moeda}${dvGeral}${fatorValor}${campoLivre}`;
}

/** Formata os 47 dígitos no padrão visual: 00000.00000 00000.000000 00000.000000 0 00000000000000 */
export function formatarLinhaDigitavel(linha: string): string {
  const d = somenteDigitos(linha);
  if (d.length !== 47) return linha;
  return `${d.slice(0, 5)}.${d.slice(5, 10)} ${d.slice(10, 15)}.${d.slice(15, 21)} ${d.slice(21, 26)}.${d.slice(26, 32)} ${d[32]} ${d.slice(33)}`;
}
