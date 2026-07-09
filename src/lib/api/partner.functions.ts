import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';
import { authMiddleware } from '@/lib/auth-middleware';

/** Status do flag de parceiro do usuário logado (usado pelos shells para exibir/ocultar o menu). */
export const getPartnerStatusFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const [u] = await getDb().select({ enabled: users.partnerEnabled }).from(users).where(eq(users.id, context.userId));
    return { enabled: u?.enabled ?? false };
  });

export const setPartnerEnabledFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ userId: z.string().uuid(), enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await db.update(users).set({ partnerEnabled: data.enabled }).where(eq(users.id, data.userId));
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: data.enabled ? 'admin.user.partner.enable' : 'admin.user.partner.disable',
      resource: data.userId, ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return { ok: true as const };
  });

/** Valida o token de um link de setup de conta criada via parceiro (pública, rate-limited). */
export const validateSetupTokenFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ token: z.string().min(32).max(128) }))
  .handler(async ({ data }) => {
    const { getRequestHeaders } = await import('@tanstack/react-start/server');
    const { checkRateLimit, clientIpFrom } = await import('@/lib/server/rate-limit');
    const { DomainError } = await import('@/lib/errors');
    const ip = clientIpFrom(getRequestHeaders());
    if (!checkRateLimit(`setup-validate:${ip}`, { limit: 20, windowMs: 60_000 })) {
      throw new DomainError('muitas tentativas, tente novamente em instantes', 'RATE_LIMITED');
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { validateSetupToken } = await import('@/services/partner-accounts');
    const info = await validateSetupToken(getDb(), data.token);
    return { email: info.email, fullName: info.fullName };
  });

/** Consome o token de setup, define a senha real e cria a sessão (auto-login para o wizard). */
export const completeSetupFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ token: z.string().min(32).max(128), password: z.string().min(8) }))
  .handler(async ({ data }) => {
    const { getRequestHeaders } = await import('@tanstack/react-start/server');
    const { checkRateLimit, clientIpFrom } = await import('@/lib/server/rate-limit');
    const { DomainError } = await import('@/lib/errors');
    const ip = clientIpFrom(getRequestHeaders());
    if (!checkRateLimit(`setup-complete:${ip}`, { limit: 10, windowMs: 60_000 })) {
      throw new DomainError('muitas tentativas, tente novamente em instantes', 'RATE_LIMITED');
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { completeAccountSetup } = await import('@/services/partner-accounts');
    const { setSession } = await import('@/lib/session');
    const { userId } = await completeAccountSetup(getDb(), data.token, data.password);
    await setSession(userId); // auto-login: o wizard segue autenticado pros próximos passos
    return { ok: true as const };
  });
