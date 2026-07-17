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

/** "Tentar novamente": reenvia cash-out que falhou com o mesmo destino e valores.
 *  Trava anti-duplicata + audit no service (retryEnvioAdmin). idempotencyKey vem do
 *  cliente (uma por clique) — duplo-submit do mesmo clique vira no-op. */
export const adminRetryEnvioFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ transacaoId: z.string().uuid(), idempotencyKey: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const db = getDb();
    const { transacoes } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const [orig] = await db.select({ provider: transacoes.provider }).from(transacoes).where(eq(transacoes.id, data.transacaoId));
    const { DomainError } = await import('@/lib/errors');
    if (!orig) throw new DomainError('transação não encontrada', 'NOT_FOUND');
    const { getPixProvider } = await import('@/lib/payments/instance');
    const { walletFromProvider } = await import('@/lib/payments/types');
    const pix = await getPixProvider(walletFromProvider(orig.provider));
    const { retryEnvioAdmin } = await import('@/services/envio');
    const r = await retryEnvioAdmin(db, pix, {
      transacaoId: data.transacaoId,
      adminUserId: context.adminUserId,
      idempotencyKey: data.idempotencyKey,
    });
    const { centsToReais } = await import('@/adapters/money');
    return { transacaoId: r.transacaoId, status: r.status, valor: centsToReais(r.amountCents) };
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
    try {
      const detail = await provider.getTransaction(tx.providerRef);
      return { counterparty: detail.counterparty, status: detail.status, paidAt: detail.paidAt, endToEndId: detail.endToEndId };
    } catch (err) {
      // Efí (chave temporária) não expõe consulta de transação — cash-in chega só via
      // webhook, sem endpoint de "buscar depois". Erro claro em vez de 500 cru pro admin.
      if (err instanceof DomainError) {
        throw new DomainError('Esta carteira não suporta consulta ao vivo de pagador.', 'PROVIDER_QUERY_NOT_SUPPORTED');
      }
      throw err;
    }
  });
