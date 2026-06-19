import { t as transacoes } from "./transacoes-4n2rYAxz.mjs";
import { b as cashOut } from "./fee-engine-nDIOvC5J.mjs";
import { d as debitCashOut, r as reverseCashOut, a as completeCashOut, s as setCashOutBspayRef } from "./ledger-CIKOnz2e.mjs";
import { assertKycApproved } from "./gating-DdnEaW43.mjs";
import { DomainError } from "./errors-DCp6SoFk.mjs";
import { e as eq } from "../_libs/drizzle-orm.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
import "./contas-DDIxwOxx.mjs";
const PIX_KEY_TYPES = /* @__PURE__ */ new Set(["cpf", "cnpj", "email", "phone", "random"]);
async function handleApiCashout(db, bspay, input) {
  await assertKycApproved(db, input.userId);
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new DomainError("valor do cashout deve ser positivo", "INVALID_AMOUNT");
  }
  if (!input.pixKey.trim()) throw new DomainError("chave PIX inválida", "INVALID_PIX_KEY");
  if (!PIX_KEY_TYPES.has(input.keyType)) throw new DomainError("tipo de chave PIX inválido", "INVALID_PIX_KEY");
  if (!input.recipientName.trim()) throw new DomainError("nome do destinatário obrigatório", "MISSING_REQUIRED_FIELD");
  const { resolveFeeConfig } = await import("./fee-B6O1z0Y9.mjs");
  const feeCfg = await resolveFeeConfig(db, input.userId);
  const { feeCents } = cashOut(input.amountCents, feeCfg.cashOut);
  const idempotencyKey = `api:${input.apiAppId}:${input.externalId}`;
  const { transacaoId, duplicate } = await debitCashOut(db, {
    userId: input.userId,
    idempotencyKey,
    amountCents: input.amountCents,
    taxaCents: feeCents,
    custoBspayCents: 0,
    contraparte: input.recipientName
  });
  if (duplicate) {
    const [tx2] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    return toResult(tx2, input.externalId, feeCents);
  }
  await db.update(transacoes).set({ apiAppId: input.apiAppId, externalId: input.externalId }).where(eq(transacoes.id, transacaoId));
  let payment;
  try {
    payment = await bspay.makePayment({
      amountCents: input.amountCents,
      externalId: transacaoId,
      creditParty: {
        pixKey: input.pixKey,
        pixKeyType: input.keyType,
        name: input.recipientName
      }
    });
  } catch {
    await reverseCashOut(db, transacaoId);
    throw new DomainError("falha ao processar o pagamento — valor devolvido ao saldo", "PAYMENT_PROVIDER_ERROR");
  }
  if (payment.status === "accepted") {
    await completeCashOut(db, transacaoId, payment.bspayRef);
  } else if (payment.status === "pending") {
    if (payment.bspayRef) await setCashOutBspayRef(db, transacaoId, payment.bspayRef);
  } else {
    await reverseCashOut(db, transacaoId);
    throw new DomainError("pagamento recusado", "PAYMENT_REJECTED");
  }
  const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
  return toResult(tx, input.externalId, feeCents);
}
function toResult(tx, externalId, feeCents) {
  return {
    transactionId: tx.id,
    externalId,
    currency: "BRL",
    amount: tx.valorBaseCents / 100,
    fee: feeCents / 100,
    status: tx.estado === "completed" ? "confirmed" : "pending",
    createdAt: tx.createdAt.toISOString()
  };
}
export {
  handleApiCashout
};
