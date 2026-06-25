import { and, eq, ne } from "drizzle-orm";
import type { DB } from "@/db/client";
import { funnels, funnelSales, telegramContacts, type FunnelSale } from "@/db/schema";
import { entregar } from "./funnel-delivery.service";
import { logEvent } from "./funnel-events.service";

/**
 * Idempotente: marca a venda como paga e entrega o produto principal EXATAMENTE uma vez.
 *
 * A idempotência usa um compare-and-set atômico (CAS): apenas UM caller consegue
 * transicionar a venda de qualquer status != 'paid' para 'paid'. Webhooks da GGPix
 * chegam em duplicidade (PENDING/COMPLETE) e com retries de até 24h — o SELECT-then-UPDATE
 * ingênuo perderia essa corrida e entregaria duas vezes. O `UPDATE ... WHERE status != 'paid'
 * RETURNING *` garante que só quem efetivamente fez a transição prossegue com a entrega.
 */
export async function fulfillPaidSale(db: DB, cobrancaId: string): Promise<void> {
  const [sale] = await db
    .select()
    .from(funnelSales)
    .where(eq(funnelSales.providerChargeId, cobrancaId));
  if (!sale) return;

  // claim atômico: só UM caller transiciona status != 'paid' -> 'paid'.
  const claimed = await db
    .update(funnelSales)
    .set({ status: "paid", paidAt: new Date(), updatedAt: new Date() })
    .where(and(eq(funnelSales.id, sale.id), ne(funnelSales.status, "paid")))
    .returning();
  if (claimed.length === 0) return; // outro caller já reivindicou e entregou — nada a fazer.
  const updated = claimed[0];

  // Já comprou: cancela downsell pendentes (geral + PIX abandonado) para não incomodá-lo.
  {
    const { cancelJobs } = await import("./funnel-jobs.service");
    await cancelJobs(db, {
      contactId: updated.contactId,
      kinds: ["downsell_general", "downsell_pix"],
    });
  }

  // A partir daqui a venda JÁ está `paid` (claim irreversível). Se a entrega falhar, o CAS
  // bloqueia qualquer retry futuro (status já é 'paid'), deixando a venda paga-mas-não-entregue
  // de forma SILENCIOSA. Sem migração de schema disponível, tornamos a falha OBSERVÁVEL: gravamos
  // um evento `delivery.failed` (auditável) e propagamos o erro para o try/catch externo do webhook.
  try {
    await deliver(db, updated);
  } catch (e) {
    console.error(`[funnel-fulfillment] entrega falhou apos claim pago, sale=${updated.id}`, e);
    await logEvent(db, {
      userId: updated.userId,
      funnelId: updated.funnelId,
      botId: updated.botId,
      contactId: updated.contactId,
      saleId: updated.id,
      type: "delivery.failed",
      payload: { error: String(e) },
    });
    throw e;
  }
}

/** Entrega pós-claim: mensagens de aprovação, produto, assinatura e agendamento de upsell. */
async function deliver(db: DB, updated: FunnelSale): Promise<void> {
  const [funnel] = await db.select().from(funnels).where(eq(funnels.id, updated.funnelId));
  if (!funnel) return;
  const [contact] = await db
    .select()
    .from(telegramContacts)
    .where(eq(telegramContacts.id, updated.contactId));
  if (!contact) return;

  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { telegramFor } = await import("@/lib/telegram/client");
  const { token } = await getBotDecryptedToken(db, updated.botId);
  const tg = telegramFor(token);
  const vars: Record<string, string> = { nome: contact.firstName ?? "" };

  await logEvent(db, {
    userId: updated.userId,
    funnelId: updated.funnelId,
    botId: updated.botId,
    contactId: updated.contactId,
    saleId: updated.id,
    type: "payment.approved",
  });

  // mensagem de "pagamento aprovado"
  const approved = funnel.configJson.payment.approved;
  for (const m of approved.media) {
    if (m.url)
      await tg.sendPhoto({ chatId: contact.chatId, photoUrl: m.url, caption: m.caption ?? undefined });
  }
  if (approved.message) await tg.sendMessage({ chatId: contact.chatId, text: approved.message });

  // entrega do produto: pack avulso OU plano principal
  const plan = funnel.configJson.plans.find((p) => p.id === updated.planId);
  if (updated.source === "pack" && updated.packId) {
    const pack = funnel.configJson.packs.items.find((p) => p.id === updated.packId);
    if (pack) await entregar(tg, contact.chatId, pack.delivery, vars);
  } else {
    const delivery = plan?.delivery ?? null;
    if (delivery) await entregar(tg, contact.chatId, delivery, vars);
  }

  await logEvent(db, {
    userId: updated.userId,
    funnelId: updated.funnelId,
    botId: updated.botId,
    contactId: updated.contactId,
    saleId: updated.id,
    type: "delivery.completed",
  });

  // Assinatura: se o plano é recorrente, cria/renova a assinatura e agenda lembretes + expiração.
  if (plan?.duration) {
    const { durationToMs, criarOuRenovar } = await import("./funnel-subscription.service");
    if (durationToMs(plan.duration) != null && updated.planId) {
      await criarOuRenovar(db, {
        userId: updated.userId,
        funnelId: updated.funnelId,
        contactId: updated.contactId,
        planId: updated.planId,
        duration: plan.duration,
      });
    }
  }

  // Agenda upsell pós-pagamento: 1 job por sequência habilitada (scheduledAt = now + delayMinutes).
  const upsell = funnel.configJson.upsell;
  if (upsell.enabled) {
    const { scheduleJob } = await import("./funnel-jobs.service");
    const now = Date.now();
    for (const seq of upsell.sequences) {
      if (!seq.enabled) continue;
      await scheduleJob(db, {
        userId: updated.userId,
        funnelId: updated.funnelId,
        botId: updated.botId,
        contactId: updated.contactId,
        saleId: updated.id,
        kind: "upsell",
        scheduledAt: new Date(now + seq.delayMinutes * 60000),
        payload: { sequenceId: seq.id },
      });
    }
  }
}
