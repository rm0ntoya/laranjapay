import { and, eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { transacoes, type Transacao } from '@/src/db/schema';
import { ForbiddenError } from '@/src/lib/errors';

/** Busca uma transação SOMENTE se pertencer ao userId da sessão. Recurso de outro dono ou
 *  inexistente => ForbiddenError (resposta indistinguível, evita oráculo de existência). */
export async function getOwnedTransacao(db: DB, userId: string, transacaoId: string): Promise<Transacao> {
  const [t] = await db.select().from(transacoes)
    .where(and(eq(transacoes.id, transacaoId), eq(transacoes.userId, userId)));
  if (!t) throw new ForbiddenError();
  return t;
}
