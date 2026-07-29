import { and, eq, gte, lt, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { transacoes, users } from '@/db/schema';

export interface FiltroRelatorio {
  de?: string;
  ate?: string;
}

function csvEscape(v: string): string {
  if (v.includes(',') || v.includes('"') || v.includes('\n')) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

/** Teto de linhas por exportação, pra evitar dumpar a tabela inteira de transações
 * (memória/timeout na serverless function) quando o admin exporta sem filtro de data. */
const CSV_MAX_ROWS = 50000;

/** Gera CSV de todas as transações concluídas no período (ou todas, se sem filtro), pra exportação manual do admin. */
export async function gerarCsvTransacoes(db: DB, filtro: FiltroRelatorio): Promise<string> {
  const conds = [eq(transacoes.estado, 'completed')];
  if (filtro.de) conds.push(gte(transacoes.createdAt, new Date(filtro.de)));
  if (filtro.ate) conds.push(lt(transacoes.createdAt, new Date(filtro.ate)));

  const rows = await db.select({
    createdAt: transacoes.createdAt,
    email: users.email,
    direcao: transacoes.direcao,
    provider: transacoes.provider,
    valorBaseCents: transacoes.valorBaseCents,
    taxaCents: transacoes.taxaCents,
    custoGatewayCents: transacoes.custoGatewayCents,
    liquidoCents: transacoes.liquidoCents,
    estado: transacoes.estado,
  })
    .from(transacoes)
    .leftJoin(users, eq(users.id, transacoes.userId))
    .where(and(...conds))
    .orderBy(desc(transacoes.createdAt))
    .limit(CSV_MAX_ROWS);

  if (rows.length === CSV_MAX_ROWS) {
    // Atingiu o teto — exportação truncada, provavelmente faltam linhas mais antigas que o corte.
    console.warn(`[gerarCsvTransacoes] resultado truncado em ${CSV_MAX_ROWS} linhas (filtro: ${JSON.stringify(filtro)})`);
  }

  const header = 'data,usuario_email,direcao,carteira,valor_base_cents,taxa_cents,custo_gateway_cents,liquido_cents,estado';
  const linhas = rows.map((r) => [
    r.createdAt.toISOString(), csvEscape(r.email ?? ''), r.direcao, r.provider,
    String(r.valorBaseCents), String(r.taxaCents), String(r.custoGatewayCents), String(r.liquidoCents), r.estado,
  ].join(','));

  return [header, ...linhas].join('\n');
}
