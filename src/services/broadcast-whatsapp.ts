// src/services/broadcast-whatsapp.ts
import { and, count, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import {
  whatsappBroadcasts,
  whatsappBroadcastRecipients,
  users,
  type WhatsappBroadcast,
} from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';
import { ADMIN_BROADCAST_SESSION_ID } from '@/services/admin-broadcast-whatsapp';

/** Quantos destinatários `pending` um tick do cron processa. Mantém cada invocação
 *  dentro do timeout de função da Vercel e limita a rajada de envios (risco de ban
 *  do WhatsApp) — ver Fluxo no plano (Plano 2b, Task 3). */
const DEFAULT_BATCH_SIZE = 20;
/** Pausa entre cada envio individual dentro de um lote, pelo mesmo motivo acima. */
const DEFAULT_SLEEP_MS = 2500;

function appUrl(): string {
  return process.env.APP_URL ?? 'https://www.laranja.site';
}

/** Mesma normalização usada em `services/cobranca.ts` (duplicada de propósito —
 *  arquivos de serviço/cron isolados não compartilham helpers privados entre si
 *  neste repo; ver comentário equivalente em cobranca.ts). */
function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.startsWith('55') ? digits : `55${digits}`;
}

/** Substitui `{nome}` pelo primeiro nome do destinatário (ou "cliente" se não
 *  cadastrado) e `{aleatorio}` por um hash curto gerado a cada chamada — evita que
 *  todos os destinatários recebam o texto byte-a-byte idêntico, padrão que
 *  provedores de mensageria tratam como spam/broadcast em massa suspeito. */
function interpolateCaption(template: string, fullName: string | null): string {
  const firstName = fullName?.trim().split(/\s+/)[0] || 'cliente';
  const randomHash = Math.random().toString(36).slice(2, 8);
  return template.replaceAll('{nome}', firstName).replaceAll('{aleatorio}', randomHash);
}

async function sendBroadcastMessage(phone: string, imageUrl: string, caption: string): Promise<void> {
  const res = await fetch(`${process.env.WHATSAPP_SERVICE_URL}/send`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.WHATSAPP_SERVICE_API_KEY ?? '',
    },
    body: JSON.stringify({ sessionId: ADMIN_BROADCAST_SESSION_ID, phone, imageUrl, caption }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`whatsapp service respondeu ${res.status}: ${body}`);
  }
}

// ---------------------------------------------------------------------------
// countEligibleWhatsappUsers
// ---------------------------------------------------------------------------

/** Filtro de elegibilidade compartilhado entre `countEligibleWhatsappUsers` e
 *  `criarBroadcastWhatsapp`: tem whatsapp cadastrado E não fez opt-out do canal
 *  (Task 5 — LGPD). */
const ELIGIBLE_WHATSAPP = and(isNotNull(users.whatsapp), eq(users.optedOutWhatsapp, false));

/** Quantos usuários seriam alvo de um broadcast agora — usado pra UI mostrar
 *  "Disparar pra N usuários" ANTES do admin confirmar a criação. */
export async function countEligibleWhatsappUsers(db: DB): Promise<number> {
  const [row] = await db.select({ c: count() }).from(users).where(ELIGIBLE_WHATSAPP);
  return row?.c ?? 0;
}

// ---------------------------------------------------------------------------
// criarBroadcastWhatsapp
// ---------------------------------------------------------------------------

export interface CriarBroadcastInput {
  adminId: string;
  imageAssetId: string;
  caption: string;
}

/** Cria a campanha + popula `whatsappBroadcastRecipients` com todo usuário
 *  elegível. NÃO envia nada — o envio é feito só pelo cron, em lotes (ver
 *  `processarLoteBroadcastWhatsapp`). Isso é intencional: nunca disparar em massa
 *  de forma síncrona dentro de uma request HTTP (risco de timeout + risco de ban
 *  por rajada). */
export async function criarBroadcastWhatsapp(db: DB, input: CriarBroadcastInput): Promise<WhatsappBroadcast> {
  const caption = input.caption.trim();
  if (!caption) throw new DomainError('legenda obrigatória', 'CAPTION_REQUIRED');

  // Mesmo filtro de countEligibleWhatsappUsers (inclui opt-out — Task 5).
  const eligible = await db.select({ id: users.id }).from(users).where(ELIGIBLE_WHATSAPP);
  if (eligible.length === 0) {
    throw new DomainError('nenhum usuário com WhatsApp cadastrado', 'NO_RECIPIENTS');
  }

  const [broadcast] = await db.insert(whatsappBroadcasts).values({
    adminId: input.adminId,
    imageAssetId: input.imageAssetId,
    caption,
    totalTargets: eligible.length,
  }).returning();

  await db.insert(whatsappBroadcastRecipients).values(
    eligible.map((u) => ({ broadcastId: broadcast.id, userId: u.id })),
  );

  return broadcast;
}

// ---------------------------------------------------------------------------
// processarLoteBroadcastWhatsapp
// ---------------------------------------------------------------------------

export interface ProcessarLoteOpts {
  batchSize?: number;
  /** Pausa (ms) entre envios individuais dentro do lote. Testes passam um valor
   *  pequeno pra não deixar a suíte lenta — produção usa o default de ~2.5s. */
  sleepMs?: number;
}

export interface ProcessarLoteResult {
  broadcastId: string;
  processed: number;
  sent: number;
  failed: number;
  remainingPending: number;
  status: string;
}

/** Processa um único lote (`pending` → `sent`/`failed`) de um broadcast. Chamado
 *  pelo cron a cada tick — nunca processa o broadcast inteiro de uma vez. Quando
 *  não sobra nenhum `pending` no fim deste lote, marca `status = 'done'` e grava
 *  `finishedAt`. */
export async function processarLoteBroadcastWhatsapp(
  db: DB,
  broadcastId: string,
  opts: ProcessarLoteOpts = {},
): Promise<ProcessarLoteResult> {
  const batchSize = opts.batchSize ?? DEFAULT_BATCH_SIZE;
  const sleepMs = opts.sleepMs ?? DEFAULT_SLEEP_MS;

  const [broadcast] = await db.select().from(whatsappBroadcasts).where(eq(whatsappBroadcasts.id, broadcastId));
  if (!broadcast) throw new NotFoundError('broadcast não encontrado');

  if (broadcast.status === 'done' || broadcast.status === 'cancelled') {
    return {
      broadcastId, processed: 0, sent: 0, failed: 0,
      remainingPending: 0, status: broadcast.status,
    };
  }

  const batch = await db
    .select({ id: whatsappBroadcastRecipients.id, whatsapp: users.whatsapp, fullName: users.fullName })
    .from(whatsappBroadcastRecipients)
    .innerJoin(users, eq(users.id, whatsappBroadcastRecipients.userId))
    .where(and(
      eq(whatsappBroadcastRecipients.broadcastId, broadcastId),
      eq(whatsappBroadcastRecipients.status, 'pending'),
    ))
    .limit(batchSize);

  const imageUrl = `${appUrl()}/api/link-asset/${broadcast.imageAssetId}`;

  let sent = 0;
  let failed = 0;
  for (let i = 0; i < batch.length; i++) {
    const recipient = batch[i];
    try {
      if (!recipient.whatsapp) throw new Error('usuário sem whatsapp cadastrado');
      const caption = interpolateCaption(broadcast.caption, recipient.fullName);
      await sendBroadcastMessage(normalizePhone(recipient.whatsapp), imageUrl, caption);
      await db.update(whatsappBroadcastRecipients)
        .set({ status: 'sent', sentAt: new Date(), error: null })
        .where(eq(whatsappBroadcastRecipients.id, recipient.id));
      sent += 1;
    } catch (e) {
      await db.update(whatsappBroadcastRecipients)
        .set({ status: 'failed', error: e instanceof Error ? e.message : String(e) })
        .where(eq(whatsappBroadcastRecipients.id, recipient.id));
      failed += 1;
    }

    // Throttle entre envios (não depois do último, pra não atrasar o fim do tick à toa).
    if (i < batch.length - 1 && sleepMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, sleepMs));
    }
  }

  const [{ pendingCount }] = await db
    .select({ pendingCount: count() })
    .from(whatsappBroadcastRecipients)
    .where(and(
      eq(whatsappBroadcastRecipients.broadcastId, broadcastId),
      eq(whatsappBroadcastRecipients.status, 'pending'),
    ));

  const done = pendingCount === 0;
  await db.update(whatsappBroadcasts).set({
    sentCount: sql`${whatsappBroadcasts.sentCount} + ${sent}`,
    failedCount: sql`${whatsappBroadcasts.failedCount} + ${failed}`,
    status: done ? 'done' : 'sending',
    finishedAt: done ? new Date() : null,
  }).where(eq(whatsappBroadcasts.id, broadcastId));

  return {
    broadcastId,
    processed: batch.length,
    sent,
    failed,
    remainingPending: pendingCount,
    status: done ? 'done' : 'sending',
  };
}

// ---------------------------------------------------------------------------
// consultas de apoio (UI + cron)
// ---------------------------------------------------------------------------

export async function getBroadcastWhatsapp(db: DB, id: string): Promise<WhatsappBroadcast | null> {
  const [row] = await db.select().from(whatsappBroadcasts).where(eq(whatsappBroadcasts.id, id));
  return row ?? null;
}

export async function listBroadcastsWhatsapp(db: DB, limit = 20): Promise<WhatsappBroadcast[]> {
  return db.select().from(whatsappBroadcasts).orderBy(desc(whatsappBroadcasts.createdAt)).limit(limit);
}

/** Próximo broadcast ativo (mais antigo primeiro) a ser processado por um tick do
 *  cron. Só um por tick — se houver vários `queued`/`sending` simultâneos, os
 *  demais esperam a vez em ticks seguintes (mesmo raciocínio de lote pequeno). */
export async function findNextActiveBroadcast(db: DB): Promise<WhatsappBroadcast | null> {
  const [row] = await db
    .select()
    .from(whatsappBroadcasts)
    .where(inArray(whatsappBroadcasts.status, ['queued', 'sending']))
    .orderBy(whatsappBroadcasts.createdAt)
    .limit(1);
  return row ?? null;
}
