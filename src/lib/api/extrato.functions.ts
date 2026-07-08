import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const listarTransacoesFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ busca: z.string().optional() }).optional())
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarTransacoes } = await import('@/services/extrato');
    const { toTxView } = await import('@/adapters/transacao');
    const r = await listarTransacoes(getDb(), context.userId, { busca: data?.busca });
    return r.items.map(toTxView);
  });

export const obterTransacaoFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterTransacao } = await import('@/services/extrato');
    const { toTxView } = await import('@/adapters/transacao');
    const t = await obterTransacao(getDb(), context.userId, data.id);
    return t ? toTxView(t) : null;
  });

export const reenviarWebhookFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { resendCashinWebhook } = await import('@/services/cobranca');
    await resendCashinWebhook(getDb(), context.userId, data.id);
    return { ok: true as const };
  });
