import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const schedule = z.object({ percentBps: z.number().int().min(0).max(9999), fixedCents: z.number().int().min(0) });
const config = z.object({ cashIn: schedule, cashOut: schedule, supplierCashIn: schedule, supplierCashOut: schedule });

async function audit(context: { adminUserId: string; ip: string; userAgent: string }, action: string, resource: string) {
  const { getDb } = await import('@/lib/server/db.server');
  const { adminAudit } = await import('@/services/admin/access');
  await adminAudit(getDb(), { actorUserId: context.adminUserId, action, resource, ip: context.ip, userAgent: context.userAgent, result: 'success' });
}

export const getTaxasFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { getGlobalFeeConfig, getWalletFeeConfig } = await import('@/services/fee');
  const db = getDb();
  const [global, onlyup, ggpix, asaas] = await Promise.all([
    getGlobalFeeConfig(db),
    getWalletFeeConfig(db, 'onlyup'),
    getWalletFeeConfig(db, 'ggpix'),
    getWalletFeeConfig(db, 'asaas'),
  ]);
  return { global, wallets: { onlyup, ggpix, asaas } };
});

export const setTaxaGlobalFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware]).inputValidator(config)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setGlobalFeeConfig } = await import('@/services/fee');
    await setGlobalFeeConfig(getDb(), data);
    await audit(context, 'admin.fees.global', 'global');
    return { ok: true as const };
  });

const patch = z.object({
  cashInPercentBps: z.number().int().min(0).max(9999).nullable().optional(),
  cashInFixedCents: z.number().int().min(0).nullable().optional(),
  cashOutPercentBps: z.number().int().min(0).max(9999).nullable().optional(),
  cashOutFixedCents: z.number().int().min(0).nullable().optional(),
  supplierCashInPercentBps: z.number().int().min(0).max(9999).nullable().optional(),
  supplierCashInFixedCents: z.number().int().min(0).nullable().optional(),
  supplierCashOutPercentBps: z.number().int().min(0).max(9999).nullable().optional(),
  supplierCashOutFixedCents: z.number().int().min(0).nullable().optional(),
});

const walletSchema = z.object({ userId: z.string().uuid(), wallet: z.enum(['onlyup', 'ggpix', 'asaas', 'efi']) });

export const getUserFeesFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).inputValidator(walletSchema)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getUserFees } = await import('@/services/fee');
    return getUserFees(getDb(), data.userId, data.wallet);
  });

export const setUserFeesFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware]).inputValidator(walletSchema.and(patch))
  .handler(async ({ context, data }) => {
    const { userId, wallet, ...rest } = data;
    const { getDb } = await import('@/lib/server/db.server');
    const { setUserFees } = await import('@/services/fee');
    await setUserFees(getDb(), userId, wallet, rest);
    await audit(context, 'admin.fees.user', `${userId}:${wallet}`);
    return { ok: true as const };
  });

export const clearUserFeesFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware]).inputValidator(walletSchema)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { clearUserFees } = await import('@/services/fee');
    await clearUserFees(getDb(), data.userId, data.wallet);
    await audit(context, 'admin.fees.user.clear', `${data.userId}:${data.wallet}`);
    return { ok: true as const };
  });

export const getWalletFeeConfigFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .inputValidator(z.object({ wallet: z.enum(['onlyup', 'ggpix', 'asaas', 'efi']) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getWalletFeeConfig, getGlobalFeeConfig } = await import('@/services/fee');
    const db = getDb();
    return (await getWalletFeeConfig(db, data.wallet)) ?? await getGlobalFeeConfig(db);
  });

export const setWalletFeeConfigFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ wallet: z.enum(['onlyup', 'ggpix', 'asaas', 'efi']) }).and(config))
  .handler(async ({ context, data }) => {
    const { wallet, ...cfg } = data;
    const { getDb } = await import('@/lib/server/db.server');
    const { setWalletFeeConfig } = await import('@/services/fee');
    await setWalletFeeConfig(getDb(), wallet, cfg);
    await audit(context, 'admin.fees.wallet', wallet);
    return { ok: true as const };
  });

export const getTempPixKeyFeeScheduleFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getTempPixKeyFeeSchedule } = await import('@/services/fee');
    return getTempPixKeyFeeSchedule(getDb());
  });

export const setTempPixKeyFeeScheduleFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(schedule)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setTempPixKeyFeeSchedule } = await import('@/services/fee');
    await setTempPixKeyFeeSchedule(getDb(), data);
    await audit(context, 'admin.fees.temp_pix_key', 'temp_pix_key');
    return { ok: true as const };
  });

export const getEfiPixKeyFeeScheduleFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getEfiPixKeyFeeSchedule } = await import('@/services/fee');
    return getEfiPixKeyFeeSchedule(getDb());
  });

export const setEfiPixKeyFeeScheduleFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(schedule)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setEfiPixKeyFeeSchedule } = await import('@/services/fee');
    await setEfiPixKeyFeeSchedule(getDb(), data);
    await audit(context, 'admin.fees.efi_temp_pix_key', 'efi_temp_pix_key');
    return { ok: true as const };
  });
