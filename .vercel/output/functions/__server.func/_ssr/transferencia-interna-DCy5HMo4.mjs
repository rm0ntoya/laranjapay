import { c as contas } from "./contas-DDIxwOxx.mjs";
import { t as transacoes, l as ledgerEntries } from "./transacoes-4n2rYAxz.mjs";
import { DomainError, DailyLimitExceededError, InsufficientFundsError } from "./errors-DCp6SoFk.mjs";
import { e as eq, s as sql, a as and, g as gte } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
async function transferirInterno(db, input) {
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new DomainError("valor deve ser positivo", "INVALID_AMOUNT");
  }
  if (input.fromUserId === input.toUserId) {
    throw new DomainError("não é possível transferir para si mesmo", "SELF_TRANSFER");
  }
  const outKey = input.idempotencyKey;
  const inKey = `${input.idempotencyKey}:credit`;
  return db.transaction(async (tx) => {
    const [existingOut] = await tx.select({ id: transacoes.id }).from(transacoes).where(eq(transacoes.idempotencyKey, outKey));
    if (existingOut) {
      const [existingIn] = await tx.select({ id: transacoes.id }).from(transacoes).where(eq(transacoes.idempotencyKey, inKey));
      return { outTxId: existingOut.id, inTxId: existingIn?.id ?? "", duplicate: true };
    }
    const [outTx] = await tx.insert(transacoes).values({
      userId: input.fromUserId,
      direcao: "cash_out",
      estado: "completed",
      valorBaseCents: input.amountCents,
      taxaCents: 0,
      custoBspayCents: 0,
      liquidoCents: -input.amountCents,
      contraparte: `@${input.toUsername}`,
      idempotencyKey: outKey
    }).returning();
    const [fromConta] = await tx.select().from(contas).where(eq(contas.userId, input.fromUserId));
    const dayRows = await tx.execute(sql`
      SELECT COALESCE(SUM(valor_base_cents + taxa_cents), 0)::bigint AS sum
      FROM transacoes
      WHERE user_id = ${input.fromUserId} AND direcao = 'cash_out'
        AND estado IN ('processing','completed')
        AND id <> ${outTx.id}
        AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date
    `);
    const dayTotal = Number(dayRows[0]?.sum ?? 0);
    if (dayTotal + input.amountCents > fromConta.dailyLimitCents) throw new DailyLimitExceededError();
    const updated = await tx.update(contas).set({
      saldoDisponivelCents: sql`${contas.saldoDisponivelCents} - ${input.amountCents}`,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(and(eq(contas.userId, input.fromUserId), gte(contas.saldoDisponivelCents, input.amountCents))).returning({ id: contas.id });
    if (updated.length === 0) throw new InsufficientFundsError();
    await tx.insert(ledgerEntries).values({
      contaId: fromConta.id,
      transacaoId: outTx.id,
      categoria: "bruto",
      valorCents: -input.amountCents
    });
    const [inTx] = await tx.insert(transacoes).values({
      userId: input.toUserId,
      direcao: "cash_in",
      estado: "completed",
      valorBaseCents: input.amountCents,
      taxaCents: 0,
      custoBspayCents: 0,
      liquidoCents: input.amountCents,
      contraparte: `@${input.fromUsername}`,
      idempotencyKey: inKey
    }).returning();
    const [toConta] = await tx.select().from(contas).where(eq(contas.userId, input.toUserId));
    await tx.update(contas).set({
      saldoDisponivelCents: sql`${contas.saldoDisponivelCents} + ${input.amountCents}`,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(eq(contas.userId, input.toUserId));
    await tx.insert(ledgerEntries).values({
      contaId: toConta.id,
      transacaoId: inTx.id,
      categoria: "bruto",
      valorCents: input.amountCents
    });
    return { outTxId: outTx.id, inTxId: inTx.id, duplicate: false };
  });
}
export {
  transferirInterno
};
