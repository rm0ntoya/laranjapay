import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

async function audit(context: { adminUserId: string; ip: string; userAgent: string }, action: string, resource: string) {
  const { getDb } = await import('@/lib/server/db.server');
  const { adminAudit } = await import('@/services/admin/access');
  await adminAudit(getDb(), { actorUserId: context.adminUserId, action, resource, ip: context.ip, userAgent: context.userAgent, result: 'success' });
}

export const getTreasuryConfigFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const { getTreasury } = await import('@/lib/payments/instance');
  const treasury = await getTreasury();
  try {
    return await treasury.cryptoConfig();
  } catch {
    return null;
  }
});

export const getTreasuryWalletsFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const { getTreasury } = await import('@/lib/payments/instance');
  const treasury = await getTreasury();
  try {
    return await treasury.cryptoWallets();
  } catch {
    return [];
  }
});

export const quoteTreasuryFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .inputValidator(z.object({ amountBRLCents: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const { getTreasury } = await import('@/lib/payments/instance');
    const treasury = await getTreasury();
    return await treasury.cryptoQuote(data.amountBRLCents);
  });

export const criarTreasuryWithdrawFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    amountBRLCents: z.number().int().positive(),
    walletId: z.string().optional(),
    walletAddress: z.string().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getTreasury } = await import('@/lib/payments/instance');
    const treasury = await getTreasury();
    const { criarTreasuryWithdraw } = await import('@/services/treasury');
    const row = await criarTreasuryWithdraw(getDb(), treasury, {
      amountBRLCents: data.amountBRLCents,
      walletId: data.walletId,
      walletAddress: data.walletAddress,
      createdByUserId: context.adminUserId,
    });
    await audit(context, 'admin.treasury.withdraw', row.id);
    return row;
  });

export const refreshTreasuryWithdrawFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getTreasury } = await import('@/lib/payments/instance');
    const treasury = await getTreasury();
    const { refreshTreasuryWithdrawStatus } = await import('@/services/treasury');
    return await refreshTreasuryWithdrawStatus(getDb(), treasury, data.id);
  });

export const listTreasuryWithdrawalsFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { listTreasuryWithdrawals } = await import('@/services/treasury');
  return await listTreasuryWithdrawals(getDb(), 50);
});
