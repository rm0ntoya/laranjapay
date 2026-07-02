// src/services/broadcast-email.ts
import { and, count, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import {
  emailBroadcasts,
  emailBroadcastRecipients,
  users,
  type EmailBroadcast,
} from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';

/** Quantos destinatários `pending` um tick do cron processa. Email é mais tolerante
 *  a rajada que WhatsApp (não há risco de ban de número), mas ainda processamos em
 *  lotes pra não estourar o timeout de função da Vercel numa campanha grande — ver
 *  Fluxo no plano (Plano 2b, Task 4: "mesmo cuidado, mais frouxo"). */
const DEFAULT_BATCH_SIZE = 50;
/** Pausa entre cada envio individual dentro de um lote. Bem menor que a da Task 3
 *  (WhatsApp) — provedores SMTP em geral toleram rajadas maiores que o WhatsApp Web. */
const DEFAULT_SLEEP_MS = 100;

function appUrl(): string {
  return process.env.APP_URL ?? 'https://www.laranja.site';
}

// ---------------------------------------------------------------------------
// injectUnsubscribeFooter / previewBroadcastEmail
// ---------------------------------------------------------------------------

const FOOTER_STYLE = 'margin-top:32px;padding-top:16px;border-top:1px solid #ECECEE;' +
  'font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#6B7280;text-align:center;';

/** Injeta o rodapé com link de descadastro no HTML do admin. Isto NÃO é opcional —
 *  todo email de broadcast passa por aqui antes de sair, mesmo que o admin não tenha
 *  colocado nenhum lugar pro link no HTML original (ver Plano 2b, Task 4).
 *
 *  `unsubscribeUrl` é um parâmetro provisório: a Task 5 deste plano ainda não existe
 *  (token HMAC de descadastro + rota `/unsubscribe/:token`), então por enquanto
 *  linkamos pra um placeholder óbvio. Quando a Task 5 existir, o cron passa a gerar
 *  o token real por destinatário e passar aqui — esta função não precisa mudar de
 *  formato, só o valor recebido. */
export function injectUnsubscribeFooter(html: string, unsubscribeUrl?: string): string {
  // TODO(Task 5): trocar pelo link real assinado (HMAC determinístico por usuário),
  // gerado por destinatário. Por enquanto é só um placeholder óbvio.
  const url = unsubscribeUrl ?? `${appUrl()}/unsubscribe/PLACEHOLDER`;
  const footer = `<div style="${FOOTER_STYLE}">` +
    `Você recebeu este email porque há uma conta LaranjaPay associada a este endereço. ` +
    `<a href="${url}" style="color:#6B7280;text-decoration:underline;">Descadastrar destes emails</a>` +
    `</div>`;

  // Se o HTML tiver </body>, injeta o rodapé antes dele (fica dentro do corpo
  // visível). Senão, só concatena no final — cobre o caso do admin colar um HTML
  // "cru", sem estrutura de documento completa.
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${footer}</body>`);
  }
  return `${html}${footer}`;
}

/** Renderiza o HTML final (com rodapé injetado) SEM mandar nada e SEM tocar no
 *  banco — usado pelo endpoint de preview pra alimentar o `<iframe sandbox>` da UI
 *  do admin enquanto ele edita o HTML/CSS do disparo. */
export function previewBroadcastEmail(htmlBody: string): string {
  return injectUnsubscribeFooter(htmlBody);
}

// ---------------------------------------------------------------------------
// countEligibleEmailUsers
// ---------------------------------------------------------------------------

/** Quantos usuários seriam alvo de um broadcast de email agora — usado pra UI
 *  mostrar "Disparar pra N usuários" ANTES do admin confirmar a criação.
 *
 *  `email` é NOT NULL/UNIQUE em `users` (ver schema), então hoje isto é
 *  efetivamente "todo mundo". O filtro `isNotNull` fica aqui de propósito, mesmo
 *  redundante, pro mesmo motivo do `countEligibleWhatsappUsers`: quando a Task 5
 *  adicionar opt-out de email, vira
 *  `and(isNotNull(users.email), eq(users.optedOutEmail, false))`. */
export async function countEligibleEmailUsers(db: DB): Promise<number> {
  const [row] = await db.select({ c: count() }).from(users).where(isNotNull(users.email));
  return row?.c ?? 0;
}

// ---------------------------------------------------------------------------
// criarBroadcastEmail
// ---------------------------------------------------------------------------

export interface CriarBroadcastEmailInput {
  adminId: string;
  subject: string;
  htmlBody: string;
}

/** Cria a campanha + popula `emailBroadcastRecipients` com todo usuário elegível.
 *  NÃO envia nada — o envio é feito só pelo cron, em lotes (ver
 *  `processarLoteBroadcastEmail`). Mesma razão da Task 3: nunca disparar em massa de
 *  forma síncrona dentro de uma request HTTP (risco de timeout). */
export async function criarBroadcastEmail(db: DB, input: CriarBroadcastEmailInput): Promise<EmailBroadcast> {
  const subject = input.subject.trim();
  if (!subject) throw new DomainError('assunto obrigatório', 'SUBJECT_REQUIRED');
  const htmlBody = input.htmlBody.trim();
  if (!htmlBody) throw new DomainError('HTML do email obrigatório', 'HTML_BODY_REQUIRED');

  // Mesmo filtro de countEligibleEmailUsers — ver comentário lá sobre opt-out (Task 5).
  const eligible = await db.select({ id: users.id }).from(users).where(isNotNull(users.email));
  if (eligible.length === 0) {
    throw new DomainError('nenhum usuário elegível encontrado', 'NO_RECIPIENTS');
  }

  const [broadcast] = await db.insert(emailBroadcasts).values({
    adminId: input.adminId,
    subject,
    htmlBody,
    totalTargets: eligible.length,
  }).returning();

  await db.insert(emailBroadcastRecipients).values(
    eligible.map((u) => ({ broadcastId: broadcast.id, userId: u.id })),
  );

  return broadcast;
}

// ---------------------------------------------------------------------------
// processarLoteBroadcastEmail
// ---------------------------------------------------------------------------

export interface ProcessarLoteEmailOpts {
  batchSize?: number;
  /** Pausa (ms) entre envios individuais dentro do lote. Testes passam um valor
   *  pequeno pra não deixar a suíte lenta — produção usa o default de ~100ms. */
  sleepMs?: number;
}

export interface ProcessarLoteEmailResult {
  broadcastId: string;
  processed: number;
  sent: number;
  failed: number;
  remainingPending: number;
  status: string;
}

/** Processa um único lote (`pending` → `sent`/`failed`) de um broadcast de email.
 *  Chamado pelo cron a cada tick — nunca processa o broadcast inteiro de uma vez.
 *  Quando não sobra nenhum `pending` no fim deste lote, marca `status = 'done'` e
 *  grava `finishedAt`. Injeta o rodapé de descadastro (placeholder, ver
 *  `injectUnsubscribeFooter`) em cada email antes de enviar — nunca manda o HTML cru
 *  do admin sem passar por ali. */
export async function processarLoteBroadcastEmail(
  db: DB,
  broadcastId: string,
  opts: ProcessarLoteEmailOpts = {},
): Promise<ProcessarLoteEmailResult> {
  const batchSize = opts.batchSize ?? DEFAULT_BATCH_SIZE;
  const sleepMs = opts.sleepMs ?? DEFAULT_SLEEP_MS;

  const [broadcast] = await db.select().from(emailBroadcasts).where(eq(emailBroadcasts.id, broadcastId));
  if (!broadcast) throw new NotFoundError('broadcast não encontrado');

  if (broadcast.status === 'done' || broadcast.status === 'cancelled') {
    return {
      broadcastId, processed: 0, sent: 0, failed: 0,
      remainingPending: 0, status: broadcast.status,
    };
  }

  const batch = await db
    .select({ id: emailBroadcastRecipients.id, userId: emailBroadcastRecipients.userId, email: users.email })
    .from(emailBroadcastRecipients)
    .innerJoin(users, eq(users.id, emailBroadcastRecipients.userId))
    .where(and(
      eq(emailBroadcastRecipients.broadcastId, broadcastId),
      eq(emailBroadcastRecipients.status, 'pending'),
    ))
    .limit(batchSize);

  const { sendBroadcastEmail } = await import('@/lib/email/send');

  let sent = 0;
  let failed = 0;
  for (let i = 0; i < batch.length; i++) {
    const recipient = batch[i];
    try {
      if (!recipient.email) throw new Error('usuário sem email cadastrado');
      // TODO(Task 5): trocar pelo token real assinado por destinatário.
      const unsubscribeUrl = `${appUrl()}/unsubscribe/PLACEHOLDER-${recipient.userId}`;
      const html = injectUnsubscribeFooter(broadcast.htmlBody, unsubscribeUrl);
      await sendBroadcastEmail(recipient.email, broadcast.subject, html);
      await db.update(emailBroadcastRecipients)
        .set({ status: 'sent', sentAt: new Date(), error: null })
        .where(eq(emailBroadcastRecipients.id, recipient.id));
      sent += 1;
    } catch (e) {
      await db.update(emailBroadcastRecipients)
        .set({ status: 'failed', error: e instanceof Error ? e.message : String(e) })
        .where(eq(emailBroadcastRecipients.id, recipient.id));
      failed += 1;
    }

    // Throttle entre envios (não depois do último, pra não atrasar o fim do tick à toa).
    if (i < batch.length - 1 && sleepMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, sleepMs));
    }
  }

  const [{ pendingCount }] = await db
    .select({ pendingCount: count() })
    .from(emailBroadcastRecipients)
    .where(and(
      eq(emailBroadcastRecipients.broadcastId, broadcastId),
      eq(emailBroadcastRecipients.status, 'pending'),
    ));

  const done = pendingCount === 0;
  await db.update(emailBroadcasts).set({
    sentCount: sql`${emailBroadcasts.sentCount} + ${sent}`,
    failedCount: sql`${emailBroadcasts.failedCount} + ${failed}`,
    status: done ? 'done' : 'sending',
    finishedAt: done ? new Date() : null,
  }).where(eq(emailBroadcasts.id, broadcastId));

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

export async function getBroadcastEmail(db: DB, id: string): Promise<EmailBroadcast | null> {
  const [row] = await db.select().from(emailBroadcasts).where(eq(emailBroadcasts.id, id));
  return row ?? null;
}

export async function listBroadcastsEmail(db: DB, limit = 20): Promise<EmailBroadcast[]> {
  return db.select().from(emailBroadcasts).orderBy(desc(emailBroadcasts.createdAt)).limit(limit);
}

/** Próximo broadcast de email ativo (mais antigo primeiro) a ser processado por um
 *  tick do cron. Só um por tick — mesmo raciocínio da Task 3. */
export async function findNextActiveEmailBroadcast(db: DB): Promise<EmailBroadcast | null> {
  const [row] = await db
    .select()
    .from(emailBroadcasts)
    .where(inArray(emailBroadcasts.status, ['queued', 'sending']))
    .orderBy(emailBroadcasts.createdAt)
    .limit(1);
  return row ?? null;
}
