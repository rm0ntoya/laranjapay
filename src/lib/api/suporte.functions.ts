import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/server/authed-fn';

export const listarTicketsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarTickets } = await import('@/services/suporte');

    const db = getDb();
    const userId = context.userId;

    return listarTickets(db, userId);
  });

export const criarTicketFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    assunto: z.string().min(1),
    descricao: z.string().min(1),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarTicket } = await import('@/services/suporte');

    const db = getDb();
    const userId = context.userId;

    return criarTicket(db, userId, data);
  });
