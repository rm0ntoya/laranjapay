/** Validações/formatação de cartão de crédito — funções puras, sem I/O, sem imports de
 *  banco. Seguras pra rodar tanto no servidor quanto direto num componente client (ao
 *  contrário de services/card-checkout.ts, que importa drizzle e não pode ser bundlado
 *  pro navegador). */

/** Algoritmo de Luhn — valida o número do cartão antes de gastar uma chamada à Asaas. */
export function luhnOk(num: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = num.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return num.length >= 13 && num.length <= 19 && sum % 10 === 0;
}

/** Agrupa dígitos em blocos de 4 pra exibição (ex.: "4111 1111 1111 1111"). */
export function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

/** Formata entrada livre de validade como "MM/AA", inserindo a barra automaticamente. */
export function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

/** true se "MM/AA" é uma validade formalmente válida (mês 1-12) e ainda não vencida. */
export function isExpiryValid(expiry: string): boolean {
  const m = /^(\d{2})\/(\d{2})$/.exec(expiry);
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  const expiresAt = new Date(year, month, 0, 23, 59, 59);
  return expiresAt >= new Date();
}
