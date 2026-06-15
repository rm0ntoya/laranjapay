import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/server/authed-fn';

export const criarCobrancaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ valorReais: z.number().positive(), descricao: z.string().max(140).optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { criarCobranca } = await import('@/services/cobranca');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');

    const cob = await criarCobranca(getDb(), bspay, {
      userId: context.userId,
      valorCents: reaisToCents(data.valorReais),
      descricao: data.descricao,
      postbackUrl: `${process.env.APP_URL}/api/webhook/bspay`,
    });

    return { id: cob.id, qrCode: cob.qrCode, valor: centsToReais(cob.valorBaseCents) };
  });
