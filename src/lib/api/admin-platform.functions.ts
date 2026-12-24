import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

export const getPlatformSettingsFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { isKycEnabled, getWalletSettings, isTempPixKeyEnabled, isAsaasSandboxEnabled, isEfiSandboxEnabled, isEfiPixKeyEnabled, isMaintenanceMode, getLovableSettings } = await import('@/services/platform-settings');
  const db = getDb();
  return {
    kycEnabled: await isKycEnabled(db),
    wallets: await getWalletSettings(db),
    tempPixKeyEnabled: await isTempPixKeyEnabled(db),
    asaasSandboxEnabled: await isAsaasSandboxEnabled(db),
    efiSandboxEnabled: await isEfiSandboxEnabled(db),
    efiPixKeyEnabled: await isEfiPixKeyEnabled(db),
    maintenanceMode: await isMaintenanceMode(db),
    lovable: await getLovableSettings(db),
  };
});

/** PÚBLICO (sem middleware admin): consultado pelo gate global em __root.tsx a cada
 *  navegação. Retorna se o modo manutenção está ligado e o papel do visitante atual —
 *  admin bypassa a tela para conseguir desligar o modo. */
export const getMaintenanceStatusFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { isMaintenanceMode } = await import('@/services/platform-settings');
  const { getUserId } = await import('@/lib/session');
  const { getAdminRole } = await import('@/services/admin/access');
  const db = getDb();
  const maintenance = await isMaintenanceMode(db);
  if (!maintenance) return { maintenance: false, role: null as 'user' | 'admin' | null };
  const userId = (await getUserId()) ?? null;
  const role = userId ? await getAdminRole(db, userId) : null;
  return { maintenance: true, role };
});

export const setMaintenanceModeFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setMaintenanceMode } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setMaintenanceMode(db, data.enabled);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: data.enabled ? 'admin.platform.maintenance_enable' : 'admin.platform.maintenance_disable',
      resource: 'global',
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });

export const setKycEnabledFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setKycEnabled } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setKycEnabled(db, data.enabled);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: data.enabled ? 'admin.platform.kyc_enable' : 'admin.platform.kyc_disable',
      resource: 'global',
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });

export const setWalletSettingsFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    onlyupEnabled: z.boolean().optional(),
    ggpixEnabled: z.boolean().optional(),
    asaasEnabled: z.boolean().optional(),
    asaasClienteFixoEnabled: z.boolean().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setWalletSettings } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setWalletSettings(db, data);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.platform.wallet_settings',
      resource: JSON.stringify(data),
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });

export const setTempPixKeyEnabledFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setTempPixKeyEnabled } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setTempPixKeyEnabled(db, data.enabled);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.platform.temp_pix_key_enabled',
      resource: JSON.stringify(data),
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });

export const setEfiPixKeyEnabledFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setEfiPixKeyEnabled } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setEfiPixKeyEnabled(db, data.enabled);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: data.enabled ? 'admin.platform.efi_pix_key_enable' : 'admin.platform.efi_pix_key_disable',
      resource: 'global',
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });

export const setAsaasSandboxEnabledFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setAsaasSandboxEnabled } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setAsaasSandboxEnabled(db, data.enabled);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.platform.asaas_sandbox_enabled',
      resource: JSON.stringify(data),
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });

export const setEfiSandboxEnabledFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setEfiSandboxEnabled } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setEfiSandboxEnabled(db, data.enabled);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.platform.efi_sandbox_enabled',
      resource: JSON.stringify(data),
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });

/** Comunicado único (email + notificação in-app) sobre fim do KYC obrigatório, taxa fixa de R$0,50 e premiação. */
export const sendKycFeeAnnouncementFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { criarNotificacao } = await import('@/services/notificacoes');
    const { sendKycFeeAnnouncementEmail } = await import('@/lib/email/send');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();

    const rows = await db.select({ id: users.id, email: users.email, fullName: users.fullName }).from(users);

    let sent = 0;
    let failed = 0;
    for (const u of rows) {
      const name = u.fullName?.trim() || 'tudo bem por aí';
      try {
        await sendKycFeeAnnouncementEmail(u.email, name);
        await criarNotificacao(db, u.id, {
          tipo: 'anuncio',
          titulo: 'Sem verificação de documentos + taxa única de R$ 0,50',
          mensagem: 'Sua conta agora é aprovada automaticamente, sem envio de documentos. A taxa por transação passou a ser fixa em R$ 0,50, para qualquer valor. Os 5 primeiros a movimentar R$ 1.000 na plataforma ganham uma pulseira + garrafa LaranjaPay exclusivas.',
        });
        sent++;
      } catch (err) {
        console.error('[admin.announcement] falha para', u.email, String(err));
        failed++;
      }
    }

    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.platform.kyc_fee_announcement',
      resource: `sent=${sent},failed=${failed}`,
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { sent, failed, total: rows.length };
  });

export const setLovableSettingsFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    feeBps: z.number().int().min(0).max(10000).optional(),
    extensionUrl: z.string().max(500).optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setLovableSettings } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setLovableSettings(db, data);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.platform.lovable_settings',
      resource: 'global',
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });
