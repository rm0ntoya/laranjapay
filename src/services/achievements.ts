import { and, eq, inArray, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { transacoes, users, paymentLinks, linkPayments } from '@/db/schema';
import type { AchievementStats } from '@/lib/achievements/registry';

export async function buildStats(db: DB, userId: string): Promise<AchievementStats> {
  // recebimentos (cash_in concluído)
  const [recv] = await db
    .select({
      total: sql<string>`COALESCE(SUM(${transacoes.valorBaseCents}), 0)`,
      n: sql<string>`COUNT(*)`,
    })
    .from(transacoes)
    .where(and(eq(transacoes.userId, userId), eq(transacoes.direcao, 'cash_in'), inArray(transacoes.estado, ['completed', 'confirmed'])));

  const totalRecebidoCents = Number(recv?.total ?? 0);
  const numRecebimentos = Number(recv?.n ?? 0);

  // saque concluído
  const [saq] = await db
    .select({ n: sql<string>`COUNT(*)` })
    .from(transacoes)
    .where(and(eq(transacoes.userId, userId), eq(transacoes.direcao, 'cash_out'), inArray(transacoes.estado, ['completed', 'confirmed'])));
  const temPrimeiroSaque = Number(saq?.n ?? 0) > 0;

  // venda por link (link_payments paid de um link do usuário)
  const [vl] = await db
    .select({ n: sql<string>`COUNT(*)` })
    .from(linkPayments)
    .innerJoin(paymentLinks, eq(linkPayments.paymentLinkId, paymentLinks.id))
    .where(and(eq(paymentLinks.userId, userId), eq(linkPayments.status, 'paid')));
  const temVendaLink = Number(vl?.n ?? 0) > 0;

  // verificação
  const [u] = await db.select({ ev: users.emailVerified, kyc: users.kycStatus }).from(users).where(eq(users.id, userId));
  const contaVerificada = !!u?.ev && u?.kyc === 'approved';

  return {
    totalRecebidoCents,
    numRecebimentos,
    temPrimeiraCobranca: numRecebimentos >= 1,
    temVendaLink,
    temPrimeiroSaque,
    contaVerificada,
  };
}
