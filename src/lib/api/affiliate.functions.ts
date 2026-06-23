import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const getMeuAfiliadoFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAfiliadoByUser } = await import('@/services/affiliate');
    const { saldoDisponivelAjustado } = await import('@/services/affiliate-withdrawal');
    const { feeConfig } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');

    const db = getDb();
    const afiliado = await getAfiliadoByUser(db, context.userId);
    if (!afiliado) return null;

    const saldoDisponivelCents = await saldoDisponivelAjustado(db, afiliado.id);
    const [config] = await db.select({ withdrawalMinCents: feeConfig.withdrawalMinCents })
      .from(feeConfig).where(eq(feeConfig.id, 'global'));

    return {
      code: afiliado.code,
      status: afiliado.status,
      commissionRateBps: afiliado.commissionRateBps,
      debtCents: afiliado.debtCents,
      saldoDisponivelCents,
      withdrawalMinCents: config?.withdrawalMinCents ?? 5000,
      demoBalanceCents: afiliado.demoBalanceCents,
      canWithdrawDemoBalance: afiliado.canWithdrawDemoBalance,
    };
  });

export const listarMinhasTransacoesDemoFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAfiliadoByUser } = await import('@/services/affiliate');
    const { listarTransacoesDemo } = await import('@/services/affiliate-demo');
    const db = getDb();
    const afiliado = await getAfiliadoByUser(db, context.userId);
    if (!afiliado || !afiliado.canWithdrawDemoBalance) return [];
    return await listarTransacoesDemo(db, afiliado.id);
  });

export const listarMinhasComissoesFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAfiliadoByUser, listarComissoes } = await import('@/services/affiliate');
    const db = getDb();
    const afiliado = await getAfiliadoByUser(db, context.userId);
    if (!afiliado) return [];
    return await listarComissoes(db, afiliado.id);
  });

export const listarMeusSaquesFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAfiliadoByUser } = await import('@/services/affiliate');
    const { listarSaquesPorAfiliado } = await import('@/services/affiliate-withdrawal');
    const db = getDb();
    const afiliado = await getAfiliadoByUser(db, context.userId);
    if (!afiliado) return [];
    return await listarSaquesPorAfiliado(db, afiliado.id);
  });

export const solicitarSaqueFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    amountCents: z.number().int().positive(),
    pixKey: z.string().min(1).max(140),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAfiliadoByUser } = await import('@/services/affiliate');
    const { solicitarSaque } = await import('@/services/affiliate-withdrawal');
    const { feeConfig } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const { NotFoundError } = await import('@/lib/errors');

    const db = getDb();
    const afiliado = await getAfiliadoByUser(db, context.userId);
    if (!afiliado) throw new NotFoundError('você ainda não é afiliado');

    const [config] = await db.select({ withdrawalMinCents: feeConfig.withdrawalMinCents })
      .from(feeConfig).where(eq(feeConfig.id, 'global'));

    return await solicitarSaque(db, {
      affiliateId: afiliado.id,
      amountCents: data.amountCents,
      pixKey: data.pixKey,
      withdrawalMinCents: config?.withdrawalMinCents ?? 5000,
    });
  });
