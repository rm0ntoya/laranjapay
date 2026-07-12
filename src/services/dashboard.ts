import { and, eq, gte, lte } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { contas, transacoes, cobrancas } from '@/db/schema';

export interface ResumoDashboard {
  saldoDisponivelCents: number;
  saldoALiberarCents: number;
  dailyLimitCents: number;
  recebidoHojeCents: number;
  enviadoHojeCents: number;
  qtdRecebidoHoje: number;
  qtdEnviadoHoje: number;
  limiteDiarioRestanteCents: number;
}

const SP_OFFSET_MS = 3 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

function intervaloHojeUtc(agora: Date): { inicioUtc: Date; fimUtc: Date } {
  const shifted = new Date(agora.getTime() - SP_OFFSET_MS);
  const diaStr = shifted.toISOString().slice(0, 10);
  const inicioSP = new Date(`${diaStr}T00:00:00.000Z`);
  const inicioUtc = new Date(inicioSP.getTime() + SP_OFFSET_MS);
  const fimUtc = new Date(inicioUtc.getTime() + DIA_MS - 1);
  return { inicioUtc, fimUtc };
}

export async function obterResumoDashboard(db: DB, userId: string): Promise<ResumoDashboard> {
  const { inicioUtc, fimUtc } = intervaloHojeUtc(new Date());

  const [conta] = await db.select().from(contas).where(eq(contas.userId, userId));
  const { getSaldoPendenteCartao } = await import('@/services/card-balance-release');
  const saldoPendenteCartao = await getSaldoPendenteCartao(db, userId);

  const txsHoje = await db.select({
    direcao: transacoes.direcao,
    valorBaseCents: transacoes.valorBaseCents,
    taxaCents: transacoes.taxaCents,
  }).from(transacoes).where(and(
    eq(transacoes.userId, userId),
    eq(transacoes.estado, 'completed'),
    gte(transacoes.createdAt, inicioUtc),
    lte(transacoes.createdAt, fimUtc),
  ));

  let recebidoHojeCents = 0;
  let enviadoHojeCents = 0;
  let qtdRecebidoHoje = 0;
  let qtdEnviadoHoje = 0;
  for (const t of txsHoje) {
    if (t.direcao === 'cash_in') {
      recebidoHojeCents += t.valorBaseCents;
      qtdRecebidoHoje += 1;
    } else {
      enviadoHojeCents += t.valorBaseCents + t.taxaCents;
      qtdEnviadoHoje += 1;
    }
  }

  const dailyLimitCents = conta?.dailyLimitCents ?? 0;
  const limiteDiarioRestanteCents = Math.max(0, dailyLimitCents - enviadoHojeCents);

  return {
    saldoDisponivelCents: conta?.saldoDisponivelCents ?? 0,
    saldoALiberarCents: saldoPendenteCartao,
    dailyLimitCents,
    recebidoHojeCents,
    enviadoHojeCents,
    qtdRecebidoHoje,
    qtdEnviadoHoje,
    limiteDiarioRestanteCents,
  };
}

/** Quantas cobranças do usuário estão pendentes de pagamento agora (status `pending`
 *  e ainda não expiradas — cobranças expiradas continuam com status `pending` no banco
 *  até um evento de webhook ou checagem lazy as reavaliar, então filtramos por `expiresAt`
 *  aqui pra não contar cobranças mortas como "pendentes" pro usuário). */
export async function contarCobrancasPendentes(db: DB, userId: string): Promise<number> {
  const agora = new Date();
  const rows = await db.select({ id: cobrancas.id }).from(cobrancas).where(and(
    eq(cobrancas.userId, userId),
    eq(cobrancas.status, 'pending'),
    gte(cobrancas.expiresAt, agora),
  ));
  return rows.length;
}
