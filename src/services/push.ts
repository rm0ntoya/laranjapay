import { eq, and, inArray } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { userPushTokens } from '@/db/schema';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

/** Registra (ou atualiza) um Expo push token pro usuário. Upsert por `expoToken` — o
 *  mesmo token nunca deveria pertencer a duas linhas (reinstalar o app ou logar com
 *  outro usuário no mesmo aparelho reaproveita a linha em vez de duplicar). */
export async function registerPushToken(
  db: DB,
  userId: string,
  expoToken: string,
  deviceInfo?: string,
): Promise<void> {
  await db
    .insert(userPushTokens)
    .values({ userId, expoToken, deviceInfo })
    .onConflictDoUpdate({
      target: userPushTokens.expoToken,
      set: { userId, deviceInfo },
    });
}

/** Remove um push token do usuário (ex.: logout, app desinstalado detectado no client). */
export async function removePushToken(db: DB, userId: string, expoToken: string): Promise<void> {
  await db
    .delete(userPushTokens)
    .where(and(eq(userPushTokens.userId, userId), eq(userPushTokens.expoToken, expoToken)));
}

/** Formato (reduzido, só o que usamos) da resposta de POST /--/api/v2/push/send da Expo:
 *  https://docs.expo.dev/push-notifications/sending-notifications/#push-tickets
 *  Um "ticket" por mensagem enviada, na mesma ordem em que foram enviadas. */
interface ExpoPushTicket {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

/** Dispara uma push notification pra TODOS os aparelhos registrados do usuário via
 *  Expo Push API. Best-effort: chamadores nos pontos de confirmação de pagamento
 *  envolvem esta função em try/catch pra garantir que uma falha de push (rede, Expo
 *  fora do ar, etc.) NUNCA derruba o fluxo de pagamento.
 *  Limpeza automática: quando a Expo responde um ticket de erro `DeviceNotRegistered`
 *  pra um token, a linha correspondente é deletada da tabela (token morto — app
 *  desinstalado ou permissão de notificação revogada). */
export async function sendPushToUser(
  db: DB,
  userId: string,
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<void> {
  const tokens = await db.select().from(userPushTokens).where(eq(userPushTokens.userId, userId));
  if (tokens.length === 0) return;

  const messages = tokens.map((t) => ({
    to: t.expoToken,
    title,
    body,
    ...(data ? { data } : {}),
    sound: 'default' as const,
  }));

  const res = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(messages),
  });
  if (!res.ok) return; // best-effort — não lança; chamador também não deve travar o fluxo

  const json: unknown = await res.json().catch(() => null);
  const tickets: ExpoPushTicket[] = (json as { data?: ExpoPushTicket[] } | null)?.data ?? [];

  const deadTokens = tickets
    .map((ticket, i) => (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? tokens[i]?.expoToken : null))
    .filter((t): t is string => !!t);

  if (deadTokens.length > 0) {
    await db.delete(userPushTokens).where(inArray(userPushTokens.expoToken, deadTokens));
  }
}
