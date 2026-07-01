import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const requestEmailCodeFn = createServerFn({ method: 'POST' }).handler(async () => {
  const { requireUserId } = await import('@/lib/session');
  const userId = await requireUserId();
  const { getDb } = await import('@/lib/server/db.server');
  const { getRequestHeaders } = await import('@tanstack/react-start/server');
  const { checkRateLimit, clientIpFrom } = await import('@/lib/server/rate-limit');
  const { DomainError } = await import('@/lib/errors');
  const ip = clientIpFrom(getRequestHeaders());
  if (!checkRateLimit(`email-code:${ip}`, { limit: 5, windowMs: 60_000 })) {
    throw new DomainError('Muitas tentativas, aguarde um instante.', 'RATE_LIMITED');
  }
  const db = getDb();
  const { requestEmailCode } = await import('@/services/verification');
  const { users } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) throw new DomainError('Usuário não encontrado', 'NOT_FOUND');
  const { code } = await requestEmailCode(db, userId);
  try {
    const { sendVerificationEmail } = await import('@/lib/email/send');
    await sendVerificationEmail(u.email, code);
  } catch (err) {
    console.error('[email] falha ao enviar verificação', String(err));
  }
  return { ok: true as const };
});

export const confirmEmailCodeFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ code: z.string().length(6) }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { confirmEmailCode } = await import('@/services/verification');
    return confirmEmailCode(getDb(), userId, data.code);
  });

export const getVerificationStatusFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getUserId } = await import('@/lib/session');
  const userId = await getUserId();
  if (!userId) return { emailVerified: false, kycApproved: false, loggedIn: false, email: null as string | null };
  const { getDb } = await import('@/lib/server/db.server');
  const { users } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');
  const { isKycEnabled } = await import('@/services/platform-settings');
  const db = getDb();
  const [[u], kycEnabled] = await Promise.all([
    db.select({ ev: users.emailVerified, kyc: users.kycStatus, email: users.email }).from(users).where(eq(users.id, userId)),
    isKycEnabled(db),
  ]);
  return { emailVerified: !!u?.ev, kycApproved: !kycEnabled || u?.kyc === 'approved', loggedIn: true, email: u?.email ?? null };
});

export const requestPasswordResetFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ email: z.string().email() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getRequestHeaders } = await import('@tanstack/react-start/server');
    const { checkRateLimit, clientIpFrom } = await import('@/lib/server/rate-limit');
    const ip = clientIpFrom(getRequestHeaders());
    if (checkRateLimit(`pwd-reset:${ip}`, { limit: 5, windowMs: 60_000 })) {
      const { requestPasswordReset } = await import('@/services/verification');
      const { code } = await requestPasswordReset(getDb(), data.email);
      if (code) {
        try {
          const { sendPasswordResetEmail } = await import('@/lib/email/send');
          await sendPasswordResetEmail(data.email, code);
        } catch (err) {
          console.error('[email] falha ao enviar reset', String(err));
        }
      }
    }
    return { ok: true as const }; // sempre genérico (anti-enumeração)
  });

export const confirmPasswordResetFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ email: z.string().email(), code: z.string().length(6), newPassword: z.string().min(8) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { confirmPasswordReset } = await import('@/services/verification');
    return confirmPasswordReset(getDb(), data.email, data.code, data.newPassword);
  });

export const changePasswordFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ current: z.string().min(1), newPassword: z.string().min(8) }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const { verifyPassword, hashPassword } = await import('@/services/auth');
    const { DomainError } = await import('@/lib/errors');
    const db = getDb();
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    if (!u || !(await verifyPassword(u.passwordHash, data.current))) {
      throw new DomainError('Senha atual incorreta.', 'INVALID_PASSWORD');
    }
    await db.update(users).set({ passwordHash: await hashPassword(data.newPassword) }).where(eq(users.id, userId));
    return { ok: true as const };
  });
