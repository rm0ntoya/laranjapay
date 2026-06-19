import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { w as webhookEventos } from "./transacoes-4n2rYAxz.mjs";
import { k as kycSessions } from "./kyc-B4OyuALy.mjs";
import { NotFoundError } from "./errors-DCp6SoFk.mjs";
import { criarNotificacao } from "./notificacoes-B47GDz5h.mjs";
import { e as eq } from "../_libs/drizzle-orm.mjs";
import "./contas-DDIxwOxx.mjs";
import "./notificacoes-DcfE2_HS.mjs";
import "../_libs/postgres.mjs";
import "os";
import "fs";
import "net";
import "tls";
import "crypto";
import "stream";
import "perf_hooks";
function mapDiditStatus(diditStatus) {
  switch (diditStatus) {
    case "Approved":
      return "approved";
    case "Declined":
    case "Expired":
    case "Kyc Expired":
      return "rejected";
    case "In Review":
      return "in_review";
    default:
      return "pending";
  }
}
async function startKyc(db, didit, input) {
  const [u] = await db.select().from(users).where(eq(users.id, input.userId));
  if (!u) throw new NotFoundError("usuário não encontrado");
  if (u.kycStatus === "approved") return { url: null, alreadyApproved: true };
  const session = await didit.createSession({
    vendorData: input.userId,
    callback: `${input.appUrl}/onboarding/retorno`,
    email: input.email
  });
  await db.insert(kycSessions).values({ userId: input.userId, diditSessionId: session.sessionId, diditStatus: session.status, url: session.url, updatedAt: /* @__PURE__ */ new Date() }).onConflictDoUpdate({
    target: kycSessions.userId,
    set: { diditSessionId: session.sessionId, diditStatus: session.status, url: session.url, updatedAt: /* @__PURE__ */ new Date() }
  });
  if (u.kycStatus !== "in_review") {
    await db.update(users).set({ kycStatus: "pending" }).where(eq(users.id, input.userId));
  }
  return { url: session.url };
}
async function processKycWebhook(db, ev) {
  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos).values({ providerEventId: `didit:${ev.eventId}` }).onConflictDoNothing({ target: webhookEventos.providerEventId }).returning();
    if (dedupe.length === 0) return { processed: false };
    const internal = mapDiditStatus(ev.status);
    await tx.update(kycSessions).set({ diditStatus: ev.status, decisionSummary: ev.decision ?? null, updatedAt: /* @__PURE__ */ new Date() }).where(eq(kycSessions.userId, ev.vendorData));
    await tx.update(users).set({ kycStatus: internal }).where(eq(users.id, ev.vendorData));
    if (internal === "approved") {
      await criarNotificacao(tx, ev.vendorData, {
        tipo: "kyc_aprovado",
        titulo: "Verificação aprovada",
        mensagem: "Sua verificação de identidade foi aprovada. Agora você pode enviar PIX."
      });
    } else if (internal === "rejected") {
      await criarNotificacao(tx, ev.vendorData, {
        tipo: "kyc_rejeitado",
        titulo: "Verificação não aprovada",
        mensagem: "Sua verificação de identidade não foi aprovada. Você pode tentar novamente em Configurações."
      });
    }
    return { processed: true };
  });
}
export {
  processKycWebhook,
  startKyc
};
