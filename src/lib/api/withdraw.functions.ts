import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

const scopeSchema = z.enum(['all', 'asaas', 'onlyup', 'ggpix', 'efi']);

export const listWithdrawalKeysFn = createServerFn({ method: 'GET' }).middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listWithdrawalKeys } = await import('@/services/withdrawal-keys');
    const keys = await listWithdrawalKeys(getDb(), context.userId);
    return keys.map((k) => ({
      id: k.id,
      label: k.label,
      pixKey: k.pixKey,
      pixKeyType: k.pixKeyType,
      recipientName: k.recipientName,
    }));
  });

export const addWithdrawalKeyFn = createServerFn({ method: 'POST' }).middleware([authMiddleware])
  .inputValidator(z.object({
    label: z.string().max(60).optional(),
    pixKey: z.string().min(1),
    pixKeyType: z.enum(['cpf', 'cnpj', 'email', 'phone', 'random']),
    recipientName: z.string().min(1).max(140),
    recipientDocument: z.string().max(20).optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { addWithdrawalKey } = await import('@/services/withdrawal-keys');
    const key = await addWithdrawalKey(getDb(), context.userId, data);
    return { id: key.id };
  });

export const removeWithdrawalKeyFn = createServerFn({ method: 'POST' }).middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { removeWithdrawalKey } = await import('@/services/withdrawal-keys');
    await removeWithdrawalKey(getDb(), context.userId, data.id);
    return { ok: true };
  });

/** Prévia de quanto dá pra sacar, por carteira — pra tela mostrar antes de confirmar. */
export const previewSaqueFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ scope: scopeSchema }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { previewSaque } = await import('@/services/withdraw');
    const { centsToReais } = await import('@/adapters/money');
    const lines = await previewSaque(getDb(), context.userId, data.scope);
    return lines.map((l) => ({
      wallet: l.wallet,
      saldoReais: centsToReais(l.saldoCents),
      maxSacavelReais: centsToReais(l.maxSacavelCents),
      feeReais: centsToReais(l.feeCents),
    }));
  });

export const executarSaqueFn = createServerFn({ method: 'POST' }).middleware([authMiddleware])
  .inputValidator(z.object({
    pixKeyId: z.string().uuid(),
    securityKey: z.string().length(6),
    scope: scopeSchema,
    modo: z.enum(['tudo', 'valor']),
    valorReais: z.number().positive().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { checkRateLimit } = await import('@/lib/server/rate-limit');
    const { DomainError } = await import('@/lib/errors');
    if (!checkRateLimit(`saque:${context.userId}`, { limit: 10, windowMs: 60_000 })) {
      throw new DomainError('muitas tentativas, tente novamente em instantes', 'RATE_LIMITED');
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { executarSaque } = await import('@/services/withdraw');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const legs = await executarSaque(getDb(), {
      userId: context.userId,
      pixKeyId: data.pixKeyId,
      securityKey: data.securityKey,
      scope: data.scope,
      modo: data.modo,
      valorCents: data.valorReais ? reaisToCents(data.valorReais) : undefined,
    });
    return legs.map((l) => ({
      wallet: l.wallet,
      amountReais: centsToReais(l.amountCents),
      feeReais: centsToReais(l.feeCents),
      status: l.status,
      transacaoId: l.transacaoId,
      error: l.error,
    }));
  });
