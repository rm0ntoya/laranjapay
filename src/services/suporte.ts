import { eq, desc } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { tickets, type Ticket } from '@/src/db/schema';
import { DomainError } from '@/src/lib/errors';

export interface CriarTicketInput {
  assunto: string;
  descricao: string;
}

/** Lista os tickets do usuário, mais recentes primeiro. */
export async function listarTickets(db: DB, userId: string): Promise<Ticket[]> {
  return db.select().from(tickets).where(eq(tickets.userId, userId)).orderBy(desc(tickets.createdAt));
}

/** Abre um novo ticket de suporte para o usuário, com status inicial 'aberto'. */
export async function criarTicket(db: DB, userId: string, input: CriarTicketInput): Promise<Ticket> {
  const assunto = input.assunto.trim();
  const descricao = input.descricao.trim();
  if (!assunto) throw new DomainError('assunto é obrigatório', 'INVALID_ASSUNTO');
  if (!descricao) throw new DomainError('descrição é obrigatória', 'INVALID_DESCRICAO');

  const [row] = await db.insert(tickets).values({ userId, assunto, descricao }).returning();
  return row;
}
