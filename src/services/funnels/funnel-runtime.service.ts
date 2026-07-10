// src/services/funnels/funnel-runtime.service.ts
import { eq, and, desc } from "drizzle-orm";
import type { DB } from "@/db/client";
import type { NormalizedEvent } from "@/lib/telegram/types";
import { funnels, funnelBots, funnelSales, funnelSubscriptions, type Funnel } from "@/db/schema";
import { renderVars, saudacao } from "@/domain/funnel/variables";
import { applyPriceVariation, applyDiscount } from "@/domain/funnel/cart";
import { findPlanById } from "@/domain/funnel/plans";
import { normalizeFunnelConfig } from "@/domain/funnel/config-schema";
import type { PlanConfig, OrderBumpOfferConfig, SaleItem } from "@/domain/funnel/config-types";
import { sendMediaAssets } from "@/lib/telegram/send-media";

type FunnelCtx = {
  tg: import("@/lib/telegram/types").TelegramClient;
  funnel: Funnel;
  botId: string;
  contact: { id: string; firstName: string | null; username: string | null };
  chatId: string;
  vars: Record<string, string>;
  cfg: Funnel["configJson"];
};

function bumpForPlan(ctx: FunnelCtx, plan: PlanConfig): OrderBumpOfferConfig | null {
  if (plan.customOrderBump?.enabled) return plan.customOrderBump;
  if (ctx.cfg.orderBump.initial.enabled) return ctx.cfg.orderBump.initial;
  return null;
}

function planItem(plan: PlanConfig): SaleItem {
  const priceCents = plan.priceVariation.enabled
    ? applyPriceVariation(plan.priceCents, plan.priceVariation)
    : plan.priceCents;
  return { id: plan.id, type: "plan", name: plan.name, priceCents, quantity: 1 };
}

async function iniciarCobranca(
  db: DB,
  ctx: FunnelCtx,
  planId: string,
  opts: { withBump: boolean },
): Promise<void> {
  const { tg, funnel, botId, contact, chatId } = ctx;
  const plan = ctx.cfg.plans.find((p) => p.id === planId);
  if (!plan) return;
  const { logEvent } = await import("./funnel-events.service");
  const { criarCarrinho, gerarPix } = await import("./funnel-sales.service");
  const { getPix } = await import("@/lib/payments/instance");
  const pix = await getPix();
  const items: SaleItem[] = [planItem(plan)];
  if (opts.withBump) {
    const bump = bumpForPlan(ctx, plan);
    if (bump)
      items.push({
        id: `bump:${plan.id}`,
        type: "order_bump",
        name: bump.name,
        priceCents: bump.priceCents,
        quantity: 1,
      });
  }
  const sale = await criarCarrinho(db, {
    userId: funnel.userId,
    funnelId: funnel.id,
    botId,
    contactId: contact.id,
    source: "main_plan",
    planId,
    items,
  });
  const withPix = await gerarPix(db, pix, sale.id);
  await sendPaymentGenerated(tg, chatId, withPix, plan.name, ctx.cfg.payment.generated);
  await logEvent(db, {
    userId: funnel.userId,
    funnelId: funnel.id,
    botId,
    contactId: contact.id,
    saleId: sale.id,
    type: "payment.created",
  });

  // Agenda downsell de PIX abandonado: 1 job por sequência habilitada (scheduledAt = now + delayMinutes).
  const downsell = ctx.cfg.downsell;
  if (downsell.enabled) {
    const { scheduleJob } = await import("./funnel-jobs.service");
    const now = Date.now();
    for (const dseq of downsell.pixGeneratedSequences) {
      if (!dseq.enabled) continue;
      await scheduleJob(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        saleId: sale.id,
        kind: "downsell_pix",
        scheduledAt: new Date(now + dseq.delayMinutes * 60000),
        payload: { sequenceId: dseq.id, saleId: sale.id },
      });
    }
  }
}

export async function getActiveFunnelForBot(db: DB, botId: string): Promise<Funnel | null> {
  const rows = await db
    .select({ f: funnels })
    .from(funnelBots)
    .innerJoin(funnels, eq(funnelBots.funnelId, funnels.id))
    .where(and(eq(funnelBots.botId, botId), eq(funnels.status, "active")))
    .orderBy(desc(funnels.updatedAt))
    .limit(1);
  return rows[0]?.f ?? null;
}

function contactVars(
  c: { firstName: string | null; username: string | null },
  botName: string,
  botUser: string,
): Record<string, string> {
  return {
    nome: c.firstName ?? "",
    saudacao: saudacao(),
    "bot.nome": botName,
    "bot.username": botUser,
    email: "",
    telefone: "",
    estado: "",
    uf: "",
    cidade: "",
    localizacao: "",
  };
}

export async function handleFunnelEvent(
  db: DB,
  input: { botId: string; ev: NormalizedEvent },
): Promise<void> {
  const { botId, ev } = input;
  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { telegramFor } = await import("@/lib/telegram/client");
  const { upsertContact, logEvent } = await import("./funnel-events.service");

  const funnel = await getActiveFunnelForBot(db, botId);
  if (!funnel) return;
  const cfg = normalizeFunnelConfig(funnel.configJson);
  const { bot, token } = await getBotDecryptedToken(db, botId);
  const tg = telegramFor(token);
  const contact = await upsertContact(db, { userId: funnel.userId, botId, ev });
  const vars = contactVars(contact, bot.name, bot.username ?? "");
  const ctx: FunnelCtx = { tg, funnel, botId, contact, chatId: ev.chatId, vars, cfg };

  // ---- /start
  if (ev.kind === "start") {
    await logEvent(db, {
      userId: funnel.userId,
      funnelId: funnel.id,
      botId,
      contactId: contact.id,
      type: "telegram.start",
    });
    const w = cfg.welcome;
    await sendMediaAssets(tg, ev.chatId, w.media);
    const buttons: { label: string; value: string }[] = [];
    if (w.ctaEnabled) buttons.push({ label: w.ctaText, value: "show_plans" });
    await tg.sendMessage({ chatId: ev.chatId, text: renderVars(w.message, vars), buttons });
    if (w.secondaryEnabled && w.secondaryMessage)
      await tg.sendMessage({ chatId: ev.chatId, text: renderVars(w.secondaryMessage, vars) });
    await logEvent(db, {
      userId: funnel.userId,
      funnelId: funnel.id,
      botId,
      contactId: contact.id,
      type: "welcome.sent",
    });

    // Agenda downsell geral pós-/start: 1 job por sequência habilitada (scheduledAt = now + delayMinutes).
    if (cfg.downsell.enabled) {
      const { scheduleJob } = await import("./funnel-jobs.service");
      const now = Date.now();
      for (const dseq of cfg.downsell.generalSequences) {
        if (!dseq.enabled) continue;
        await scheduleJob(db, {
          userId: funnel.userId,
          funnelId: funnel.id,
          botId,
          contactId: contact.id,
          kind: "downsell_general",
          scheduledAt: new Date(now + dseq.delayMinutes * 60000),
          payload: { sequenceId: dseq.id },
        });
      }
    }
    return;
  }

  if (ev.kind === "callback_query") {
    if (ev.callbackQueryId) await tg.answerCallbackQuery(ev.callbackQueryId);
    const data = ev.callbackData ?? "";

    // ---- mostrar planos
    if (data === "show_plans") {
      const buttons = cfg.plans.map((p) => ({
        label: `${p.name} — R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")}`,
        value: `plan:${p.id}`,
      }));
      await tg.sendMessage({ chatId: ev.chatId, text: "Escolha seu plano:", buttons });
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "plans.shown",
      });
      return;
    }

    // ---- mostrar packs (produtos avulsos)
    if (data === "show_packs") {
      if (!cfg.packs.enabled) return;
      const enabled = cfg.packs.items.filter((p) => p.enabled);
      if (enabled.length === 0) return;
      const buttons = enabled.map((p) => ({
        label: `${p.name} — R$ ${(p.priceCents / 100).toFixed(2).replace(".", ",")}`,
        value: `pack:${p.id}`,
      }));
      await tg.sendMessage({ chatId: ev.chatId, text: "Escolha seu pack:", buttons });
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "packs.shown",
      });
      return;
    }

    // ---- mostrar ranking de top assinantes
    if (data === "show_ranking") {
      if (!cfg.ranking.enabled) return;
      const { topAssinantes } = await import("./funnel-analytics.service");
      const entries = await topAssinantes(db, {
        funnelId: funnel.id,
        criteria: cfg.ranking.criteria,
        period: cfg.ranking.period,
        limit: cfg.ranking.limit,
      });
      const fmt = (v: number) =>
        cfg.ranking.criteria === "amount_spent"
          ? `R$ ${(v / 100).toFixed(2).replace(".", ",")}`
          : cfg.ranking.criteria === "subscription_time"
            ? `${v} dia${v === 1 ? "" : "s"}`
            : `${v}`;
      const ranking = entries.map((e, i) => `${i + 1}. ${e.name} — ${fmt(e.value)}`).join("\n");
      await tg.sendMessage({
        chatId: ev.chatId,
        text: renderVars(cfg.ranking.messageTemplate, { ...vars, ranking }),
      });
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "ranking.viewed",
      });
      return;
    }

    // ---- pack selecionado → carrinho avulso → PIX (source pack)
    if (data.startsWith("pack:")) {
      const packId = data.slice("pack:".length);
      const pack = cfg.packs.items.find((p) => p.id === packId && p.enabled);
      if (!pack) return;
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "pack.selected",
        payload: { packId },
      });
      const { criarCarrinho, gerarPix } = await import("./funnel-sales.service");
      const { getPix } = await import("@/lib/payments/instance");
      const pix = await getPix();
      const items: SaleItem[] = [
        { id: pack.id, type: "pack", name: pack.name, priceCents: pack.priceCents, quantity: 1 },
      ];
      const sale = await criarCarrinho(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        source: "pack",
        packId: pack.id,
        items,
      });
      const withPix = await gerarPix(db, pix, sale.id);
      await sendPaymentGenerated(tg, ev.chatId, withPix, pack.name, cfg.payment.generated);
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        saleId: sale.id,
        type: "payment.created",
      });
      return;
    }

    // ---- plano selecionado → oferta de order bump OU cobrança direta
    if (data.startsWith("plan:")) {
      const planId = data.slice("plan:".length);
      const plan = cfg.plans.find((p) => p.id === planId);
      if (!plan) return;
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "plan.selected",
        payload: { planId },
      });
      const bump = bumpForPlan(ctx, plan);
      if (bump) {
        await sendMediaAssets(tg, ev.chatId, bump.media);
        const parts = [bump.name, bump.description, bump.ctaMessage].filter(Boolean) as string[];
        await tg.sendMessage({
          chatId: ev.chatId,
          text: parts.join("\n\n"),
          buttons: [
            { label: bump.acceptButtonText, value: `bump_yes:${planId}` },
            { label: bump.refuseButtonText, value: `bump_no:${planId}` },
          ],
        });
        await logEvent(db, {
          userId: funnel.userId,
          funnelId: funnel.id,
          botId,
          contactId: contact.id,
          type: "order_bump.shown",
          payload: { planId },
        });
        return;
      }
      await iniciarCobranca(db, ctx, planId, { withBump: false });
      return;
    }

    // ---- order bump aceito → carrinho com plano + bump → PIX
    if (data.startsWith("bump_yes:")) {
      const planId = data.slice("bump_yes:".length);
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "order_bump.accepted",
        payload: { planId },
      });
      await iniciarCobranca(db, ctx, planId, { withBump: true });
      return;
    }

    // ---- order bump recusado → carrinho só com plano → PIX
    if (data.startsWith("bump_no:")) {
      const planId = data.slice("bump_no:".length);
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "order_bump.refused",
        payload: { planId },
      });
      await iniciarCobranca(db, ctx, planId, { withBump: false });
      return;
    }

    // ---- upsell aceito → carrinho com os planos da sequência + desconto → PIX (source upsell)
    if (data.startsWith("upsell_accept:")) {
      const seqId = data.slice("upsell_accept:".length);
      const seq = cfg.upsell.sequences.find((s) => s.id === seqId);
      if (!seq) return;
      const items: SaleItem[] = [];
      for (const pid of seq.planIds) {
        const plan = findPlanById(cfg, pid);
        if (plan) items.push(planItem(plan));
      }
      if (items.length === 0) return;
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "upsell.accepted",
        payload: { sequenceId: seqId },
      });
      const { criarCarrinho, gerarPix } = await import("./funnel-sales.service");
      const { getPix } = await import("@/lib/payments/instance");
      const pix = await getPix();
      const subtotalCents = items.reduce((s, it) => s + it.priceCents * it.quantity, 0);
      const discountCents = applyDiscount(subtotalCents, {
        discountType: seq.discountType,
        discountValue: seq.discountValue,
      });
      const sale = await criarCarrinho(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        source: "upsell",
        planId: seq.planIds[0] ?? null,
        items,
        discountCents,
      });
      const withPix = await gerarPix(db, pix, sale.id);
      const refPlan = findPlanById(cfg, seq.planIds[0] ?? "");
      if (refPlan)
        await sendPaymentGenerated(tg, ev.chatId, withPix, refPlan.name, cfg.payment.generated);
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        saleId: sale.id,
        type: "payment.created",
      });
      return;
    }

    // ---- upsell recusado → apenas registra a recusa
    if (data.startsWith("upsell_refuse:")) {
      const seqId = data.slice("upsell_refuse:".length);
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "upsell.refused",
        payload: { sequenceId: seqId },
      });
      return;
    }

    // ---- downsell aceito → carrinho com os planos da sequência + desconto → PIX (source downsell)
    if (data.startsWith("downsell_accept:")) {
      const seqId = data.slice("downsell_accept:".length);
      const seq =
        cfg.downsell.generalSequences.find((s) => s.id === seqId) ??
        cfg.downsell.pixGeneratedSequences.find((s) => s.id === seqId);
      if (!seq) return;
      const items: SaleItem[] = [];
      for (const pid of seq.planIds) {
        const plan = findPlanById(cfg, pid);
        if (plan) items.push(planItem(plan));
      }
      if (items.length === 0) return;
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "downsell.accepted",
        payload: { sequenceId: seqId },
      });
      const { criarCarrinho, gerarPix } = await import("./funnel-sales.service");
      const { getPix } = await import("@/lib/payments/instance");
      const pix = await getPix();
      const subtotalCents = items.reduce((s, it) => s + it.priceCents * it.quantity, 0);
      const discountCents = applyDiscount(subtotalCents, {
        discountType: seq.discountType,
        discountValue: seq.discountValue,
      });
      const sale = await criarCarrinho(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        source: "downsell",
        planId: seq.planIds[0] ?? null,
        items,
        discountCents,
      });
      const withPix = await gerarPix(db, pix, sale.id);
      const refPlan = findPlanById(cfg, seq.planIds[0] ?? "");
      if (refPlan)
        await sendPaymentGenerated(tg, ev.chatId, withPix, refPlan.name, cfg.payment.generated);
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        saleId: sale.id,
        type: "payment.created",
      });
      return;
    }

    // ---- downsell recusado → apenas registra a recusa
    if (data.startsWith("downsell_refuse:")) {
      const seqId = data.slice("downsell_refuse:".length);
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        type: "downsell.refused",
        payload: { sequenceId: seqId },
      });
      return;
    }

    // ---- "Renovar agora" → gera PIX de renovação (desconto se habilitado) → source renewal
    if (data.startsWith("renew:")) {
      const subscriptionId = data.slice("renew:".length);
      // Escopo de tenant: só a assinatura do próprio contato — impede sondar UUIDs arbitrários.
      const [sub] = await db
        .select()
        .from(funnelSubscriptions)
        .where(
          and(eq(funnelSubscriptions.id, subscriptionId), eq(funnelSubscriptions.contactId, contact.id)),
        );
      if (!sub) return;
      // findPlanById resolve em plans + upsellPlans: uma assinatura pode referenciar um upsell-only plan.
      const plan = findPlanById(cfg, sub.planId);
      if (!plan) return;
      const { criarCarrinho, gerarPix } = await import("./funnel-sales.service");
      const { getPix } = await import("@/lib/payments/instance");
      const pix = await getPix();
      const discountCents = cfg.subscription.renewalDiscountEnabled
        ? applyDiscount(plan.priceCents, {
            discountType: "percentage",
            discountValue: cfg.subscription.renewalDiscountPercentage,
          })
        : 0;
      const sale = await criarCarrinho(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        source: "renewal",
        planId: plan.id,
        items: [
          { id: plan.id, type: "renewal", name: plan.name, priceCents: plan.priceCents, quantity: 1 },
        ],
        discountCents,
      });
      const withPix = await gerarPix(db, pix, sale.id);
      await sendPaymentGenerated(tg, ev.chatId, withPix, plan.name, cfg.payment.generated);
      await logEvent(db, {
        userId: funnel.userId,
        funnelId: funnel.id,
        botId,
        contactId: contact.id,
        saleId: sale.id,
        type: "subscription.renewal_offered",
      });
      return;
    }

    // ---- "Já paguei" → consultar status
    if (data.startsWith("check:")) {
      const saleId = data.slice("check:".length);
      // Escopo de tenant: só a venda do próprio contato — impede sondar UUIDs arbitrários.
      const [sale] = await db
        .select()
        .from(funnelSales)
        .where(and(eq(funnelSales.id, saleId), eq(funnelSales.contactId, contact.id)));
      const txt =
        sale?.status === "paid"
          ? "Pagamento confirmado! ✅"
          : "Ainda não identificamos o pagamento. Tente novamente em instantes.";
      await tg.sendMessage({ chatId: ev.chatId, text: txt });
      return;
    }
  }
}

async function sendPaymentGenerated(
  tg: import("@/lib/telegram/types").TelegramClient,
  chatId: string,
  sale: typeof funnelSales.$inferSelect,
  itemName: string,
  tpl: import("@/domain/funnel/config-types").PaymentGeneratedTemplate,
): Promise<void> {
  await sendMediaAssets(tg, chatId, tpl.media);
  const total = `R$ ${(sale.totalCents / 100).toFixed(2).replace(".", ",")}`;
  const text = `${tpl.textBeforePixCode}\n${sale.pixCopyPaste ?? ""}\n\nProduto: ${itemName}\nTotal: ${total}`;
  const buttons: { label: string; value: string }[] = [];
  if (tpl.verifyStatusButtonEnabled)
    buttons.push({ label: tpl.verifyStatusButtonText, value: `check:${sale.id}` });
  await tg.sendMessage({ chatId, text, buttons });
}
