import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const definirPinFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    pin: z.string().regex(/^\d{6}$/),
    // chave atual: obrigatória quando já existe um PIN (troca). Opcional no primeiro cadastro.
    pinAtual: z.string().regex(/^\d{6}$/).optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { changeSecurityKey } = await import('@/services/security-key');
    // SEGURANÇA: troca de PIN exige a chave atual (validada no service) quando já existe uma.
    await changeSecurityKey(getDb(), context.userId, { pin: data.pin, pinAtual: data.pinAtual });
    return { ok: true as const };
  });

export const statusSegurancaFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { assertKycApproved } = await import('@/services/gating');
    const { eq } = await import('drizzle-orm');
    const { securityKeys } = await import('@/db/schema');

    const db = getDb();
    const userId = context.userId;

    let docOk = false;
    try {
      await assertKycApproved(db, userId);
      docOk = true;
    } catch {
      docOk = false;
    }

    const { users } = await import('@/db/schema');
    const [userRow] = await db.select({ kycStatus: users.kycStatus, avatarAssetId: users.avatarAssetId, fullName: users.fullName }).from(users).where(eq(users.id, userId));
    const kycStatus = userRow?.kycStatus ?? null;

    const [row] = await db.select({ userId: securityKeys.userId })
      .from(securityKeys)
      .where(eq(securityKeys.userId, userId));
    const pinOk = !!row;

    return { docOk, pinOk, twoFaOk: false as const, kycStatus, avatarAssetId: userRow?.avatarAssetId ?? null, fullName: userRow?.fullName ?? null };
  });

export const atualizarPerfilFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    avatarAssetId: z.string().uuid().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { eq } = await import('drizzle-orm');
    const { users } = await import('@/db/schema');
    const db = getDb();
    await db.update(users)
      .set({ ...(data.avatarAssetId ? { avatarAssetId: data.avatarAssetId } : {}) })
      .where(eq(users.id, context.userId));
    return { ok: true };
  });
