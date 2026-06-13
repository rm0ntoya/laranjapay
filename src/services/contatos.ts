import { and, eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { contatos, type Contato } from '@/src/db/schema';
import { DomainError, NotFoundError } from '@/src/lib/errors';

const PIX_KEY_TYPES = new Set(['cpf', 'cnpj', 'email', 'phone', 'random']);

export interface SalvarContatoInput {
  nome: string;
  pixKey: string;
  pixKeyType: 'cpf' | 'cnpj' | 'email' | 'phone' | 'random';
  banco: string | null;
}

/** Lista os contatos do usuário, ordenados por nome. */
export async function listarContatos(db: DB, userId: string): Promise<Contato[]> {
  return db.select().from(contatos).where(eq(contatos.userId, userId)).orderBy(contatos.nome);
}

/** Cria um contato; se já existir um contato com a mesma pixKey para o usuário, atualiza nome/pixKeyType/banco (mescla). */
export async function salvarContato(db: DB, userId: string, input: SalvarContatoInput): Promise<Contato> {
  const nome = input.nome.trim();
  const pixKey = input.pixKey.trim();
  if (!nome) throw new DomainError('nome é obrigatório', 'INVALID_NOME');
  if (!pixKey) throw new DomainError('chave PIX é obrigatória', 'INVALID_PIX_KEY');
  if (!PIX_KEY_TYPES.has(input.pixKeyType)) throw new DomainError('tipo de chave PIX inválido', 'INVALID_PIX_KEY_TYPE');

  const [row] = await db.insert(contatos)
    .values({ userId, nome, pixKey, pixKeyType: input.pixKeyType, banco: input.banco })
    .onConflictDoUpdate({
      target: [contatos.userId, contatos.pixKey],
      set: { nome, pixKeyType: input.pixKeyType, banco: input.banco },
    })
    .returning();
  return row;
}

/** Atualiza nome/banco de um contato do usuário. Lança NotFoundError se o contato não existir ou não pertencer ao usuário. */
export async function atualizarContato(db: DB, userId: string, id: string, input: { nome?: string; banco?: string | null }): Promise<Contato> {
  const set: Partial<typeof contatos.$inferInsert> = {};
  if (input.nome !== undefined) {
    const nome = input.nome.trim();
    if (!nome) throw new DomainError('nome é obrigatório', 'INVALID_NOME');
    set.nome = nome;
  }
  if (input.banco !== undefined) set.banco = input.banco;

  const [row] = await db.update(contatos).set(set)
    .where(and(eq(contatos.id, id), eq(contatos.userId, userId)))
    .returning();
  if (!row) throw new NotFoundError('contato não encontrado');
  return row;
}

/** Exclui um contato do usuário. Lança NotFoundError se o contato não existir ou não pertencer ao usuário. */
export async function excluirContato(db: DB, userId: string, id: string): Promise<void> {
  const [row] = await db.delete(contatos)
    .where(and(eq(contatos.id, id), eq(contatos.userId, userId)))
    .returning({ id: contatos.id });
  if (!row) throw new NotFoundError('contato não encontrado');
}
