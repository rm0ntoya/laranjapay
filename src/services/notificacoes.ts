import { and, eq, desc, count } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { AnyDb } from '@/services/ledger';
import { notificacoes, type Notificacao } from '@/db/schema';
import { NotFoundError } from '@/lib/errors';

export interface CriarNotificacaoInput {
  tipo: string;
  titulo: string;
  mensagem: string;
}

/** Cria uma notificação para o usuário. Usado internamente por outros services após eventos relevantes. */
export async function criarNotificacao(db: AnyDb, userId: string, input: CriarNotificacaoInput): Promise<Notificacao> {
  const [row] = await db.insert(notificacoes)
    .values({ userId, tipo: input.tipo, titulo: input.titulo, mensagem: input.mensagem })
    .returning();
  return row;
}

/** Notificação in-app + push nativo + web push, na mesma chamada — o trio que o Pix já
 *  fazia à mão em cobranca.ts e no webhook-handler.
 *
 *  Best-effort por design: é sempre chamada depois de o dinheiro já ter sido movimentado, e
 *  falha de push (token expirado, VAPID, rede) nunca pode derrubar o webhook ou o cron que a
 *  invocou. Passe um `db` de verdade, não uma transação: isto faz I/O externo. */
export async function notificarEPush(
  db: DB, userId: string, input: CriarNotificacaoInput,
): Promise<void> {
  try {
    await criarNotificacao(db, userId, input);
  } catch (e) {
    console.error('[notificarEPush] criarNotificacao falhou', e);
  }
  try {
    const { sendPushToUser } = await import('@/services/push');
    await sendPushToUser(db, userId, input.titulo, input.mensagem);
  } catch (e) {
    console.error('[notificarEPush] push nativo falhou', e);
  }
  try {
    const { sendWebPushToUser } = await import('@/services/web-push');
    await sendWebPushToUser(db, userId, input.titulo, input.mensagem);
  } catch (e) {
    console.error('[notificarEPush] web push falhou', e);
  }
}

/** Lista as notificações do usuário, mais recentes primeiro. */
export async function listarNotificacoes(db: DB, userId: string): Promise<Notificacao[]> {
  return db.select().from(notificacoes).where(eq(notificacoes.userId, userId)).orderBy(desc(notificacoes.createdAt));
}

/** Conta as notificações não lidas do usuário. */
export async function contarNaoLidas(db: DB, userId: string): Promise<number> {
  const [row] = await db.select({ total: count() }).from(notificacoes)
    .where(and(eq(notificacoes.userId, userId), eq(notificacoes.lida, false)));
  return row.total;
}

/** Marca uma notificação como lida. Lança NotFoundError se não existir ou não pertencer ao usuário. */
export async function marcarComoLida(db: DB, userId: string, id: string): Promise<Notificacao> {
  const [row] = await db.update(notificacoes).set({ lida: true })
    .where(and(eq(notificacoes.id, id), eq(notificacoes.userId, userId)))
    .returning();
  if (!row) throw new NotFoundError('notificação não encontrada');
  return row;
}
