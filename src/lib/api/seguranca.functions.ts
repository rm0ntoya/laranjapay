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
    const [userRow] = await db.select({
      kycStatus: users.kycStatus,
      avatarAssetId: users.avatarAssetId,
      fullName: users.fullName,
      whatsapp: users.whatsapp,
      optedOutWhatsapp: users.optedOutWhatsapp,
      optedOutEmail: users.optedOutEmail,
    }).from(users).where(eq(users.id, userId));
    const kycStatus = userRow?.kycStatus ?? null;

    const [row] = await db.select({ userId: securityKeys.userId })
      .from(securityKeys)
      .where(eq(securityKeys.userId, userId));
    const pinOk = !!row;

    const { computeReceberComunicados } = await import('@/services/broadcast-optout');
    const receberComunicados = computeReceberComunicados(
      userRow?.optedOutWhatsapp ?? false,
      userRow?.optedOutEmail ?? false,
    );

    return {
      docOk, pinOk, twoFaOk: false as const, kycStatus,
      avatarAssetId: userRow?.avatarAssetId ?? null,
      fullName: userRow?.fullName ?? null,
      whatsapp: userRow?.whatsapp ?? null,
      receberComunicados,
    };
  });

export const atualizarPerfilFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    avatarAssetId: z.string().uuid().optional(),
    whatsapp: z.string().max(30).optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { atualizarPerfil } = await import('@/services/profile');
    await atualizarPerfil(getDb(), context.userId, {
      avatarAssetId: data.avatarAssetId,
      whatsapp: data.whatsapp,
    });
    return { ok: true };
  });

/** Toggle único "receber comunicados da LaranjaPay" (Task 5 — LGPD). Liga/desliga
 *  os dois canais de broadcast juntos (whatsapp + email) — ver setBroadcastOptOut. */
export const atualizarComunicadosFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ receberComunicados: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setBroadcastOptOut } = await import('@/services/broadcast-optout');
    await setBroadcastOptOut(getDb(), context.userId, !data.receberComunicados);
    return { ok: true as const };
  });
