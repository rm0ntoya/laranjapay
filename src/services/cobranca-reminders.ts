// src/services/cobranca-reminders.ts
import { and, desc, eq, exists, gt, inArray, isNotNull } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { PixProvider, WalletId } from '@/lib/payments/types';
import { walletFromProvider } from '@/lib/payments/types';
import {
  cobrancas,
  chargeMessageConfigs,
  cobrancaRemindersSent,
  reminderSendLog,
  linkPayments,
  paymentLinks,
  type Cobranca,
  type ChargeMessageConfig,
} from '@/db/schema';
import { criarCobranca } from '@/services/cobranca';
import { DomainError, NotFoundError } from '@/lib/errors';
import { centsToReais } from '@/adapters/money';

export type Channel = 'email' | 'whatsapp';
export type Kind = 'reminder' | 'thank_you';

export interface ReminderTarget {
  email?: string;
  phone?: string;
  merchantName: string;
}

// ---------------------------------------------------------------------------
// CRUD de configuração
// ---------------------------------------------------------------------------

export async function getChargeMessageConfigs(db: DB, userId: string): Promise<ChargeMessageConfig[]> {
  return db.select().from(chargeMessageConfigs).where(eq(chargeMessageConfigs.userId, userId));
}

export interface UpsertChargeMessageConfigInput {
  channel: Channel;
  kind: Kind;
  /** 1|2|3 pra reminder; ignorado (forçado a 0) pra thank_you. */
  stepNumber?: number | null;
  delayMinutes?: number | null;
  messageTemplate: string;
  discountPercent?: number | null;
  enabled?: boolean;
  /** Order bump opcional (só pra kind='reminder'): título + valor obrigatórios juntos
   *  (ou ambos ausentes), descrição sempre opcional. Ver validação abaixo. */
  bumpTitle?: string | null;
  bumpDescription?: string | null;
  bumpAmountCents?: number | null;
}

export async function upsertChargeMessageConfig(
  db: DB,
  userId: string,
  input: UpsertChargeMessageConfigInput,
): Promise<ChargeMessageConfig> {
  if (!input.messageTemplate || !input.messageTemplate.trim()) {
    throw new DomainError('mensagem é obrigatória', 'INVALID_MESSAGE_TEMPLATE');
  }

  let stepNumber: number;
  if (input.kind === 'thank_you') {
    stepNumber = 0;
  } else {
    stepNumber = input.stepNumber ?? 0;
    if (![1, 2, 3].includes(stepNumber)) {
      throw new DomainError('stepNumber deve ser 1, 2 ou 3 para lembretes', 'INVALID_STEP_NUMBER');
    }
    if (!Number.isInteger(input.delayMinutes) || (input.delayMinutes as number) <= 0) {
      throw new DomainError('delayMinutes deve ser um inteiro positivo para lembretes', 'INVALID_DELAY_MINUTES');
    }
  }

  if (input.discountPercent != null) {
    if (!Number.isInteger(input.discountPercent) || input.discountPercent < 0 || input.discountPercent > 100) {
      throw new DomainError('discountPercent deve estar entre 0 e 100', 'INVALID_DISCOUNT_PERCENT');
    }
  }

  const hasBumpTitle = !!(input.bumpTitle && input.bumpTitle.trim());
  const hasBumpAmount = input.bumpAmountCents != null;
  if (hasBumpTitle !== hasBumpAmount) {
    throw new DomainError('bump requer título e valor juntos (ou nenhum dos dois)', 'INVALID_BUMP');
  }
  if (hasBumpAmount && (!Number.isInteger(input.bumpAmountCents) || (input.bumpAmountCents as number) <= 0)) {
    throw new DomainError('bumpAmountCents deve ser um inteiro positivo', 'INVALID_BUMP_AMOUNT');
  }

  const [existing] = await db
    .select()
    .from(chargeMessageConfigs)
    .where(and(
      eq(chargeMessageConfigs.userId, userId),
      eq(chargeMessageConfigs.channel, input.channel),
      eq(chargeMessageConfigs.kind, input.kind),
      eq(chargeMessageConfigs.stepNumber, stepNumber),
    ));

  const values = {
    delayMinutes: input.kind === 'thank_you' ? null : input.delayMinutes ?? null,
    messageTemplate: input.messageTemplate,
    discountPercent: input.kind === 'thank_you' ? null : input.discountPercent ?? null,
    enabled: input.enabled ?? true,
    bumpTitle: input.kind === 'thank_you' ? null : (hasBumpTitle ? (input.bumpTitle as string).trim() : null),
    bumpDescription: input.kind === 'thank_you' ? null : (input.bumpDescription?.trim() || null),
    bumpAmountCents: input.kind === 'thank_you' ? null : (hasBumpAmount ? input.bumpAmountCents : null),
    updatedAt: new Date(),
  };

  if (existing) {
    const [updated] = await db
      .update(chargeMessageConfigs)
      .set(values)
      .where(eq(chargeMessageConfigs.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(chargeMessageConfigs)
    .values({
      userId,
      channel: input.channel,
      kind: input.kind,
      stepNumber,
      ...values,
    })
    .returning();
  return created;
}

export async function deleteChargeMessageConfig(db: DB, id: string, userId: string): Promise<void> {
  const [existing] = await db
    .select()
    .from(chargeMessageConfigs)
    .where(and(eq(chargeMessageConfigs.id, id), eq(chargeMessageConfigs.userId, userId)));
  if (!existing) throw new NotFoundError('configuração não encontrada');
  await db.delete(chargeMessageConfigs).where(eq(chargeMessageConfigs.id, id));
}

// ---------------------------------------------------------------------------
// Resolução de destinatário
// ---------------------------------------------------------------------------

export async function resolveReminderTarget(db: DB, cobranca: Cobranca): Promise<ReminderTarget | null> {
  const { resolveMerchantDisplayName } = await import('@/services/username');
  const merchantName = await resolveMerchantDisplayName(db, cobranca.userId);

  if (cobranca.recipientEmail || cobranca.recipientPhone) {
    return {
      email: cobranca.recipientEmail ?? undefined,
      phone: cobranca.recipientPhone ?? undefined,
      merchantName,
    };
  }

  if (cobranca.paymentLinkId) {
    const [lp] = await db.select().from(linkPayments).where(eq(linkPayments.cobrancaId, cobranca.id));
    if (lp?.payerEmail) {
      return { email: lp.payerEmail, merchantName };
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Interpolação de template
// ---------------------------------------------------------------------------

export function interpolateTemplate(template: string, vars: {
  nome: string;
  valor: string;
  descricao?: string | null;
  link: string;
  desconto?: string;
  codigo_pix: string;
  /** Vazias quando o step não tem order bump configurado. */
  bump_titulo?: string;
  bump_valor?: string;
  bump_link?: string;
}): string {
  return template
    .replace(/\{\{nome\}\}/g, vars.nome)
    .replace(/\{\{valor\}\}/g, vars.valor)
    .replace(/\{\{descricao\}\}/g, vars.descricao ?? '')
    .replace(/\{\{link\}\}/g, vars.link)
    .replace(/\{\{desconto\}\}/g, vars.desconto ?? '')
    .replace(/\{\{codigo_pix\}\}/g, vars.codigo_pix)
    .replace(/\{\{bump_titulo\}\}/g, vars.bump_titulo ?? '')
    .replace(/\{\{bump_valor\}\}/g, vars.bump_valor ?? '')
    .replace(/\{\{bump_link\}\}/g, vars.bump_link ?? '');
}

// ---------------------------------------------------------------------------
// findDueReminders
// ---------------------------------------------------------------------------

export interface DueReminder {
  cobranca: Cobranca;
  config: ChargeMessageConfig;
  target: ReminderTarget;
  /** id da cobrança ORIGINAL (não a "viva"/com desconto) — é a chave usada em
   *  `cobrancaRemindersSent` pra rastrear a cadeia. Ver comentário em sendReminder. */
  originalCobrancaId: string;
}

/** Anda a cadeia de `discountCobrancaId` a partir de `origCobrancaId` pra achar a
 *  cobrança CURRENTLY LIVE (a mais nova gerada por desconto), e a partir de qual
 *  timestamp contar o próximo delay. Se nenhum step com desconto foi enviado ainda,
 *  a própria cobrança original é a "viva". */
async function resolveLiveCobranca(
  db: DB,
  channel: Channel,
  original: Cobranca,
  sentRows: { channel: Channel; stepNumber: number; discountCobrancaId: string | null }[],
): Promise<Cobranca> {
  const chanSent = sentRows.filter((r) => r.channel === channel).sort((a, b) => a.stepNumber - b.stepNumber);
  let live = original;
  for (const row of chanSent) {
    if (row.discountCobrancaId) {
      const [next] = await db.select().from(cobrancas).where(eq(cobrancas.id, row.discountCobrancaId));
      if (next) live = next;
    }
  }
  return live;
}

export async function findDueReminders(db: DB, now: Date): Promise<DueReminder[]> {
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  // Filtro no WHERE (Task 5, hardening de performance): antes disto a query trazia
  // TODA cobranca 'pending' pra memória e só então filtrava expiração/opt-out/config
  // em JS, com N+1 de resolveReminderTarget por linha — com volume, o cron de 5min
  // degradava. Agora cortamos no SQL: status, expiração, opt-out por cobrança
  // (reminders_enabled=false, Task 4), janela de 7 dias (cobranca velha nunca mais
  // dispara lembrete de qualquer forma) e — via EXISTS — só cobranças cujo dono
  // TEM ao menos uma config de lembrete habilitada. Nenhuma dessas condições muda
  // o resultado final (é o mesmo corte que já acontecia depois, só que mais cedo).
  const pending = await db
    .select()
    .from(cobrancas)
    .where(and(
      eq(cobrancas.status, 'pending'),
      eq(cobrancas.remindersEnabled, true),
      gt(cobrancas.expiresAt, now),
      gt(cobrancas.createdAt, sevenDaysAgo),
      exists(
        db.select({ id: chargeMessageConfigs.id })
          .from(chargeMessageConfigs)
          .where(and(
            eq(chargeMessageConfigs.userId, cobrancas.userId),
            eq(chargeMessageConfigs.kind, 'reminder'),
            eq(chargeMessageConfigs.enabled, true),
          )),
      ),
    ));
  if (pending.length === 0) return [];

  // Cobranças com desconto criadas por um step de lembrete (discount_cobranca_id) são
  // 'pending' na tabela cobrancas como qualquer outra — sem este filtro, o loop abaixo
  // as trata como cobrança ORIGINAL e dispara pra elas uma cadeia própria de steps 1/2/3,
  // que por sua vez gera MAIS filhas com desconto, cada uma iniciando sua própria cadeia.
  // Isso causa fan-out recursivo: um único cliente inadimplente acaba recebendo QR codes
  // repetidos indefinidamente (bug real observado em prod, não é só o retry de falha).
  const discountChildren = await db
    .select({ id: cobrancaRemindersSent.discountCobrancaId })
    .from(cobrancaRemindersSent)
    .where(isNotNull(cobrancaRemindersSent.discountCobrancaId));
  const discountChildIds = new Set(discountChildren.map((r) => r.id as string));

  const eligible = pending.filter((c) => !discountChildIds.has(c.id));
  if (eligible.length === 0) return [];

  const userIds = [...new Set(eligible.map((c) => c.userId))];
  const configs = await db
    .select()
    .from(chargeMessageConfigs)
    .where(and(inArray(chargeMessageConfigs.userId, userIds), eq(chargeMessageConfigs.kind, 'reminder')));

  const cobIds = eligible.map((c) => c.id);
  const sent = await db.select().from(cobrancaRemindersSent).where(inArray(cobrancaRemindersSent.cobrancaId, cobIds));

  const results: DueReminder[] = [];

  for (const cob of eligible) {
    const target = await resolveReminderTarget(db, cob);
    if (!target) continue;

    const cobSent = sent.filter((s) => s.cobrancaId === cob.id);

    for (const channel of ['email', 'whatsapp'] as Channel[]) {
      if (channel === 'email' && !target.email) continue;
      if (channel === 'whatsapp' && !target.phone) continue;

      const sentSteps = new Set(cobSent.filter((s) => s.channel === channel).map((s) => s.stepNumber));
      // Só considera o próximo step em ordem: 1, depois 2, depois 3.
      let nextStep: number | null = null;
      for (const step of [1, 2, 3]) {
        if (!sentSteps.has(step)) { nextStep = step; break; }
      }
      if (nextStep === null) continue;
      // Nunca pula: se step 1 não foi enviado ainda, não considera 2/3 mesmo que
      // configurados — nextStep já garante isso por ser o primeiro faltante.

      const config = configs.find((c) =>
        c.userId === cob.userId && c.channel === channel && c.stepNumber === nextStep && c.enabled,
      );
      if (!config || !config.delayMinutes) continue;

      const live = await resolveLiveCobranca(db, channel, cob, cobSent);
      const elapsedMs = now.getTime() - live.createdAt.getTime();
      const elapsedMinutes = elapsedMs / 60000;
      if (elapsedMinutes < config.delayMinutes) continue;

      results.push({ cobranca: live, config, target, originalCobrancaId: cob.id });
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// Log de disparos (observabilidade)
// ---------------------------------------------------------------------------

/** Grava uma linha em reminder_send_log. NUNCA lança: falha de log é só
 *  console.error — o fluxo de envio não pode quebrar por causa de observabilidade. */
async function logReminderSend(db: DB, entry: {
  userId: string;
  cobrancaId: string;
  channel: Channel;
  kind: Kind;
  stepNumber: number;
  success: boolean;
  error?: string | null;
}): Promise<void> {
  try {
    await db.insert(reminderSendLog).values({
      userId: entry.userId,
      cobrancaId: entry.cobrancaId,
      channel: entry.channel,
      kind: entry.kind,
      stepNumber: entry.stepNumber,
      success: entry.success,
      error: entry.error ?? null,
    });
  } catch (err) {
    console.error('[cobranca-reminders] falha ao gravar reminder_send_log', entry.cobrancaId, err);
  }
}

export async function listReminderSendLogs(db: DB, userId: string, limit = 20) {
  return db
    .select()
    .from(reminderSendLog)
    .where(eq(reminderSendLog.userId, userId))
    .orderBy(desc(reminderSendLog.createdAt))
    .limit(limit);
}

// ---------------------------------------------------------------------------
// sendReminder
// ---------------------------------------------------------------------------

function appUrl(): string {
  return process.env.APP_URL ?? 'https://www.laranja.site';
}

/** URL pública (absoluta) da página de status de uma cobrança, por canal. Exportada
 *  pra ser reaproveitada pelo aceite de order bump (route pública redireciona pra cá
 *  depois de criar/resolver a cobrança-bump). */
export async function statusUrlFor(db: DB, channel: Channel, cob: Cobranca): Promise<string> {
  const base = appUrl();
  if (channel === 'whatsapp') return `${base}/cobranca-whatsapp/${cob.id}`;
  if (cob.recipientEmail) return `${base}/cobranca-email/${cob.id}`;
  if (cob.paymentLinkId) {
    const [pl] = await db.select({ slug: paymentLinks.slug }).from(paymentLinks).where(eq(paymentLinks.id, cob.paymentLinkId));
    if (pl) return `${base}/pay/${pl.slug}`;
  }
  return `${base}/cobranca-email/${cob.id}`;
}

async function sendWhatsappMessage(db: DB, phone: string, caption: string, cob: Cobranca): Promise<void> {
  const { resolverSessaoEnvio } = await import('@/services/user-whatsapp');
  const { sessionId } = await resolverSessaoEnvio(db, cob.userId);
  const qrCodeImageUrl = `${appUrl()}/api/cobranca-email/${cob.id}/qrcode`;
  const res = await fetch(`${process.env.WHATSAPP_SERVICE_URL}/send`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.WHATSAPP_SERVICE_API_KEY ?? '',
    },
    body: JSON.stringify({ sessionId, phone, imageUrl: qrCodeImageUrl, caption }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
  }
}

export async function sendReminder(
  db: DB,
  pix: PixProvider,
  cobranca: Cobranca,
  config: ChargeMessageConfig,
  target: ReminderTarget,
  // Id da cobrança ORIGINAL da cadeia — pode ser diferente de `cobranca.id` quando
  // este step já parte de uma cobrança "viva" gerada por um step anterior com desconto
  // (`cobranca` aqui é a viva, usada pra mensagem/valor; `originalCobrancaId` é quem
  // referencia `findDueReminders`/`cobSent` pra decidir o próximo step). Sem essa
  // separação, o marcador do step 2+ ficava gravado sob o id da cobrança-filha, e
  // `cobSent` (filtrado pelo id da original) nunca via esse step como enviado — a
  // cadeia travava pra sempre no mesmo step, step 3 nunca disparava. Default pra
  // `cobranca.id` cobre o caso comum (step 1, sem cadeia prévia, os dois ids coincidem).
  originalCobrancaId: string = cobranca.id,
): Promise<{ sent: boolean; newCobranca?: Cobranca }> {
  // Claim atômico ANTES de enviar: sem isso, qualquer falha entre o envio (que já
  // pode ter criado uma cobrança nova com desconto) e este insert fazia o próximo
  // tick do cron (5min) tratar o step como "não enviado" de novo — reenviando o
  // WhatsApp e criando OUTRA cobrança com desconto a cada retry, em loop, até a
  // cobrança original expirar. onConflictDoNothing garante que só uma execução
  // (desta ou de um tick concorrente) processa este step; falha após o claim não
  // é reprocessada — mesma decisão de "desiste após 1 tentativa" do flow-jobs.ts.
  const [claim] = await db.insert(cobrancaRemindersSent).values({
    cobrancaId: originalCobrancaId,
    channel: config.channel as Channel,
    stepNumber: config.stepNumber,
  }).onConflictDoNothing({
    target: [cobrancaRemindersSent.cobrancaId, cobrancaRemindersSent.channel, cobrancaRemindersSent.stepNumber],
  }).returning();
  if (!claim) return { sent: false };

  try {
    let liveCob = cobranca;
    let discountText = '';

    if (config.discountPercent && config.discountPercent > 0) {
      const discountedCents = Math.round(cobranca.valorBaseCents * (100 - config.discountPercent) / 100);

      // Se o lembrete for por WhatsApp, aplica o mesmo fee diferenciado BYON
      // usado no envio principal de cobrança por WhatsApp (Task 3/5).
      let extraFeeCents: number | undefined;
      if (config.channel === 'whatsapp') {
        const { resolverSessaoEnvio } = await import('@/services/user-whatsapp');
        const { getWhatsappFeeConfig, aplicarFeeWhatsapp } = await import('@/services/whatsapp-fee');
        const { ownNumber } = await resolverSessaoEnvio(db, cobranca.userId);
        const feeCfg = await getWhatsappFeeConfig(db);
        extraFeeCents = aplicarFeeWhatsapp(discountedCents, feeCfg, ownNumber);
      }

      const newCob = await criarCobranca(db, pix, {
        userId: cobranca.userId,
        valorCents: discountedCents,
        descricao: cobranca.descricao ?? undefined,
        wallet: walletFromProvider(cobranca.provider),
        recipientEmail: cobranca.recipientEmail ?? undefined,
        recipientPhone: cobranca.recipientPhone ?? undefined,
        primaryColor: cobranca.primaryColor ?? undefined,
        accentColor: cobranca.accentColor ?? undefined,
        postbackUrl: `${process.env.APP_URL}/api/webhook/ggpix`,
        extraFeeCents,
      });
      liveCob = newCob;
      discountText = `${config.discountPercent}% de desconto`;
    }

    const valorFormatado = `R$ ${centsToReais(liveCob.valorBaseCents).toFixed(2).replace('.', ',')}`;
    const link = await statusUrlFor(db, config.channel as Channel, liveCob);

    // Order bump deste step (opcional): título+valor sempre andam juntos (ver
    // validação em upsertChargeMessageConfig). Link usa SEMPRE originalCobrancaId
    // (não liveCob.id) — mesma identidade canônica usada em cobrancaRemindersSent,
    // pro aceite (acceptOrderBump) resolver a cobrança "viva" do jeito certo.
    const hasBump = !!(config.bumpTitle && config.bumpAmountCents && config.bumpAmountCents > 0);
    const bumpTitulo = hasBump ? (config.bumpTitle as string) : '';
    const bumpValorText = hasBump ? `R$ ${centsToReais(config.bumpAmountCents as number).toFixed(2).replace('.', ',')}` : '';
    const bumpLink = hasBump ? `${appUrl()}/cobranca-bump/${originalCobrancaId}/${config.id}` : '';

    let message = interpolateTemplate(config.messageTemplate, {
      nome: target.merchantName,
      valor: valorFormatado,
      descricao: liveCob.descricao,
      link,
      desconto: discountText,
      codigo_pix: liveCob.qrCode ?? '',
      bump_titulo: bumpTitulo,
      bump_valor: bumpValorText,
      bump_link: bumpLink,
    });

    if (config.channel === 'email') {
      if (!target.email) return { sent: false };
      const { sendCobrancaReminderEmail } = await import('@/lib/email/send');
      await sendCobrancaReminderEmail(target.email, {
        merchantName: target.merchantName,
        valorReais: valorFormatado,
        descricao: liveCob.descricao,
        qrCodeImageUrl: `${appUrl()}/api/cobranca-email/${liveCob.id}/qrcode`,
        copyPasteCode: liveCob.qrCode ?? '',
        statusUrl: link,
        bodyText: message,
        bumpTitle: hasBump ? bumpTitulo : undefined,
        bumpDescription: hasBump ? (config.bumpDescription ?? undefined) : undefined,
        bumpValorReais: hasBump ? bumpValorText : undefined,
        bumpLink: hasBump ? bumpLink : undefined,
      });
    } else {
      if (!target.phone) return { sent: false };
      // Caption de WhatsApp ganha uma linha extra do bump automaticamente, mesmo se
      // o template do merchant não usar {{bump_link}} explicitamente — senão a
      // oferta se perde silenciosamente em templates antigos/sem edição.
      if (hasBump) {
        message = `${message}\n\n💡 *${bumpTitulo}* por apenas ${bumpValorText}!\n${bumpLink}`;
      }
      await sendWhatsappMessage(db, target.phone, message, liveCob);
    }

    if (liveCob.id !== cobranca.id) {
      await db.update(cobrancaRemindersSent)
        .set({ discountCobrancaId: liveCob.id })
        .where(eq(cobrancaRemindersSent.id, claim.id));
    }

    await logReminderSend(db, {
      userId: cobranca.userId,
      cobrancaId: originalCobrancaId,
      channel: config.channel as Channel,
      kind: 'reminder',
      stepNumber: config.stepNumber,
      success: true,
    });

    return { sent: true, newCobranca: liveCob.id !== cobranca.id ? liveCob : undefined };
  } catch (err) {
    console.error('[cobranca-reminders] falha ao enviar lembrete', originalCobrancaId, config.channel, config.stepNumber, err);
    await logReminderSend(db, {
      userId: cobranca.userId,
      cobrancaId: originalCobrancaId,
      channel: config.channel as Channel,
      kind: 'reminder',
      stepNumber: config.stepNumber,
      success: false,
      error: err instanceof Error ? err.message : String(err),
    });
    return { sent: false };
  }
}

// ---------------------------------------------------------------------------
// sendThankYouMessage
// ---------------------------------------------------------------------------

export async function sendThankYouMessage(db: DB, cobranca: Cobranca): Promise<void> {
  const target = await resolveReminderTarget(db, cobranca);
  if (!target) return;

  const configs = await db
    .select()
    .from(chargeMessageConfigs)
    .where(and(
      eq(chargeMessageConfigs.userId, cobranca.userId),
      eq(chargeMessageConfigs.kind, 'thank_you'),
      eq(chargeMessageConfigs.enabled, true),
    ));

  const valorFormatado = `R$ ${centsToReais(cobranca.valorBaseCents).toFixed(2).replace('.', ',')}`;

  for (const config of configs) {
    if (config.channel === 'email' && !target.email) continue;
    if (config.channel === 'whatsapp' && !target.phone) continue;

    // Claim atômico ANTES de enviar (mesmo motivo do sendReminder acima): evita
    // reenviar agradecimento se o processo falhar entre o envio e o registro.
    const [claim] = await db.insert(cobrancaRemindersSent).values({
      cobrancaId: cobranca.id,
      channel: config.channel as Channel,
      stepNumber: 0,
    }).onConflictDoNothing({
      target: [cobrancaRemindersSent.cobrancaId, cobrancaRemindersSent.channel, cobrancaRemindersSent.stepNumber],
    }).returning();
    if (!claim) continue;

    try {
      const link = await statusUrlFor(db, config.channel as Channel, cobranca);
      const message = interpolateTemplate(config.messageTemplate, {
        nome: target.merchantName,
        valor: valorFormatado,
        descricao: cobranca.descricao,
        link,
        desconto: '',
        codigo_pix: cobranca.qrCode ?? '',
      });

      if (config.channel === 'email') {
        const { sendCobrancaThankYouEmail } = await import('@/lib/email/send');
        await sendCobrancaThankYouEmail(target.email as string, {
          merchantName: target.merchantName,
          valorReais: valorFormatado,
          descricao: cobranca.descricao,
          bodyText: message,
        });
      } else {
        await sendWhatsappThankYou(db, target.phone as string, message, cobranca);
      }

      await logReminderSend(db, {
        userId: cobranca.userId,
        cobrancaId: cobranca.id,
        channel: config.channel as Channel,
        kind: 'thank_you',
        stepNumber: 0,
        success: true,
      });
    } catch (err) {
      console.error('[cobranca-reminders] falha ao enviar agradecimento', cobranca.id, config.channel, err);
      await logReminderSend(db, {
        userId: cobranca.userId,
        cobrancaId: cobranca.id,
        channel: config.channel as Channel,
        kind: 'thank_you',
        stepNumber: 0,
        success: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

async function sendWhatsappThankYou(db: DB, phone: string, caption: string, cob: Cobranca): Promise<void> {
  const { resolverSessaoEnvio } = await import('@/services/user-whatsapp');
  const { sessionId } = await resolverSessaoEnvio(db, cob.userId);
  const res = await fetch(`${process.env.WHATSAPP_SERVICE_URL}/send`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.WHATSAPP_SERVICE_API_KEY ?? '',
    },
    body: JSON.stringify({ sessionId, phone, caption }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
  }
}

// ---------------------------------------------------------------------------
// acceptOrderBump
// ---------------------------------------------------------------------------

export type AcceptBumpResult =
  | { ok: true; cobranca: Cobranca; channel: Channel; alreadyAccepted: boolean }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'not_pending'; cobranca: Cobranca; channel: Channel };

/** Aceite de order bump (GET público /cobranca-bump/<originalCobrancaId>/<configId>).
 *
 *  `originalCobrancaId` é SEMPRE a cobrança ORIGINAL da cadeia (mesma identidade
 *  canônica usada em `cobrancaRemindersSent`/`findDueReminders`), nunca a "viva" —
 *  a cobrança viva é resolvida aqui dentro via `resolveLiveCobranca`, igual
 *  `findDueReminders` faz. Usar a viva diretamente na URL seria ambíguo pra achar de
 *  volta a linha certa de `cobrancaRemindersSent` em cadeias de 2+ steps sem desconto
 *  em todo step (mesma classe de bug do marcador errado corrigida hoje em sendReminder).
 *
 *  Idempotente: a linha de `cobrancaRemindersSent` já claimada pro envio deste step
 *  (mesmo padrão de `sendReminder`) ganha `bumpCobrancaId` quando o bump é aceito;
 *  uma segunda visita ao link acha essa linha e devolve a MESMA cobrança-bump, sem
 *  criar outra. O UPDATE usa sempre o `id` próprio da linha claimada (nunca re-deriva
 *  de cobrancaId), mesmo cuidado documentado em sendReminder pro discountCobrancaId. */
export async function acceptOrderBump(
  db: DB,
  resolvePix: (wallet: WalletId) => Promise<PixProvider>,
  originalCobrancaId: string,
  configId: string,
): Promise<AcceptBumpResult> {
  const [config] = await db.select().from(chargeMessageConfigs).where(eq(chargeMessageConfigs.id, configId));
  if (!config || config.kind !== 'reminder' || !config.bumpTitle || !config.bumpAmountCents || config.bumpAmountCents <= 0) {
    return { ok: false, reason: 'not_found' };
  }

  const [original] = await db.select().from(cobrancas).where(eq(cobrancas.id, originalCobrancaId));
  if (!original) return { ok: false, reason: 'not_found' };

  const channel = config.channel as Channel;
  const sentRows = await db
    .select()
    .from(cobrancaRemindersSent)
    .where(and(eq(cobrancaRemindersSent.cobrancaId, originalCobrancaId), eq(cobrancaRemindersSent.channel, channel)));

  const sentRow = sentRows.find((r) => r.stepNumber === config.stepNumber);
  if (!sentRow) return { ok: false, reason: 'not_found' };

  // Aceite idempotente: já existe cobrança-bump pra esta linha — devolve ela direto,
  // sem criar outra nem tocar no banco de novo.
  if (sentRow.bumpCobrancaId) {
    const [existing] = await db.select().from(cobrancas).where(eq(cobrancas.id, sentRow.bumpCobrancaId));
    if (existing) return { ok: true, cobranca: existing, channel, alreadyAccepted: true };
  }

  const live = await resolveLiveCobranca(db, channel, original, sentRows);
  const isPending = live.status === 'pending' && live.expiresAt.getTime() > Date.now();
  if (!isPending) {
    return { ok: false, reason: 'not_pending', cobranca: live, channel };
  }

  const combinedCents = live.valorBaseCents + (config.bumpAmountCents as number);
  const descricaoParts = [live.descricao, config.bumpTitle].filter((v): v is string => !!v && v.trim().length > 0);
  const wallet = walletFromProvider(live.provider);
  const pix = await resolvePix(wallet);

  const newCob = await criarCobranca(db, pix, {
    userId: live.userId,
    valorCents: combinedCents,
    descricao: descricaoParts.length > 0 ? descricaoParts.join(' + ') : undefined,
    wallet,
    recipientEmail: live.recipientEmail ?? undefined,
    recipientPhone: live.recipientPhone ?? undefined,
    primaryColor: live.primaryColor ?? undefined,
    accentColor: live.accentColor ?? undefined,
    postbackUrl: `${process.env.APP_URL}/api/webhook/ggpix`,
  });

  await db.update(cobrancaRemindersSent)
    .set({ bumpCobrancaId: newCob.id })
    .where(eq(cobrancaRemindersSent.id, sentRow.id));

  return { ok: true, cobranca: newCob, channel, alreadyAccepted: false };
}
