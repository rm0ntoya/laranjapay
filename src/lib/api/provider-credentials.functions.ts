import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const providerSchema = z.enum(['asaas', 'ggpix', 'didit', 'imgbb', 'efi', 'onlyup']);

export const getProviderCredentialsFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listCredentials } = await import('@/services/provider-credentials');
    const db = getDb();
    const [asaas, ggpix, didit, imgbb, efi, onlyup] = await Promise.all([
      listCredentials(db, 'asaas'),
      listCredentials(db, 'ggpix'),
      listCredentials(db, 'didit'),
      listCredentials(db, 'imgbb'),
      listCredentials(db, 'efi'),
      listCredentials(db, 'onlyup'),
    ]);
    return { asaas, ggpix, didit, imgbb, efi, onlyup };
  });

export const setProviderCredentialFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    provider: providerSchema,
    keyName: z.string().min(1),
    value: z.string().min(1),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setCredential } = await import('@/services/provider-credentials');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setCredential(db, data.provider, data.keyName, data.value, context.adminUserId);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.provider_credentials.set',
      resource: `${data.provider}.${data.keyName}`,
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });

export const clearProviderCredentialFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    provider: providerSchema,
    keyName: z.string().min(1),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { clearCredential } = await import('@/services/provider-credentials');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await clearCredential(db, data.provider, data.keyName);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.provider_credentials.clear',
      resource: `${data.provider}.${data.keyName}`,
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });
