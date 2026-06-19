import { c as contas } from "./contas-DDIxwOxx.mjs";
import { t as transacoes, l as ledgerEntries } from "./transacoes-4n2rYAxz.mjs";
import { DailyLimitExceededError, InsufficientFundsError, DomainError } from "./errors-DCp6SoFk.mjs";
import { e as eq, s as sql, a as and, g as gte } from "../_libs/drizzle-orm.mjs";
async function creditCashIn(db, args) {
  if (args.valorBaseCents < 0 || args.taxaCents < 0 || args.custoBspayCents < 0) {
    throw new DomainError("valores de cash-in não podem ser negativos", "INVALID_AMOUNT");
  }
  const liquido = args.valorBaseCents - args.taxaCents;
  if (liquido < 0) throw new DomainError("taxa não pode exceder o valor base", "INVALID_AMOUNT");
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(transacoes).values({
      userId: args.userId,
      direcao: "cash_in",
      estado: "completed",
      valorBaseCents: args.valorBaseCents,
      taxaCents: args.taxaCents,
      custoBspayCents: args.custoBspayCents,
      liquidoCents: liquido,
      contraparte: args.contraparte,
      bspayRef: args.bspayRef,
      idempotencyKey: args.idempotencyKey
    }).onConflictDoNothing({ target: transacoes.idempotencyKey }).returning();
    if (inserted.length === 0) return { created: false };
    const txRow = inserted[0];
    const [conta] = await tx.select().from(contas).where(eq(contas.userId, args.userId));
    await tx.insert(ledgerEntries).values([
      { contaId: conta.id, transacaoId: txRow.id, categoria: "bruto", valorCents: args.valorBaseCents },
      { contaId: conta.id, transacaoId: txRow.id, categoria: "taxa", valorCents: -args.taxaCents }
    ]);
    await tx.update(contas).set({ saldoDisponivelCents: sql`${contas.saldoDisponivelCents} + ${liquido}`, updatedAt: /* @__PURE__ */ new Date() }).where(eq(contas.userId, args.userId));
    return { created: true };
  });
}
async function debitCashOut(db, args) {
  const total = args.amountCents + args.taxaCents;
  return db.transaction(async (tx) => {
    const inserted = await tx.insert(transacoes).values({
      userId: args.userId,
      direcao: "cash_out",
      estado: "processing",
      valorBaseCents: args.amountCents,
      taxaCents: args.taxaCents,
      custoBspayCents: args.custoBspayCents,
      liquidoCents: -total,
      contraparte: args.contraparte,
      idempotencyKey: args.idempotencyKey
    }).onConflictDoNothing({ target: transacoes.idempotencyKey }).returning();
    if (inserted.length === 0) {
      const [existing] = await tx.select({ id: transacoes.id }).from(transacoes).where(eq(transacoes.idempotencyKey, args.idempotencyKey));
      return { transacaoId: existing.id, duplicate: true };
    }
    const txRow = inserted[0];
    const [conta] = await tx.select().from(contas).where(eq(contas.userId, args.userId));
    const sumRows = await tx.execute(sql`
      SELECT COALESCE(SUM(valor_base_cents + taxa_cents), 0)::bigint AS sum
      FROM transacoes
      WHERE user_id = ${args.userId} AND direcao = 'cash_out'
        AND estado IN ('processing','completed')
        AND id <> ${txRow.id}
        AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date
    `);
    const dayTotal = Number(sumRows[0]?.sum ?? 0);
    if (dayTotal + total > conta.dailyLimitCents) throw new DailyLimitExceededError();
    const updated = await tx.update(contas).set({ saldoDisponivelCents: sql`${contas.saldoDisponivelCents} - ${total}`, updatedAt: /* @__PURE__ */ new Date() }).where(and(eq(contas.userId, args.userId), gte(contas.saldoDisponivelCents, total))).returning({ id: contas.id });
    if (updated.length === 0) throw new InsufficientFundsError();
    await tx.insert(ledgerEntries).values([
      { contaId: conta.id, transacaoId: txRow.id, categoria: "bruto", valorCents: -args.amountCents },
      { contaId: conta.id, transacaoId: txRow.id, categoria: "taxa", valorCents: -args.taxaCents }
    ]);
    return { transacaoId: txRow.id, duplicate: false };
  });
}
async function reverseCashOut(db, transacaoId) {
  return db.transaction(async (tx) => {
    const moved = await tx.update(transacoes).set({ estado: "failed" }).where(and(eq(transacoes.id, transacaoId), eq(transacoes.estado, "processing"))).returning();
    if (moved.length === 0) return { reversed: false };
    const t = moved[0];
    const total = t.valorBaseCents + t.taxaCents;
    const [conta] = await tx.select().from(contas).where(eq(contas.userId, t.userId));
    await tx.insert(ledgerEntries).values({
      contaId: conta.id,
      transacaoId: t.id,
      categoria: "estorno",
      valorCents: total
    });
    await tx.update(contas).set({ saldoDisponivelCents: sql`${contas.saldoDisponivelCents} + ${total}`, updatedAt: /* @__PURE__ */ new Date() }).where(eq(contas.userId, t.userId));
    return { reversed: true };
  });
}
async function completeCashOut(db, transacaoId, bspayRef) {
  const moved = await db.update(transacoes).set({ estado: "completed", bspayRef }).where(and(eq(transacoes.id, transacaoId), eq(transacoes.estado, "processing"))).returning();
  return { completed: moved.length > 0 };
}
async function setCashOutBspayRef(db, transacaoId, bspayRef) {
  await db.update(transacoes).set({ bspayRef }).where(and(eq(transacoes.id, transacaoId), eq(transacoes.estado, "processing")));
}
export {
  completeCashOut as a,
  creditCashIn as c,
  debitCashOut as d,
  reverseCashOut as r,
  setCashOutBspayRef as s
};
