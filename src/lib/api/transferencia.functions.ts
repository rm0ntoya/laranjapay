import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const resolveUsernameFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ username: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { buscarPorUsername } = await import('@/services/username');
    const db = getDb();
    const found = await buscarPorUsername(db, data.username);
    if (!found || found.id === context.userId) return null;
    return { id: found.id, username: found.username, nome: found.nome, iniciais: found.iniciais };
  });

/** Saldo da carteira que a transferência interna efetivamente debita (onlyup — ver
 *  services/transferencia-interna.ts). Só leitura, puramente informativo para a UI;
 *  a validação real de saldo continua 100% no handler de criarTransferenciaInternaFn. */
export const saldoTransferenciaFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getSaldoPorCarteira } = await import('@/services/ledger');
    const { centsToReais } = await import('@/adapters/money');
    const saldo = await getSaldoPorCarteira(getDb(), context.userId);
    return { onlyupReais: centsToReais(saldo.onlyup) };
  });

/** Últimos destinatários de transferências P2P do usuário, pra reselecionar sem digitar
 *  o username de novo. Só leitura (agregação de `transacoes` já existentes). */
export const recentesTransferenciaFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarDestinatariosRecentes } = await import('@/services/transferencia-interna');
    return listarDestinatariosRecentes(getDb(), context.userId);
  });

export const criarTransferenciaInternaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    toUserId: z.string().uuid(),
    toUsername: z.string().min(1),
    valorReais: z.number().positive(),
    securityKey: z.string().length(6),
    totpToken: z.string().min(6).max(12).optional(),
    idempotencyKey: z.string().uuid(),
  }))
  .handler(async ({ data, context }) => {
    const { checkRateLimit } = await import('@/lib/server/rate-limit');
    const { DomainError } = await import('@/lib/errors');

    if (!checkRateLimit(`transferencia:${context.userId}`, { limit: 10, windowMs: 60_000 })) {
      throw new DomainError('muitas tentativas, tente novamente em instantes', 'RATE_LIMITED');
    }

    const { getDb } = await import('@/lib/server/db.server');
    const { verifySecurityKey } = await import('@/services/security-key');
    const { transferirInterno } = await import('@/services/transferencia-interna');
    const { assertKycApproved } = await import('@/services/gating');
    const { buscarPorUsername } = await import('@/services/username');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');

    const db = getDb();

    await assertKycApproved(db, context.userId);

    const ok = await verifySecurityKey(db, context.userId, data.securityKey);
    if (!ok) {
      const { SecurityKeyError } = await import('@/lib/errors');
      throw new SecurityKeyError();
    }

    // 2FA: se o usuário ativou, exige o código do autenticador junto do PIN.
    const { assert2FAIfEnabled } = await import('@/services/two-factor');
    await assert2FAIfEnabled(db, context.userId, data.totpToken);

    const recipient = await buscarPorUsername(db, data.toUsername);
    if (!recipient || recipient.id !== data.toUserId) {
      throw new DomainError('destinatário não encontrado ou inativo', 'RECIPIENT_NOT_FOUND');
    }

    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const [senderRow] = await db.select({ username: users.username }).from(users).where(eq(users.id, context.userId));
    const fromUsername = senderRow?.username ?? context.userId;

    const result = await transferirInterno(db, {
      fromUserId: context.userId,
      toUserId: data.toUserId,
      fromUsername,
      toUsername: recipient.username,
      amountCents: reaisToCents(data.valorReais),
      idempotencyKey: data.idempotencyKey,
    });

    return {
      outTxId: result.outTxId,
      valor: centsToReais(reaisToCents(data.valorReais)),
      duplicate: result.duplicate,
    };
  });
