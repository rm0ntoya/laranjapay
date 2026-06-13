import { sql, eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { contas, transacoes, ledgerEntries } from '@/src/db/schema';

type AnyDb = DB | Parameters<Parameters<DB['transaction']>[0]>[0];

export async function getSaldo(db: AnyDb, userId: string): Promise<number> {
  const [c] = await db.select({ s: contas.saldoDisponivelCents })
    .from(contas).where(eq(contas.userId, userId));
  return c?.s ?? 0;
}

export interface CreditCashInArgs {
  userId: string;
  idempotencyKey: string;
  valorBaseCents: number;
  taxaCents: number;
  custoBspayCents: number;
  contraparte?: string;
  bspayRef?: string;
}

/** Credita líquido (bruto - taxa) no saldo disponível. Idempotente via unique(idempotencyKey). */
export async function creditCashIn(db: DB, args: CreditCashInArgs): Promise<{ created: boolean }> {
  const liquido = args.valorBaseCents - args.taxaCents;
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(transacoes).values({
      userId: args.userId, direcao: 'cash_in', estado: 'completed',
      valorBaseCents: args.valorBaseCents, taxaCents: args.taxaCents,
      custoBspayCents: args.custoBspayCents, liquidoCents: liquido,
      contraparte: args.contraparte, bspayRef: args.bspayRef,
      idempotencyKey: args.idempotencyKey,
    }).onConflictDoNothing({ target: transacoes.idempotencyKey }).returning();

    if (inserted.length === 0) return { created: false };

    const txRow = inserted[0];
    const [conta] = await tx.select().from(contas).where(eq(contas.userId, args.userId));

    await tx.insert(ledgerEntries).values([
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'bruto', valorCents: args.valorBaseCents },
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'taxa', valorCents: -args.taxaCents },
    ]);

    await tx.update(contas)
      .set({ saldoDisponivelCents: sql`${contas.saldoDisponivelCents} + ${liquido}`, updatedAt: new Date() })
      .where(eq(contas.userId, args.userId));

    return { created: true };
  });
}
