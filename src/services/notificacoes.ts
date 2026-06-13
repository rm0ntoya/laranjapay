import { and, eq, desc, count } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import type { AnyDb } from '@/src/services/ledger';
import { notificacoes, type Notificacao } from '@/src/db/schema';
import { NotFoundError } from '@/src/lib/errors';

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
