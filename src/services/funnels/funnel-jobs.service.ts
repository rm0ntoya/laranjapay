// src/services/funnels/funnel-jobs.service.ts
import { and, eq, lte, inArray } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { funnelJobs, type FunnelJob } from '@/db/schema';
import { logEvent } from './funnel-events.service';

type FunnelJobKind = FunnelJob['kind'];

/** Agenda um job pendente do funil (upsell/downsell/lembrete/expiração). */
export async function scheduleJob(
  db: DB,
  input: {
    userId: string;
    funnelId: string;
    botId: string;
    contactId: string;
    saleId?: string | null;
    kind: FunnelJobKind;
    scheduledAt: Date;
    payload?: Record<string, unknown>;
  },
): Promise<FunnelJob> {
  const [job] = await db
    .insert(funnelJobs)
    .values({
      userId: input.userId,
      funnelId: input.funnelId,
      botId: input.botId,
      contactId: input.contactId,
      saleId: input.saleId ?? null,
      kind: input.kind,
      scheduledAt: input.scheduledAt,
      status: 'pending',
      payloadJson: input.payload ?? {},
    })
    .returning();
  return job;
}

/**
 * Cancela jobs `pending` de um contato cujo `kind` esteja em `kinds` (e `saleId` se dado).
 * Usado ao confirmar pagamento para cancelar downsell/upsell pendentes. Retorna a quantidade cancelada.
 */
export async function cancelJobs(
  db: DB,
  input: { contactId: string; kinds: FunnelJobKind[]; saleId?: string | null },
): Promise<number> {
  if (input.kinds.length === 0) return 0;
  const conds = [
    eq(funnelJobs.contactId, input.contactId),
    eq(funnelJobs.status, 'pending'),
    inArray(funnelJobs.kind, input.kinds),
  ];
  if (input.saleId) conds.push(eq(funnelJobs.saleId, input.saleId));

  const cancelled = await db
    .update(funnelJobs)
    .set({ status: 'cancelled', updatedAt: new Date() })
    .where(and(...conds))
    .returning({ id: funnelJobs.id });
  return cancelled.length;
}

/**
 * Processa jobs `pending` vencidos (scheduledAt <= now, limit 100).
 * Para cada job: claim atômico `pending→processing` (UPDATE ... WHERE status='pending' RETURNING);
 * se nenhuma linha casar, o job já foi reivindicado por outra corrida e é pulado.
 * Erro de um job é isolado (try/catch) para não bloquear o batch (head-of-line blocking) e o job vira 'failed'.
 */
export async function processDueJobs(
  db: DB,
  now: Date = new Date(),
): Promise<{ processed: number }> {
  const due = await db
    .select()
    .from(funnelJobs)
    .where(and(eq(funnelJobs.status, 'pending'), lte(funnelJobs.scheduledAt, now)))
    .limit(100);

  let processed = 0;
  for (const job of due) {
    // Claim atômico: só uma corrida consegue mudar pending→processing; as demais casam zero linhas.
    const [claimed] = await db
      .update(funnelJobs)
      .set({ status: 'processing', updatedAt: new Date() })
      .where(and(eq(funnelJobs.id, job.id), eq(funnelJobs.status, 'pending')))
      .returning();
    if (!claimed) continue; // já reivindicado/processado por outra corrida — pula.

    try {
      switch (claimed.kind) {
        case 'upsell':
          // TODO(task 3.4/3.5): enviar sequência de upsell (mensagem + mídia + botões) via telegram.
          await logEvent(db, {
            userId: claimed.userId,
            funnelId: claimed.funnelId,
            botId: claimed.botId,
            contactId: claimed.contactId,
            saleId: claimed.saleId,
            type: 'job.processed',
            payload: { kind: claimed.kind },
          });
          break;
        case 'downsell_general':
          // TODO(task 3.4/3.5): enviar downsell geral via telegram.
          await logEvent(db, {
            userId: claimed.userId,
            funnelId: claimed.funnelId,
            botId: claimed.botId,
            contactId: claimed.contactId,
            saleId: claimed.saleId,
            type: 'job.processed',
            payload: { kind: claimed.kind },
          });
          break;
        case 'downsell_pix':
          // TODO(task 3.4/3.5): enviar downsell de PIX abandonado via telegram.
          await logEvent(db, {
            userId: claimed.userId,
            funnelId: claimed.funnelId,
            botId: claimed.botId,
            contactId: claimed.contactId,
            saleId: claimed.saleId,
            type: 'job.processed',
            payload: { kind: claimed.kind },
          });
          break;
        case 'subscription_reminder':
          // TODO(task 4.x): delegar lembrete de assinatura ao funnel-subscription.service.
          await logEvent(db, {
            userId: claimed.userId,
            funnelId: claimed.funnelId,
            botId: claimed.botId,
            contactId: claimed.contactId,
            saleId: claimed.saleId,
            type: 'job.processed',
            payload: { kind: claimed.kind },
          });
          break;
        case 'expiration_action':
          // TODO(task 4.x): delegar ação de expiração ao funnel-subscription.service.
          await logEvent(db, {
            userId: claimed.userId,
            funnelId: claimed.funnelId,
            botId: claimed.botId,
            contactId: claimed.contactId,
            saleId: claimed.saleId,
            type: 'job.processed',
            payload: { kind: claimed.kind },
          });
          break;
      }
      await db
        .update(funnelJobs)
        .set({ status: 'done', updatedAt: new Date() })
        .where(eq(funnelJobs.id, claimed.id));
    } catch (e) {
      // Isola a falha do job (bot deletado, erro de Telegram API, etc.) para não bloquear o batch.
      console.error(`[funnel-jobs] erro ao processar job ${claimed.id}:`, e);
      await db
        .update(funnelJobs)
        .set({ status: 'failed', updatedAt: new Date() })
        .where(eq(funnelJobs.id, claimed.id));
    }
    processed++;
  }
  return { processed };
}
