import { t as transacoes } from "./transacoes-4n2rYAxz.mjs";
import { assertKycApproved } from "./gating-DdnEaW43.mjs";
import { verifySecurityKey } from "./security-key-CT4jgula.mjs";
import { b as cashOut } from "./fee-engine-nDIOvC5J.mjs";
import { d as debitCashOut, r as reverseCashOut, a as completeCashOut, s as setCashOutBspayRef } from "./ledger-CIKOnz2e.mjs";
import { DomainError, SecurityKeyError } from "./errors-DCp6SoFk.mjs";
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
import "./security-_znQzrXR.mjs";
import "./auth-DLe0Va9v.mjs";
import "../_libs/hash-wasm.mjs";
import "node:crypto";
import "./username-BO6kUgDQ.mjs";
import "../_libs/zod.mjs";
const PIX_KEY_TYPES = /* @__PURE__ */ new Set(["cpf", "cnpj", "email", "phone", "random"]);
async function criarEnvio(db, bspay, input) {
  await assertKycApproved(db, input.userId);
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw new DomainError("valor do envio deve ser positivo", "INVALID_AMOUNT");
  }
  if (!input.pixKey.trim() || !input.recipientName.trim() || !PIX_KEY_TYPES.has(input.pixKeyType)) {
    throw new DomainError("destinatário inválido", "INVALID_RECIPIENT");
  }
  const ok = await verifySecurityKey(db, input.userId, input.securityKey);
  if (!ok) throw new SecurityKeyError();
  const { resolveFeeConfig } = await import("./fee-B6O1z0Y9.mjs");
  const feeCfg = await resolveFeeConfig(db, input.userId);
  const { feeCents, totalDebitCents } = cashOut(input.amountCents, feeCfg.cashOut);
  const { transacaoId, duplicate } = await debitCashOut(db, {
    userId: input.userId,
    idempotencyKey: input.idempotencyKey,
    amountCents: input.amountCents,
    taxaCents: feeCents,
    custoBspayCents: 0,
    contraparte: input.recipientName
  });
  if (duplicate) {
    const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    return {
      transacaoId,
      amountCents: input.amountCents,
      feeCents,
      totalDebitCents,
      status: tx.estado,
      bspayRef: tx.bspayRef ?? void 0
    };
  }
  let payment;
  try {
    payment = await bspay.makePayment({
      amountCents: input.amountCents,
      externalId: transacaoId,
      creditParty: { pixKey: input.pixKey, pixKeyType: input.pixKeyType, name: input.recipientName }
    });
  } catch (err) {
    const c = err?.cause;
    console.error("[envio] makePayment falhou", { transacaoId, erro: String(err), causa: String(c ?? "") });
    await reverseCashOut(db, transacaoId);
    throw new DomainError("falha ao comunicar com o provedor de pagamento — valor devolvido ao saldo", "PAYMENT_PROVIDER_ERROR");
  }
  if (payment.status === "accepted") {
    await completeCashOut(db, transacaoId, payment.bspayRef);
    return { transacaoId, amountCents: input.amountCents, feeCents, totalDebitCents, status: "completed", bspayRef: payment.bspayRef };
  } else if (payment.status === "pending") {
    if (payment.bspayRef) await setCashOutBspayRef(db, transacaoId, payment.bspayRef);
    return { transacaoId, amountCents: input.amountCents, feeCents, totalDebitCents, status: "processing", bspayRef: payment.bspayRef };
  } else if (payment.status === "rejected") {
    await reverseCashOut(db, transacaoId);
    throw new DomainError("pagamento recusado pela bspay — valor devolvido ao saldo", "PAYMENT_REJECTED");
  }
  throw new DomainError("status de pagamento desconhecido retornado pelo provedor", "PAYMENT_UNKNOWN_STATUS");
}
export {
  criarEnvio
};
