import { and, asc, eq, gte, lte } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { contas, ledgerEntries, transacoes } from '@/src/db/schema';
import { DomainError } from '@/src/lib/errors';

export type Agrupamento = 'dia' | 'semana' | 'mes';

export interface RelatorioFiltros {
  de?: string; // yyyy-mm-dd, civil date em America/Sao_Paulo
  ate?: string; // yyyy-mm-dd, civil date em America/Sao_Paulo
  agrupamento?: Agrupamento;
}

export interface RelatorioSeriePonto {
  periodo: string; // yyyy-mm-dd (dia/semana, início da semana=segunda) ou yyyy-mm (mes)
  entradasCents: number;
  saidasCents: number;
  saldoCents: number; // saldo acumulado ao final do período
}

export interface RelatorioResultado {
  serie: RelatorioSeriePonto[];
  totalTaxasCents: number;
  volumeCents: number;
  ticketMedioCents: number;
  totalTransacoes: number;
}

const AGRUPAMENTOS: Agrupamento[] = ['dia', 'semana', 'mes'];
const DIA_MS = 24 * 60 * 60 * 1000;
// America/Sao_Paulo é UTC-3 fixo (sem horário de verão desde 2019).
const SP_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Converte um instante UTC para a "data civil deslocada" usada para extrair dia/semana/mês em SP. */
function toSaoPauloShifted(d: Date): Date {
  return new Date(d.getTime() - SP_OFFSET_MS);
}

function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** d é uma data deslocada para SP (ver toSaoPauloShifted). Retorna a chave do período. */
function periodKey(d: Date, agrupamento: Agrupamento): string {
  if (agrupamento === 'mes') return fmtDate(d).slice(0, 7);
  if (agrupamento === 'dia') return fmtDate(d);
  const dow = d.getUTCDay(); // 0=domingo..6=sábado
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return fmtDate(new Date(d.getTime() + diffToMonday * DIA_MS));
}

/** Gera as chaves de período (em ordem) cobrindo [deStr, ateStr], ambos yyyy-mm-dd civis em SP. */
function generatePeriodKeys(deStr: string, ateStr: string, agrupamento: Agrupamento): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  let cursor = new Date(`${deStr}T00:00:00.000Z`);
  const end = new Date(`${ateStr}T00:00:00.000Z`);
  while (cursor.getTime() <= end.getTime()) {
    const key = periodKey(cursor, agrupamento);
    if (!seen.has(key)) { seen.add(key); keys.push(key); }
    cursor = new Date(cursor.getTime() + DIA_MS);
  }
  return keys;
}

export async function obterRelatorio(
  db: DB, userId: string, filtros: RelatorioFiltros = {},
): Promise<RelatorioResultado> {
  const agrupamento = filtros.agrupamento ?? 'dia';
  if (!AGRUPAMENTOS.includes(agrupamento)) {
    throw new DomainError('agrupamento inválido', 'INVALID_AGRUPAMENTO');
  }

  const hojeSP = toSaoPauloShifted(new Date());
  const ateStr = filtros.ate ?? fmtDate(hojeSP);
  const ate = new Date(`${ateStr}T00:00:00.000Z`);
  if (isNaN(ate.getTime())) throw new DomainError('data final inválida', 'INVALID_PERIOD');

  const deStr = filtros.de ?? fmtDate(new Date(ate.getTime() - 29 * DIA_MS));
  const de = new Date(`${deStr}T00:00:00.000Z`);
  if (isNaN(de.getTime())) throw new DomainError('data inicial inválida', 'INVALID_PERIOD');

  if (de > ate) throw new DomainError('período inválido: data final antes da inicial', 'INVALID_PERIOD');

  // Limites em UTC correspondentes ao início do dia "de" e ao fim do dia "ate", em SP.
  const deUtc = new Date(de.getTime() + SP_OFFSET_MS);
  const ateUtc = new Date(ate.getTime() + SP_OFFSET_MS + DIA_MS - 1);

  const [conta] = await db.select({ id: contas.id }).from(contas).where(eq(contas.userId, userId));
  const contaId = conta?.id;

  const [txs, ledgerNoPeriodo, ledgerAntes] = await Promise.all([
    db.select().from(transacoes)
      .where(and(
        eq(transacoes.userId, userId),
        eq(transacoes.estado, 'completed'),
        gte(transacoes.createdAt, deUtc),
        lte(transacoes.createdAt, ateUtc),
      ))
      .orderBy(asc(transacoes.createdAt)),
    contaId
      ? db.select({ valorCents: ledgerEntries.valorCents, createdAt: ledgerEntries.createdAt })
        .from(ledgerEntries)
        .where(and(
          eq(ledgerEntries.contaId, contaId),
          gte(ledgerEntries.createdAt, deUtc),
          lte(ledgerEntries.createdAt, ateUtc),
        ))
        .orderBy(asc(ledgerEntries.createdAt))
      : Promise.resolve([]),
    contaId
      ? db.select({ valorCents: ledgerEntries.valorCents })
        .from(ledgerEntries)
        .where(and(
          eq(ledgerEntries.contaId, contaId),
          lte(ledgerEntries.createdAt, new Date(deUtc.getTime() - 1)),
        ))
      : Promise.resolve([]),
  ]);

  const periodKeys = generatePeriodKeys(deStr, ateStr, agrupamento);
  const buckets = new Map<string, { entradas: number; saidas: number; saldoDelta: number }>();
  for (const key of periodKeys) buckets.set(key, { entradas: 0, saidas: 0, saldoDelta: 0 });

  let totalTaxasCents = 0;
  let volumeCents = 0;

  for (const tx of txs) {
    const key = periodKey(toSaoPauloShifted(tx.createdAt), agrupamento);
    const bucket = buckets.get(key);
    if (bucket) {
      if (tx.direcao === 'cash_in') bucket.entradas += tx.valorBaseCents;
      else bucket.saidas += tx.valorBaseCents + tx.taxaCents;
    }
    totalTaxasCents += tx.taxaCents;
    volumeCents += tx.valorBaseCents;
  }

  for (const entry of ledgerNoPeriodo) {
    const key = periodKey(toSaoPauloShifted(entry.createdAt), agrupamento);
    const bucket = buckets.get(key);
    if (bucket) bucket.saldoDelta += entry.valorCents;
  }

  const baseline = ledgerAntes.reduce((sum, e) => sum + e.valorCents, 0);

  let saldoAcumulado = baseline;
  const serie: RelatorioSeriePonto[] = periodKeys.map((key) => {
    const b = buckets.get(key)!;
    saldoAcumulado += b.saldoDelta;
    return { periodo: key, entradasCents: b.entradas, saidasCents: b.saidas, saldoCents: saldoAcumulado };
  });

  const totalTransacoes = txs.length;
  const ticketMedioCents = totalTransacoes > 0 ? Math.round(volumeCents / totalTransacoes) : 0;

  return { serie, totalTaxasCents, volumeCents, ticketMedioCents, totalTransacoes };
}
