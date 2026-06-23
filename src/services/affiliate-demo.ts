import { desc, eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { affiliateDemoTransactions, affiliates, type AffiliateDemoTransaction } from '@/db/schema';
import { NotFoundError } from '@/lib/errors';
import { registrarAuditLog } from '@/services/admin/access';

const ENTRADA_DESCRICOES = [
  'Comissão de venda',
  'Bônus de indicação',
  'Comissão recorrente',
  'Cashback de campanha',
];
const SAIDA_DESCRICOES = ['Saque via PIX', 'Transferência'];

function randomEntre(minCents: number, maxCents: number): number {
  return Math.round(minCents + Math.random() * (maxCents - minCents));
}

function randomDescricao(pool: string[]): string {
  return pool[Math.floor(Math.random() * pool.length)];
}

export async function setSaldoDemo(db: DB, args: { affiliateId: string; amountCents: number; adminUserId: string }): Promise<void> {
  const rows = await db.update(affiliates)
    .set({ demoBalanceCents: args.amountCents, updatedAt: new Date() })
    .where(eq(affiliates.id, args.affiliateId))
    .returning();
  if (rows.length === 0) throw new NotFoundError('afiliado não encontrado');

  await registrarAuditLog(db, {
    adminUserId: args.adminUserId,
    action: 'affiliate.demo.set_saldo',
    entityType: 'affiliate',
    entityId: args.affiliateId,
    newValue: { amountCents: args.amountCents },
  });
}

export async function setAcessoDemo(db: DB, args: { affiliateId: string; enabled: boolean; adminUserId: string }): Promise<void> {
  const rows = await db.update(affiliates)
    .set({ canWithdrawDemoBalance: args.enabled, updatedAt: new Date() })
    .where(eq(affiliates.id, args.affiliateId))
    .returning();
  if (rows.length === 0) throw new NotFoundError('afiliado não encontrado');

  await registrarAuditLog(db, {
    adminUserId: args.adminUserId,
    action: 'affiliate.demo.set_acesso',
    entityType: 'affiliate',
    entityId: args.affiliateId,
    newValue: { enabled: args.enabled },
  });
}

export interface GerarLancamentoDemoArgs {
  affiliateId: string;
  adminUserId: string;
  amountCents?: number;
  description?: string;
}

export async function gerarEntradaDemo(db: DB, args: GerarLancamentoDemoArgs): Promise<AffiliateDemoTransaction> {
  const amountCents = args.amountCents ?? randomEntre(5_000, 80_000);
  const description = args.description?.trim() || randomDescricao(ENTRADA_DESCRICOES);

  return await db.transaction(async (tx) => {
    const [affiliate] = await tx.select().from(affiliates).where(eq(affiliates.id, args.affiliateId));
    if (!affiliate) throw new NotFoundError('afiliado não encontrado');

    const [entry] = await tx.insert(affiliateDemoTransactions).values({
      affiliateId: args.affiliateId, type: 'entrada', amountCents, description,
    }).returning();

    await tx.update(affiliates)
      .set({ demoBalanceCents: sql`${affiliates.demoBalanceCents} + ${amountCents}`, updatedAt: new Date() })
      .where(eq(affiliates.id, args.affiliateId));

    await registrarAuditLog(tx, {
      adminUserId: args.adminUserId,
      action: 'affiliate.demo.gerar_entrada',
      entityType: 'affiliate',
      entityId: args.affiliateId,
      newValue: { amountCents, description },
    });

    return entry;
  });
}

export async function gerarSaidaDemo(db: DB, args: GerarLancamentoDemoArgs): Promise<AffiliateDemoTransaction> {
  return await db.transaction(async (tx) => {
    const [affiliate] = await tx.select().from(affiliates).where(eq(affiliates.id, args.affiliateId));
    if (!affiliate) throw new NotFoundError('afiliado não encontrado');

    const amountCents = Math.min(
      args.amountCents ?? randomEntre(3_000, 40_000),
      affiliate.demoBalanceCents,
    );
    const description = args.description?.trim() || randomDescricao(SAIDA_DESCRICOES);

    const [entry] = await tx.insert(affiliateDemoTransactions).values({
      affiliateId: args.affiliateId, type: 'saida', amountCents, description,
    }).returning();

    await tx.update(affiliates)
      .set({ demoBalanceCents: sql`greatest(${affiliates.demoBalanceCents} - ${amountCents}, 0)`, updatedAt: new Date() })
      .where(eq(affiliates.id, args.affiliateId));

    await registrarAuditLog(tx, {
      adminUserId: args.adminUserId,
      action: 'affiliate.demo.gerar_saida',
      entityType: 'affiliate',
      entityId: args.affiliateId,
      newValue: { amountCents, description },
    });

    return entry;
  });
}

export async function listarTransacoesDemo(db: DB, affiliateId: string): Promise<AffiliateDemoTransaction[]> {
  return await db.select().from(affiliateDemoTransactions)
    .where(eq(affiliateDemoTransactions.affiliateId, affiliateId))
    .orderBy(desc(affiliateDemoTransactions.createdAt));
}
