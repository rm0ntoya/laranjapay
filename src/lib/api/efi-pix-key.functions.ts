import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';
import { EFI_PIX_KEY_CONFIG, isEfiPixKeyEnvEnabled } from '@/config/efi-pix-key';

function shapeSession(s: { id: string; expiresAt: Date }, key: { providerKeyId: string | null; status: string }) {
  const expiresInSeconds = Math.max(0, Math.round((s.expiresAt.getTime() - Date.now()) / 1000));
  return {
    id: s.id, key: key.providerKeyId, status: key.status,
    expiresAt: s.expiresAt.toISOString(), expiresInSeconds,
  };
}

/** Espelha criarChaveTemporariaFn (Asaas), sistema Efí paralelo. Kill switch de deploy
 *  (isEfiPixKeyEnvEnabled) checado ANTES de qualquer import/chamada de serviço — nenhuma
 *  chamada à Efí acontece se o toggle estiver desligado. */
export const criarChaveEfiFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    if (!isEfiPixKeyEnvEnabled()) {
      const { DomainError } = await import('@/lib/errors');
      throw new DomainError('A chave Pix temporária via Efí está temporariamente indisponível.', 'EFI_PIX_KEY_DISABLED');
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { assertEfiPixKeyEnabled } = await import('@/services/platform-settings');
    const { assertVerified } = await import('@/services/verification');
    const { reserveEfiPixKey } = await import('@/services/efi-pix-key-session');
    const db = getDb();

    await assertVerified(db, context.userId);
    await assertEfiPixKeyEnabled(db);

    const { session, key } = await reserveEfiPixKey(db, context.userId, EFI_PIX_KEY_CONFIG.ttlSeconds);
    return shapeSession(session, key);
  });

export const getChaveEfiAtualFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCurrentEfiPixKeySession } = await import('@/services/efi-pix-key-session');
    const current = await getCurrentEfiPixKeySession(getDb(), context.userId);
    if (!current) return null;
    return shapeSession(current.session, current.key);
  });

/** Encerramento antecipado — userId vem do authMiddleware (nunca do client), garantindo
 *  que só o dono da sessão consiga encerrá-la (closeEfiPixKeySession já valida o par
 *  sessionId+userId na query). */
export const encerrarChaveEfiFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ sessionId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { closeEfiPixKeySession } = await import('@/services/efi-pix-key-session');
    const r = await closeEfiPixKeySession(getDb(), { sessionId: data.sessionId, userId: context.userId, reason: 'USER_REQUESTED' });
    return r;
  });
