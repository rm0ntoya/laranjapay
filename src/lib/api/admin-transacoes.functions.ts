import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const filtros = z.object({
  userId: z.string().uuid().optional(),
  direcao: z.enum(['cash_in', 'cash_out']).optional(),
  estado: z.enum(['pending_payment', 'processing', 'confirmed', 'completed', 'failed', 'rejected', 'expired']).optional(),
  provider: z.string().optional(),
  de: z.string().optional(),
  ate: z.string().optional(),
  busca: z.string().optional(),
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
});

export const listarTransacoesAdminFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .inputValidator(filtros)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarTransacoesAdmin } = await import('@/services/admin/transacoes');
    return listarTransacoesAdmin(getDb(), data);
  });

export const obterTransacaoAdminFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterTransacaoAdmin } = await import('@/services/admin/transacoes');
    return obterTransacaoAdmin(getDb(), data.id);
  });

/** Consulta ao vivo no provedor (OnlyUp/GGPix) pra revelar quem de fato pagou — não depende do que foi salvo no webhook. */
export const consultarPagadorFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterTransacaoAdmin } = await import('@/services/admin/transacoes');
    const { DomainError } = await import('@/lib/errors');
    const tx = await obterTransacaoAdmin(getDb(), data.id);
    if (!tx) throw new DomainError('transação não encontrada', 'NOT_FOUND');
    if (!tx.providerRef) throw new DomainError('transação sem referência no provedor', 'NO_PROVIDER_REF');
    const { getPixProvider } = await import('@/lib/payments/instance');
    const { walletFromProvider } = await import('@/lib/payments/types');
    const provider = await getPixProvider(walletFromProvider(tx.provider));
    const detail = await provider.getTransaction(tx.providerRef);
    return { counterparty: detail.counterparty, status: detail.status, paidAt: detail.paidAt, endToEndId: detail.endToEndId };
  });
