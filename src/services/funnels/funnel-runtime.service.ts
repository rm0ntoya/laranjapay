// src/services/funnels/funnel-runtime.service.ts
import { eq, and, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { NormalizedEvent } from '@/lib/telegram/types';
import { funnels, funnelBots, funnelSales, type Funnel } from '@/db/schema';
import { renderVars, saudacao } from '@/domain/funnel/variables';
import type { PlanConfig } from '@/domain/funnel/config-types';

export async function getActiveFunnelForBot(db: DB, botId: string): Promise<Funnel | null> {
  const rows = await db.select({ f: funnels }).from(funnelBots)
    .innerJoin(funnels, eq(funnelBots.funnelId, funnels.id))
    .where(and(eq(funnelBots.botId, botId), eq(funnels.status, 'active')))
    .orderBy(desc(funnels.updatedAt)).limit(1);
  return rows[0]?.f ?? null;
}

function contactVars(c: { firstName: string | null; username: string | null }, botName: string, botUser: string): Record<string, string> {
  return {
    nome: c.firstName ?? '', saudacao: saudacao(), 'bot.nome': botName, 'bot.username': botUser,
    email: '', telefone: '', estado: '', uf: '', cidade: '', localizacao: '',
  };
}

export async function handleFunnelEvent(db: DB, input: { botId: string; ev: NormalizedEvent }): Promise<void> {
  const { botId, ev } = input;
  const { getBotDecryptedToken } = await import('@/services/telegram-bot');
  const { telegramFor } = await import('@/lib/telegram/client');
  const { upsertContact, logEvent } = await import('./funnel-events.service');

  const funnel = await getActiveFunnelForBot(db, botId);
  if (!funnel) return;
  const cfg = funnel.configJson;
  const { bot, token } = await getBotDecryptedToken(db, botId);
  const tg = telegramFor(token);
  const contact = await upsertContact(db, { userId: funnel.userId, botId, ev });
  const vars = contactVars(contact, bot.name, bot.username ?? '');

  // ---- /start
  if (ev.kind === 'start') {
    await logEvent(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, type: 'telegram.start' });
    const w = cfg.welcome;
    const buttons: { label: string; value: string }[] = [];
    if (w.ctaEnabled) buttons.push({ label: w.ctaText, value: 'show_plans' });
    await tg.sendMessage({ chatId: ev.chatId, text: renderVars(w.message, vars), buttons });
    if (w.secondaryEnabled && w.secondaryMessage) await tg.sendMessage({ chatId: ev.chatId, text: renderVars(w.secondaryMessage, vars) });
    await logEvent(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, type: 'welcome.sent' });
    return;
  }

  if (ev.kind === 'callback_query') {
    if (ev.callbackQueryId) await tg.answerCallbackQuery(ev.callbackQueryId);
    const data = ev.callbackData ?? '';

    // ---- mostrar planos
    if (data === 'show_plans') {
      const buttons = cfg.plans.map((p) => ({ label: `${p.name} — R$ ${(p.priceCents / 100).toFixed(2).replace('.', ',')}`, value: `plan:${p.id}` }));
      await tg.sendMessage({ chatId: ev.chatId, text: 'Escolha seu plano:', buttons });
      await logEvent(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, type: 'plans.shown' });
      return;
    }

    // ---- plano selecionado → carrinho + PIX + mensagem de pagamento
    if (data.startsWith('plan:')) {
      const planId = data.slice('plan:'.length);
      const plan = cfg.plans.find((p) => p.id === planId);
      if (!plan) return;
      await logEvent(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, type: 'plan.selected', payload: { planId } });
      const { criarCarrinho, gerarPix } = await import('./funnel-sales.service');
      const { pix } = await import('@/lib/payments/instance');
      const sale = await criarCarrinho(db, {
        userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, source: 'main_plan', planId,
        items: [{ id: plan.id, type: 'plan', name: plan.name, priceCents: plan.priceCents, quantity: 1 }],
      });
      const withPix = await gerarPix(db, pix, sale.id);
      await sendPaymentGenerated(tg, ev.chatId, withPix, plan, cfg.payment.generated);
      await logEvent(db, { userId: funnel.userId, funnelId: funnel.id, botId, contactId: contact.id, saleId: sale.id, type: 'payment.created' });
      return;
    }

    // ---- "Já paguei" → consultar status
    if (data.startsWith('check:')) {
      const saleId = data.slice('check:'.length);
      const [sale] = await db.select().from(funnelSales).where(eq(funnelSales.id, saleId));
      const txt = sale?.status === 'paid' ? 'Pagamento confirmado! ✅' : 'Ainda não identificamos o pagamento. Tente novamente em instantes.';
      await tg.sendMessage({ chatId: ev.chatId, text: txt });
      return;
    }
  }
}

async function sendPaymentGenerated(
  tg: import('@/lib/telegram/types').TelegramClient,
  chatId: string,
  sale: typeof funnelSales.$inferSelect,
  plan: PlanConfig,
  tpl: import('@/domain/funnel/config-types').PaymentGeneratedTemplate,
): Promise<void> {
  const total = `R$ ${(sale.totalCents / 100).toFixed(2).replace('.', ',')}`;
  const text = `${tpl.textBeforePixCode}\n${sale.pixCopyPaste ?? ''}\n\nPlano: ${plan.name}\nTotal: ${total}`;
  const buttons: { label: string; value: string }[] = [];
  if (tpl.verifyStatusButtonEnabled) buttons.push({ label: tpl.verifyStatusButtonText, value: `check:${sale.id}` });
  await tg.sendMessage({ chatId, text, buttons });
}
