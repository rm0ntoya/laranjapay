import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { affiliateCommissions, affiliateWithdrawals, affiliates, users, type AffiliateWithdrawal } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';
import { registrarAuditLog } from '@/services/admin/access';
import { disponivelLiquidaCents } from '@/services/affiliate-clawback';

/** Soma de comissões `disponivel` já reservadas por um saque solicitado/aprovado em andamento. */
async function reservadoCents(db: DB, affiliateId: string): Promise<number> {
  const [{ reservado }] = await db.select({
    reservado: sql<number>`coalesce(sum(${affiliateCommissions.commissionCents}), 0)`,
  })
    .from(affiliateCommissions)
    .where(and(
      eq(affiliateCommissions.affiliateId, affiliateId),
      eq(affiliateCommissions.status, 'disponivel'),
      sql`${affiliateCommissions.withdrawalId} is not null`,
    ));
  return Number(reservado ?? 0);
}

/** Disponível líquido ajustado por reservas — mesmo cálculo usado em `solicitarSaque`, exposto para a UI mostrar "quanto posso sacar agora". */
export async function saldoDisponivelAjustado(db: DB, affiliateId: string): Promise<number> {
  const bruto = await disponivelLiquidaCents(db, affiliateId);
  const reservado = await reservadoCents(db, affiliateId);
  return Math.max(0, bruto - reservado);
}

export async function listarSaquesPorAfiliado(db: DB, affiliateId: string): Promise<AffiliateWithdrawal[]> {
  return await db.select().from(affiliateWithdrawals)
    .where(eq(affiliateWithdrawals.affiliateId, affiliateId))
    .orderBy(desc(affiliateWithdrawals.createdAt));
}

export interface SaqueAdminRow extends AffiliateWithdrawal {
  affiliateCode: string;
  userEmail: string;
}

export async function listarSaquesAdmin(db: DB, args: { status?: 'solicitado' | 'aprovado' | 'pago' | 'recusado' } = {}): Promise<SaqueAdminRow[]> {
  const rows = await db.select({
    withdrawal: affiliateWithdrawals,
    affiliateCode: affiliates.code,
    userEmail: users.email,
  })
    .from(affiliateWithdrawals)
    .innerJoin(affiliates, eq(affiliateWithdrawals.affiliateId, affiliates.id))
    .innerJoin(users, eq(affiliates.userId, users.id))
    .where(args.status ? eq(affiliateWithdrawals.status, args.status) : undefined)
    .orderBy(desc(affiliateWithdrawals.createdAt));

  return rows.map((r) => ({ ...r.withdrawal, affiliateCode: r.affiliateCode, userEmail: r.userEmail }));
}

export interface SolicitarSaqueArgs {
  affiliateId: string;
  amountCents: number;
  pixKey: string;
  withdrawalMinCents: number;
}

/**
 * Solicita um saque de comissões para o afiliado.
 *
 * Nota sobre `disponivelLiquidaCents` (Task 2.5): essa função soma TODAS as comissões
 * `disponivel` do afiliado, sem excluir as que já estão reservadas por um saque
 * `solicitado`/`aprovado` em andamento (campo `withdrawalId` não é filtrado lá). Isso é
 * um gap real — se usada isoladamente para decidir "quanto o afiliado pode sacar agora",
 * ela infla o valor disponível quando já existe uma reserva pendente. Não alteramos o
 * helper compartilhado (para não mudar a semântica já validada na Fase 2.5); em vez
 * disso, esta função faz sua própria contagem de "disponível líquida ajustada por
 * reservas" subtraindo o total já reservado (soma de `commissionCents` onde
 * `withdrawalId IS NOT NULL` e `status = 'disponivel'`) do valor retornado por
 * `disponivelLiquidaCents`, e usa exclusivamente linhas com `withdrawalId IS NULL` ao
 * selecionar comissões para reservar.
 *
 * Nota sobre concorrência (correção pós-review): Postgres usa READ COMMITTED por padrão,
 * e sem lock de linha duas chamadas concorrentes para o MESMO afiliado podiam ler o mesmo
 * snapshot de "disponível"/"não reservado" antes de qualquer uma commitar, e então ambas
 * reservar linhas de comissão sobrepostas — o segundo `UPDATE ... SET withdrawalId`
 * simplesmente sobrescreve o vínculo da primeira nas linhas compartilhadas
 * (last-writer-wins), permitindo double-reserva da mesma comissão entre dois saques
 * diferentes (double-spend). A correção é travar a linha do afiliado com
 * `SELECT ... FOR UPDATE` logo na leitura inicial: isso serializa TODAS as solicitações
 * de saque do mesmo afiliado — uma segunda transação concorrente bloqueia no próprio
 * `SELECT ... FOR UPDATE` até a primeira commitar/abortar, e quando finalmente prossegue
 * já vê as reservas da primeira refletidas, tornando o cálculo de "disponível líquida
 * ajustada" e a seleção de candidatas naturalmente livres de corrida (não há mais
 * transação concorrente no meio do caminho reservando comissões do mesmo afiliado).
 */
export async function solicitarSaque(db: DB, args: SolicitarSaqueArgs): Promise<AffiliateWithdrawal> {
  return await db.transaction(async (tx) => {
    const [affiliate] = await tx.select().from(affiliates)
      .where(eq(affiliates.id, args.affiliateId))
      .for('update');
    if (!affiliate) throw new NotFoundError('afiliado não encontrado');
    if (affiliate.status !== 'active') {
      throw new DomainError('afiliado não está ativo', 'AFFILIATE_NOT_ACTIVE');
    }

    if (args.amountCents < args.withdrawalMinCents) {
      throw new DomainError('valor abaixo do mínimo de saque', 'WITHDRAWAL_BELOW_MIN');
    }

    const bruto = await disponivelLiquidaCents(tx, args.affiliateId);

    const [{ reservado }] = await tx.select({
      reservado: sql<number>`coalesce(sum(${affiliateCommissions.commissionCents}), 0)`,
    })
      .from(affiliateCommissions)
      .where(and(
        eq(affiliateCommissions.affiliateId, args.affiliateId),
        eq(affiliateCommissions.status, 'disponivel'),
        sql`${affiliateCommissions.withdrawalId} is not null`,
      ));

    const disponivelLiquidaAjustada = Math.max(0, bruto - Number(reservado ?? 0));

    if (args.amountCents > disponivelLiquidaAjustada) {
      throw new DomainError('valor solicitado maior que o disponível', 'WITHDRAWAL_EXCEEDS_AVAILABLE');
    }

    const [withdrawal] = await tx.insert(affiliateWithdrawals).values({
      affiliateId: args.affiliateId,
      amountCents: args.amountCents,
      pixKey: args.pixKey,
      status: 'solicitado',
    }).returning();

    const candidatos = await tx.select().from(affiliateCommissions)
      .where(and(
        eq(affiliateCommissions.affiliateId, args.affiliateId),
        eq(affiliateCommissions.status, 'disponivel'),
        isNull(affiliateCommissions.withdrawalId),
      ))
      .orderBy(asc(affiliateCommissions.createdAt));

    let acumulado = 0;
    const idsParaReservar: string[] = [];
    for (const candidato of candidatos) {
      if (acumulado >= args.amountCents) break;
      idsParaReservar.push(candidato.id);
      acumulado += candidato.commissionCents;
    }

    for (const id of idsParaReservar) {
      await tx.update(affiliateCommissions)
        .set({ withdrawalId: withdrawal.id, updatedAt: new Date() })
        .where(eq(affiliateCommissions.id, id));
    }

    return withdrawal;
  });
}

export interface AprovarSaqueArgs {
  withdrawalId: string;
  adminUserId: string;
}

export async function aprovarSaque(db: DB, args: AprovarSaqueArgs): Promise<void> {
  const rows = await db.update(affiliateWithdrawals)
    .set({ status: 'aprovado', approvedAt: new Date() })
    .where(and(eq(affiliateWithdrawals.id, args.withdrawalId), eq(affiliateWithdrawals.status, 'solicitado')))
    .returning();

  if (rows.length === 0) {
    throw new NotFoundError('saque não encontrado ou não está em estado solicitado');
  }

  await registrarAuditLog(db, {
    adminUserId: args.adminUserId,
    action: 'affiliate.withdrawal.aprovar',
    entityType: 'affiliate_withdrawal',
    entityId: args.withdrawalId,
  });
}

export interface PagarSaqueArgs {
  withdrawalId: string;
  adminUserId: string;
}

export async function pagarSaque(db: DB, args: PagarSaqueArgs): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx.update(affiliateWithdrawals)
      .set({ status: 'pago', paidAt: new Date() })
      .where(and(eq(affiliateWithdrawals.id, args.withdrawalId), eq(affiliateWithdrawals.status, 'aprovado')))
      .returning();

    if (rows.length === 0) {
      throw new NotFoundError('saque não encontrado ou não está em estado aprovado');
    }

    await tx.update(affiliateCommissions)
      .set({ status: 'paga', paidAt: new Date(), updatedAt: new Date() })
      .where(eq(affiliateCommissions.withdrawalId, args.withdrawalId));

    await registrarAuditLog(tx, {
      adminUserId: args.adminUserId,
      action: 'affiliate.withdrawal.pagar',
      entityType: 'affiliate_withdrawal',
      entityId: args.withdrawalId,
    });
  });
}

export interface RecusarSaqueArgs {
  withdrawalId: string;
  adminUserId: string;
  reason: string;
}

export async function recusarSaque(db: DB, args: RecusarSaqueArgs): Promise<void> {
  await db.transaction(async (tx) => {
    const rows = await tx.update(affiliateWithdrawals)
      .set({ status: 'recusado', rejectedReason: args.reason })
      .where(and(eq(affiliateWithdrawals.id, args.withdrawalId), eq(affiliateWithdrawals.status, 'solicitado')))
      .returning();

    if (rows.length === 0) {
      throw new NotFoundError('saque não encontrado ou não está em estado solicitado');
    }

    await tx.update(affiliateCommissions)
      .set({ status: 'disponivel', withdrawalId: null, updatedAt: new Date() })
      .where(eq(affiliateCommissions.withdrawalId, args.withdrawalId));

    await registrarAuditLog(tx, {
      adminUserId: args.adminUserId,
      action: 'affiliate.withdrawal.recusar',
      entityType: 'affiliate_withdrawal',
      entityId: args.withdrawalId,
      reason: args.reason,
    });
  });
}
