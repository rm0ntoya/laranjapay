import { eq, and } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { webPushSubscriptions } from '@/db/schema';

export interface WebPushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Registra (ou atualiza) uma assinatura de Web Push pro usuário. Upsert por
 *  `endpoint` — reinstalar o PWA ou reconceder permissão no mesmo aparelho reaproveita
 *  a linha em vez de duplicar (mesmo raciocínio de `registerPushToken` pro Expo). */
export async function saveSubscription(db: DB, userId: string, sub: WebPushSubscriptionInput): Promise<void> {
  await db
    .insert(webPushSubscriptions)
    .values({ userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth })
    .onConflictDoUpdate({
      target: webPushSubscriptions.endpoint,
      set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    });
}

/** Remove uma assinatura do usuário (ex.: usuário desativou notificações no navegador). */
export async function removeSubscription(db: DB, userId: string, endpoint: string): Promise<void> {
  await db
    .delete(webPushSubscriptions)
    .where(and(eq(webPushSubscriptions.userId, userId), eq(webPushSubscriptions.endpoint, endpoint)));
}

function getVapidDetails() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? 'mailto:suporte@laranja.site';
  if (!publicKey || !privateKey) return null;
  return { subject, publicKey, privateKey };
}

/** Dispara uma push notification pra TODOS os aparelhos com Web Push registrados do
 *  usuário (protocolo Web Push padrão — cobre PWA instalado no iOS/Android/desktop).
 *  Best-effort: chamadores nos pontos de confirmação de pagamento envolvem esta função
 *  em try/catch pra garantir que uma falha (subscription expirada, VAPID ausente, rede)
 *  NUNCA derruba o fluxo de pagamento. Limpeza automática: quando o provedor responde
 *  404 ou 410 (subscription expirada/revogada — contrato do protocolo Web Push, RFC
 *  8030), a linha correspondente é deletada da tabela. */
export async function sendWebPushToUser(
  db: DB,
  userId: string,
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<void> {
  const vapid = getVapidDetails();
  if (!vapid) {
    console.warn('[web-push] VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY ausentes — envio pulado');
    return;
  }

  const subs = await db.select().from(webPushSubscriptions).where(eq(webPushSubscriptions.userId, userId));
  if (subs.length === 0) return;

  const webpush = (await import('web-push')).default;
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const payload = JSON.stringify({ title, body, ...(data ? { data } : {}) });

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload,
      );
    } catch (err) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await db.delete(webPushSubscriptions).where(eq(webPushSubscriptions.endpoint, sub.endpoint));
      } else {
        console.error('[web-push] falha ao enviar', { endpoint: sub.endpoint, erro: String(err) });
      }
    }
  }
}
