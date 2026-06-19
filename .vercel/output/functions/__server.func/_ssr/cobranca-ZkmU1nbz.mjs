import { a as apiApps, u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { w as webhookEventos, t as transacoes } from "./transacoes-4n2rYAxz.mjs";
import { c as cobrancas, l as linkPayments, p as paymentLinks, a as coupons } from "./payment-links-DNqLy5sm.mjs";
import { c as cashInFace } from "./fee-engine-nDIOvC5J.mjs";
import { c as creditCashIn } from "./ledger-CIKOnz2e.mjs";
import { w as webhookDeliveries } from "./webhook-deliveries-Cjgdvpl4.mjs";
import { d as decryptSigningKey, s as signWebhookPayload } from "./api-signature-CCRLFUaO.mjs";
import { randomUUID } from "node:crypto";
import { NotFoundError, DomainError } from "./errors-DCp6SoFk.mjs";
import { e as eq, a as and, l as lt, f as lte, i as isNull, s as sql } from "../_libs/drizzle-orm.mjs";
import "./contas-DDIxwOxx.mjs";
import "./products-Cicf4h9Z.mjs";
import "./link-assets-DPpS-pFc.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
const RETRY_DELAYS_MS = [0, 1e3, 5e3, 3e4, 12e4, 6e5];
async function enqueueWebhook(db, appId, event, payload, targetUrl) {
  await db.insert(webhookDeliveries).values({ appId, event, payload, targetUrl });
}
async function deliverPendingWebhooks(db) {
  const now = /* @__PURE__ */ new Date();
  const encKey = process.env.APP_ENCRYPTION_KEY ?? "";
  const pending = await db.select({ d: webhookDeliveries, signingKeyHash: apiApps.signingKeyHash }).from(webhookDeliveries).innerJoin(apiApps, eq(webhookDeliveries.appId, apiApps.id)).where(
    and(
      isNull(webhookDeliveries.deliveredAt),
      lte(webhookDeliveries.nextAttemptAt, now),
      lt(webhookDeliveries.attempts, 6)
    )
  ).limit(50);
  await Promise.all(pending.map(async ({ d, signingKeyHash }) => {
    const webhookId = randomUUID();
    const timestamp = Math.floor(Date.now() / 1e3);
    const bodyStr = JSON.stringify({
      ...d.payload,
      event: d.event,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
    const signingKeyPlain = encKey ? await decryptSigningKey(signingKeyHash, encKey) : null;
    const signature = signingKeyPlain ? signWebhookPayload(bodyStr, signingKeyPlain) : "";
    const newAttempts = d.attempts + 1;
    const nextDelay = RETRY_DELAYS_MS[newAttempts] ?? null;
    const nextAttemptAt = nextDelay !== null ? new Date(Date.now() + nextDelay) : new Date(Date.now() + 6e5);
    try {
      const resp = await fetch(d.targetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Webhook-Event": d.event,
          "X-Webhook-Id": webhookId,
          "X-Webhook-Timestamp": String(timestamp),
          "X-Webhook-Signature": signature
        },
        body: bodyStr,
        signal: AbortSignal.timeout(1e4)
      });
      if (resp.ok) {
        await db.update(webhookDeliveries).set({ deliveredAt: /* @__PURE__ */ new Date(), attempts: newAttempts }).where(eq(webhookDeliveries.id, d.id));
      } else {
        await db.update(webhookDeliveries).set({
          attempts: newAttempts,
          lastError: `HTTP ${resp.status}`,
          nextAttemptAt
        }).where(eq(webhookDeliveries.id, d.id));
      }
    } catch (err) {
      await db.update(webhookDeliveries).set({
        attempts: newAttempts,
        lastError: String(err),
        nextAttemptAt
      }).where(eq(webhookDeliveries.id, d.id));
    }
  }));
}
const webhookDelivery = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  deliverPendingWebhooks,
  enqueueWebhook
}, Symbol.toStringTag, { value: "Module" }));
const COBRANCA_TTL_MS = 30 * 60 * 1e3;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function getPayerInfo(db, userId) {
  const [user] = await db.select({ fullName: users.fullName, cpf: users.cpf }).from(users).where(eq(users.id, userId));
  if (!user) throw new NotFoundError("usuário não encontrado");
  return { name: user.fullName ?? "Cliente LaranjaPay", document: user.cpf };
}
async function criarCobranca(db, bspay, input) {
  if (!Number.isInteger(input.valorCents) || input.valorCents <= 0) {
    throw new DomainError("valor da cobrança deve ser positivo", "INVALID_AMOUNT");
  }
  const { resolveFeeConfig } = await import("./fee-B6O1z0Y9.mjs");
  const feeCfg = await resolveFeeConfig(db, input.userId);
  const { feeCents, netCreditCents } = cashInFace(input.valorCents, feeCfg.cashIn);
  const payer = await getPayerInfo(db, input.userId);
  const [cob] = await db.insert(cobrancas).values({
    userId: input.userId,
    valorBaseCents: input.valorCents,
    taxaCents: feeCents,
    liquidoCents: netCreditCents,
    descricao: input.descricao,
    status: "pending",
    expiresAt: new Date(Date.now() + COBRANCA_TTL_MS)
  }).returning();
  const qr = await bspay.createQrCode({
    amountCents: input.valorCents,
    externalId: cob.id,
    description: input.descricao,
    payer
  });
  const [updated] = await db.update(cobrancas).set({ bspayRef: qr.bspayRef, qrCode: qr.copyPaste }).where(eq(cobrancas.id, cob.id)).returning();
  return updated;
}
async function getCobranca(db, args) {
  const [row] = await db.select().from(cobrancas).where(and(eq(cobrancas.id, args.id), eq(cobrancas.userId, args.userId)));
  return row ?? null;
}
async function processCobrancaWebhook(db, ev) {
  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos).values({ providerEventId: ev.providerEventId }).onConflictDoNothing({ target: webhookEventos.providerEventId }).returning();
    if (dedupe.length === 0) return { processed: false };
    const isPaid = ev.status === "PAID" || ev.status === "confirmed";
    if (!isPaid) return { processed: true };
    if (!UUID_RE.test(ev.externalId)) throw new NotFoundError("cobrança não encontrada");
    const [cob] = await tx.select().from(cobrancas).where(eq(cobrancas.id, ev.externalId));
    if (!cob) throw new NotFoundError("cobrança não encontrada");
    if (cob.status === "paid") return { processed: true };
    await creditCashIn(tx, {
      userId: cob.userId,
      idempotencyKey: cob.id,
      valorBaseCents: cob.valorBaseCents,
      taxaCents: cob.taxaCents,
      custoBspayCents: cob.custoBspayCents,
      contraparte: ev.contraparte,
      bspayRef: ev.providerEventId
    });
    const [createdTx] = await tx.select({ id: transacoes.id }).from(transacoes).where(eq(transacoes.idempotencyKey, cob.id));
    await tx.update(cobrancas).set({ status: "paid", paidAt: /* @__PURE__ */ new Date(), transacaoId: createdTx.id }).where(eq(cobrancas.id, cob.id));
    const [lp] = await tx.select().from(linkPayments).where(eq(linkPayments.cobrancaId, cob.id));
    if (lp && lp.status === "pending") {
      await tx.update(linkPayments).set({ status: "paid" }).where(eq(linkPayments.id, lp.id));
      await tx.update(paymentLinks).set({ usedCount: sql`${paymentLinks.usedCount} + 1` }).where(eq(paymentLinks.id, lp.paymentLinkId));
      if (lp.couponId) {
        await tx.update(coupons).set({ redeemedCount: sql`${coupons.redeemedCount} + 1` }).where(eq(coupons.id, lp.couponId));
      }
    }
    if (cob.apiAppId) {
      const [app] = await tx.select({ webhookUrl: apiApps.webhookUrl }).from(apiApps).where(eq(apiApps.id, cob.apiAppId));
      if (app?.webhookUrl) {
        await enqueueWebhook(tx, cob.apiAppId, "cashin.confirmed", {
          transaction_id: createdTx?.id,
          external_id: cob.externalId,
          amount: cob.valorBaseCents / 100,
          fee: cob.taxaCents / 100,
          net: cob.liquidoCents / 100,
          currency: "BRL",
          contraparte: ev.contraparte,
          paid_at: (/* @__PURE__ */ new Date()).toISOString()
        }, app.webhookUrl);
      }
    }
    return { processed: true };
  });
}
const cobranca = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  criarCobranca,
  getCobranca,
  processCobrancaWebhook
}, Symbol.toStringTag, { value: "Module" }));
export {
  cobranca as c,
  processCobrancaWebhook as p,
  webhookDelivery as w
};
