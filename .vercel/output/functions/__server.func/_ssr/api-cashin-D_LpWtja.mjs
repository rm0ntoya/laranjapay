import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { c as cobrancas } from "./payment-links-DNqLy5sm.mjs";
import { c as cashInFace } from "./fee-engine-nDIOvC5J.mjs";
import { DomainError } from "./errors-DCp6SoFk.mjs";
import { a as and, e as eq } from "../_libs/drizzle-orm.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
import "./products-Cicf4h9Z.mjs";
import "./link-assets-DPpS-pFc.mjs";
import "./transacoes-4n2rYAxz.mjs";
import "./contas-DDIxwOxx.mjs";
const COBRANCA_TTL_MS = 30 * 60 * 1e3;
async function handleApiCashin(db, bspay, input) {
  if (!Number.isInteger(input.amountCents) || input.amountCents < 100) {
    throw new DomainError("valor mínimo é R$ 1,00", "INVALID_AMOUNT");
  }
  if (input.externalId) {
    const [existing] = await db.select().from(cobrancas).where(
      and(eq(cobrancas.apiAppId, input.apiAppId), eq(cobrancas.externalId, input.externalId))
    );
    if (existing) return toResult(existing);
  }
  const { resolveFeeConfig } = await import("./fee-B6O1z0Y9.mjs");
  const feeCfg = await resolveFeeConfig(db, input.userId);
  const { feeCents, netCreditCents } = cashInFace(input.amountCents, feeCfg.cashIn);
  const [user] = await db.select({ fullName: users.fullName, cpf: users.cpf }).from(users).where(eq(users.id, input.userId));
  if (!user) throw new DomainError("usuário não encontrado", "NOT_FOUND");
  const expiresAt = new Date(Date.now() + COBRANCA_TTL_MS);
  const [cob] = await db.insert(cobrancas).values({
    userId: input.userId,
    apiAppId: input.apiAppId,
    externalId: input.externalId ?? null,
    valorBaseCents: input.amountCents,
    taxaCents: feeCents,
    liquidoCents: netCreditCents,
    descricao: input.descricao,
    status: "pending",
    expiresAt
  }).returning();
  const qr = await bspay.createQrCode({
    amountCents: input.amountCents,
    externalId: cob.id,
    description: input.descricao,
    payer: { name: user.fullName ?? "Cliente LaranjaPay", document: user.cpf }
  });
  const [updated] = await db.update(cobrancas).set({ bspayRef: qr.bspayRef, qrCode: qr.copyPaste }).where(eq(cobrancas.id, cob.id)).returning();
  return toResult(updated);
}
function toResult(cob) {
  return {
    transactionId: cob.id,
    externalId: cob.externalId,
    currency: "BRL",
    amount: cob.valorBaseCents / 100,
    fee: cob.taxaCents / 100,
    paymentMethod: "pix",
    paymentInfo: {
      qrcode: cob.qrCode ?? "",
      expiration: 1800,
      expiresAt: cob.expiresAt.toISOString()
    },
    status: cob.status === "paid" ? "paid" : cob.status === "expired" ? "expired" : "pending",
    createdAt: cob.createdAt.toISOString()
  };
}
export {
  handleApiCashin
};
