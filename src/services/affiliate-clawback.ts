import { eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { AnyDb } from '@/services/ledger';
import { affiliates, affiliateCommissions, transacoes } from '@/db/schema';
import { registrarAuditLog } from '@/services/admin/access';

export interface MarcarTransacaoEstornadaArgs {
  transacaoId: string;
  adminUserId: string;
  reason: string;
}

/**
 * Clawback de estorno (Task 2.5): marca a transação como estornada e cancela/debita a
 * comissão de afiliado correspondente, se houver.
 *
 * Idempotente: se a transação já estiver `estornada=true`, retorna sem re-executar o
 * cascade (evita debitar `affiliates.debt_cents` duas vezes para a mesma transação).
 *
 * Transacional: tudo roda dentro de `db.transaction` para garantir atomicidade entre o
 * flag de estorno, a mudança de status da comissão, o débito em `affiliates.debt_cents`
 * e o audit log.
 */
export async function marcarTransacaoEstornada(db: DB, args: MarcarTransacaoEstornadaArgs): Promise<void> {
  await db.transaction(async (tx) => {
    const [transacao] = await tx.select().from(transacoes).where(eq(transacoes.id, args.transacaoId));
    if (!transacao) return;

    if (transacao.estornada) return; // idempotente: já processado, não repete o cascade

    await tx.update(transacoes)
      .set({ estornada: true, estornadaEm: new Date() })
      .where(eq(transacoes.id, args.transacaoId));

    const [commission] = await tx.select().from(affiliateCommissions)
      .where(eq(affiliateCommissions.transactionId, args.transacaoId));

    if (!commission) return; // nenhum afiliado envolvido nessa transação

    const oldStatus = commission.status;

    if (oldStatus === 'cancelada' || oldStatus === 'bloqueada') {
      // já em estado terminal: não reabre nem re-cancela a comissão.
      return;
    }

    await tx.update(affiliateCommissions)
      .set({ status: 'cancelada', cancelReason: args.reason, updatedAt: new Date() })
      .where(eq(affiliateCommissions.id, commission.id));

    if (oldStatus === 'paga') {
      await tx.update(affiliates)
        .set({
          debtCents: sql`${affiliates.debtCents} + ${commission.commissionCents}`,
          updatedAt: new Date(),
        })
        .where(eq(affiliates.id, commission.affiliateId));
    }

    // Audita a mudança de status da comissão. Não há audit separado para a transação
    // "nua" (sem comissão associada) porque, nesse caso, nada relacionado a afiliado
    // mudou — a ação de estornar a transação em si já é responsabilidade/auditoria de
    // quem chama esta função no nível de transação (ex.: fluxo de disputa/chargeback),
    // não deste serviço de clawback de comissão.
    await registrarAuditLog(tx as unknown as DB, {
      adminUserId: args.adminUserId,
      action: 'affiliate.commission.estorno',
      entityType: 'affiliate_commission',
      entityId: commission.id,
      oldValue: { status: oldStatus },
      newValue: { status: 'cancelada' },
      reason: args.reason,
    });
  });
}

/**
 * Disponível líquida de um afiliado: soma das comissões `disponivel` menos o débito
 * acumulado (`affiliates.debt_cents`), nunca negativa. Usada em saque (Fase 3) e na área
 * do afiliado para mostrar o quanto ele pode efetivamente sacar.
 */
export async function disponivelLiquidaCents(db: AnyDb, affiliateId: string): Promise<number> {
  const [{ total }] = await db.select({
    total: sql<number>`coalesce(sum(${affiliateCommissions.commissionCents}), 0)`,
  })
    .from(affiliateCommissions)
    .where(sql`${affiliateCommissions.affiliateId} = ${affiliateId} and ${affiliateCommissions.status} = 'disponivel'`);

  const [affiliate] = await db.select({ debtCents: affiliates.debtCents })
    .from(affiliates).where(eq(affiliates.id, affiliateId));

  const disponivel = Number(total ?? 0);
  const debt = affiliate?.debtCents ?? 0;

  return Math.max(0, disponivel - debt);
}
