import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

interface CachedHolidays { dates: string[]; expiresAt: number }
const holidayCache = new Map<number, CachedHolidays>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // feriados de um ano não mudam — 24h de cache é sobra

/** Feriados nacionais de `year` via BrasilAPI (pública, sem chave). Se a API estiver fora
 *  do ar, degrada pra lista vazia (calculadora ainda funciona contando só fim de semana —
 *  melhor um resultado aproximado do que travar a página). */
async function fetchNationalHolidays(year: number): Promise<string[]> {
  const cached = holidayCache.get(year);
  if (cached && cached.expiresAt > Date.now()) return cached.dates;

  try {
    const res = await fetch(`https://brasilapi.com.br/api/feriados/v1/${year}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`brasilapi: ${res.status}`);
    const json = (await res.json()) as Array<{ date: string }>;
    const dates = json.map((h) => h.date);
    holidayCache.set(year, { dates, expiresAt: Date.now() + CACHE_TTL_MS });
    return dates;
  } catch (err) {
    console.error('[business-days] falha ao buscar feriados, seguindo sem eles', err);
    return [];
  }
}

const schema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  businessDays: z.number().int().min(0).max(365),
});

export const calcularDiaUtilFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(schema)
  .handler(async ({ data }) => {
    const { addBusinessDays } = await import('@/domain/business-days');
    const start = new Date(`${data.startDate}T00:00:00.000Z`);
    const years = [start.getUTCFullYear(), start.getUTCFullYear() + 1];
    const holidayLists = await Promise.all(years.map(fetchNationalHolidays));
    const holidays = new Set(holidayLists.flat());
    const result = addBusinessDays(start, data.businessDays, holidays);
    return { resultDate: result.toISOString().slice(0, 10) };
  });
