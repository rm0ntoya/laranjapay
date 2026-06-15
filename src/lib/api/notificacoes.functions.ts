import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/server/authed-fn';

const MINUTO_MS = 60 * 1000;
const HORA_MS = 60 * MINUTO_MS;
const DIA_MS = 24 * HORA_MS;

/** Formata a diferença entre `data` e agora como string relativa em pt-BR (ex.: "agora", "há 5 min", "ontem"). */
export function tempoRelativo(data: Date, agora: Date = new Date()): string {
  const diffMs = agora.getTime() - data.getTime();

  if (diffMs < MINUTO_MS) return 'agora';
  if (diffMs < HORA_MS) return `há ${Math.floor(diffMs / MINUTO_MS)} min`;
  if (diffMs < DIA_MS) return `há ${Math.floor(diffMs / HORA_MS)} h`;
  if (diffMs < 2 * DIA_MS) return 'ontem';
  return `há ${Math.floor(diffMs / DIA_MS)} d`;
}

function toView(n: { id: string; titulo: string; mensagem: string; lida: boolean; createdAt: Date }) {
  return {
    id: n.id,
    titulo: n.titulo,
    mensagem: n.mensagem,
    tempo: tempoRelativo(n.createdAt),
    lida: n.lida,
  };
}

export const listarNotificacoesFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarNotificacoes } = await import('@/services/notificacoes');

    const db = getDb();
    const userId = context.userId;

    const notificacoes = await listarNotificacoes(db, userId);

    return notificacoes.map(toView);
  });

export const contarNaoLidasFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { contarNaoLidas } = await import('@/services/notificacoes');

    const db = getDb();
    const userId = context.userId;

    const count = await contarNaoLidas(db, userId);

    return { count };
  });

export const marcarLidaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    id: z.string(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { marcarComoLida } = await import('@/services/notificacoes');

    const db = getDb();
    const userId = context.userId;

    const notificacao = await marcarComoLida(db, userId, data.id);

    return toView(notificacao);
  });
