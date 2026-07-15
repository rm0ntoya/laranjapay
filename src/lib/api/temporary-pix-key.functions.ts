import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';
import { TEMP_PIX_KEY_CONFIG, isTempPixKeyEnvEnabled } from '@/config/temporary-pix-key';

function shapeSession(s: { id: string; expiresAt: Date }, key: { pixKey: string | null; status: string }) {
  const expiresInSeconds = Math.max(0, Math.round((s.expiresAt.getTime() - Date.now()) / 1000));
  return {
    id: s.id, key: key.pixKey, status: key.status,
    expiresAt: s.expiresAt.toISOString(), expiresInSeconds,
  };
}

export const criarChaveTemporariaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    if (!isTempPixKeyEnvEnabled()) {
      const { DomainError } = await import('@/lib/errors');
      throw new DomainError('A chave Pix temporária está temporariamente indisponível.', 'TEMP_PIX_KEY_DISABLED');
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { assertTempPixKeyEnabled } = await import('@/services/platform-settings');
    const { assertVerified } = await import('@/services/verification');
    const { reserveTemporaryPixKey } = await import('@/services/temporary-pix-key-session');
    const db = getDb();

    await assertVerified(db, context.userId);
    await assertTempPixKeyEnabled(db);

    const { session, key } = await reserveTemporaryPixKey(db, context.userId, TEMP_PIX_KEY_CONFIG.ttlSeconds);
    return shapeSession(session, key);
  });

export const getChaveTemporariaAtualFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCurrentTemporaryPixSession } = await import('@/services/temporary-pix-key-session');
    const current = await getCurrentTemporaryPixSession(getDb(), context.userId);
    if (!current) return null;
    return shapeSession(current.session, current.key);
  });

export const encerrarChaveTemporariaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ sessionId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { closeTemporaryPixSession } = await import('@/services/temporary-pix-key-session');
    const r = await closeTemporaryPixSession(getDb(), { sessionId: data.sessionId, userId: context.userId, reason: 'USER_REQUESTED' });
    return r;
  });
