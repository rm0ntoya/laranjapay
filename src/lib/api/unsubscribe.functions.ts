// src/lib/api/unsubscribe.functions.ts
//
// Server function pública (SEM authMiddleware) por trás da rota
// `/unsubscribe/:token` — link do rodapé de todo email de broadcast (Plano 2b,
// Task 5 — LGPD). Não exige login: o token HMAC já autentica o pedido (ver
// src/lib/unsubscribe-token.ts). Idempotente por natureza (unsubscribeEmail é um
// UPDATE), então visitar o link mais de uma vez nunca gera erro.
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const unsubscribeEmailFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ token: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { verifyUnsubscribeToken } = await import('@/lib/unsubscribe-token');
    const userId = verifyUnsubscribeToken(data.token);
    if (!userId) {
      return { status: 'invalid' as const };
    }

    const { getDb } = await import('@/lib/server/db.server');
    const { unsubscribeEmail } = await import('@/services/broadcast-optout');
    await unsubscribeEmail(getDb(), userId);

    return { status: 'ok' as const };
  });
