/** Cálculo de dias úteis — puro, sem I/O. `holidays` é um Set de datas ISO
 *  ("YYYY-MM-DD") de feriados nacionais; sábado/domingo são sempre não-úteis. */

function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function isBusinessDay(date: Date, holidays: ReadonlySet<string>): boolean {
  const day = date.getUTCDay();
  if (day === 0 || day === 6) return false;
  return !holidays.has(toISO(date));
}

/** Anda `days` dias úteis a partir de `start` (não conta o próprio `start`, mesmo padrão
 *  bancário de "D+N"). `days` pode ser 0 (retorna o próximo dia útil se `start` cair em
 *  fim de semana/feriado, ou o próprio `start` se já for útil). */
export function addBusinessDays(start: Date, days: number, holidays: ReadonlySet<string>): Date {
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  if (days === 0) {
    while (!isBusinessDay(d, holidays)) d.setUTCDate(d.getUTCDate() + 1);
    return d;
  }
  let remaining = days;
  while (remaining > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (isBusinessDay(d, holidays)) remaining--;
  }
  return d;
}

export function nextBusinessDay(start: Date, holidays: ReadonlySet<string>): Date {
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + 1);
  while (!isBusinessDay(d, holidays)) d.setUTCDate(d.getUTCDate() + 1);
  return d;
}
