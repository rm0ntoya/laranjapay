import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const criarCobrancaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    valorReais: z.number().positive(),
    descricao: z.string().max(140).optional(),
    payerName: z.string().max(140).optional(),
    payerDocument: z.string().max(20).optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { pix } = await import('@/lib/payments/instance');
    const { criarCobranca } = await import('@/services/cobranca');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const { assertVerified } = await import('@/services/verification');
    await assertVerified(getDb(), context.userId);

    const cob = await criarCobranca(getDb(), pix, {
      userId: context.userId,
      valorCents: reaisToCents(data.valorReais),
      descricao: data.descricao,
      payerName: data.payerName,
      payerDocument: data.payerDocument,
      postbackUrl: `${process.env.APP_URL}/api/webhook/ggpix`,
    });

    return { id: cob.id, qrCode: cob.qrCode, valor: centsToReais(cob.valorBaseCents) };
  });

/** Status atual de uma cobrança do próprio usuário (para polling de confirmação). */
export const getCobrancaStatusFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCobranca } = await import('@/services/cobranca');
    const cob = await getCobranca(getDb(), { id: data.id, userId: context.userId });
    return { status: cob?.status ?? 'not_found' };
  });

/** DEV-only: simula o webhook PAID da própria cobrança para exercitar o fluxo de
 *  confirmação REAL (dedupe idempotente + crédito no ledger). Bloqueado em produção —
 *  em produção a confirmação só vem do webhook real da BSPay. */
export const simularPagamentoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    if (process.env.NODE_ENV === 'production') throw new Error('indisponível em produção');
    const { getDb } = await import('@/lib/server/db.server');
    const { getCobranca, processCobrancaWebhook } = await import('@/services/cobranca');
    const db = getDb();
    const cob = await getCobranca(db, { id: data.id, userId: context.userId });
    if (!cob) throw new Error('cobrança não encontrada');
    await processCobrancaWebhook(db, {
      providerEventId: `sim-${cob.id}`,
      externalId: cob.id,
      status: 'PAID',
      contraparte: 'Pagador (simulado)',
    });
    return { ok: true as const };
  });
