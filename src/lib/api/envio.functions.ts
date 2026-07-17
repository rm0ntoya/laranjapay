import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const criarEnvioFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    valorReais: z.number().positive(),
    pixKey: z.string().min(1),
    pixKeyType: z.enum(['cpf', 'cnpj', 'email', 'phone', 'random']),
    recipientName: z.string().min(1),
    recipientDocument: z.string().max(20).optional(),
    securityKey: z.string().length(6),
    totpToken: z.string().min(6).max(12).optional(),
    idempotencyKey: z.string().uuid(),
    wallet: z.enum(['onlyup', 'ggpix', 'asaas', 'efi']).optional().default('onlyup'),
  }))
  .handler(async ({ context, data }) => {
    const { checkRateLimit } = await import('@/lib/server/rate-limit');
    const { DomainError } = await import('@/lib/errors');
    if (!checkRateLimit(`envio:${context.userId}`, { limit: 20, windowMs: 60_000 })) {
      throw new DomainError('muitas tentativas, tente novamente em instantes', 'RATE_LIMITED');
    }

    const { getDb } = await import('@/lib/server/db.server');
    const { getPixProvider } = await import('@/lib/payments/instance');
    const { criarEnvio } = await import('@/services/envio');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const { assertVerified } = await import('@/services/verification');
    await assertVerified(getDb(), context.userId);

    const { assert2FAIfEnabled } = await import('@/services/two-factor');
    await assert2FAIfEnabled(getDb(), context.userId, data.totpToken);

    // Sem assertWalletEnabled aqui de propósito: o toggle de carteira só bloqueia
    // entrada de dinheiro novo (cash-in), nunca saída — saldo que já está numa
    // carteira desativada continua sacável. debitCashOut (ledger.ts) já impede
    // overdraft por carteira via WHERE saldo_<x>_cents >= total no UPDATE.
    const provider = await getPixProvider(data.wallet);
    const r = await criarEnvio(getDb(), provider, {
      userId: context.userId,
      amountCents: reaisToCents(data.valorReais),
      pixKey: data.pixKey,
      pixKeyType: data.pixKeyType,
      recipientName: data.recipientName,
      recipientDocument: data.recipientDocument,
      securityKey: data.securityKey,
      idempotencyKey: data.idempotencyKey,
    });

    return {
      transacaoId: r.transacaoId,
      status: r.status,
      valor: centsToReais(r.amountCents),
      taxa: centsToReais(r.feeCents),
    };
  });

/** Consulta DICT (nome/banco do dono da chave) antes do envio. SEMPRE via Asaas,
 *  independente da wallet escolhida — única com endpoint de consulta (spec 2026-07-11).
 *  Nunca lança pra UI: degrada pra { found: null, reason } e o envio segue sem preview. */
export const consultarChavePixFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    chave: z.string().min(1).max(140),
    // chave ambígua (11 dígitos): a UI exige a escolha e manda aqui; o tipo escolhido
    // é consultado primeiro e o outro fica de fallback automático.
    tipo: z.enum(['PHONE', 'CPF']).optional(),
  }))
  .handler(async ({ context, data }) => {
    const { checkRateLimit } = await import('@/lib/server/rate-limit');
    // limite por usuário (anti-abuso local); o limite GLOBAL da conta Asaas é a janela no banco.
    if (!checkRateLimit(`dict:${context.userId}`, { limit: 10, windowMs: 60_000 })) {
      return { found: null, reason: 'RATE_LIMITED' } as const;
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { getAsaasAddressKeys } = await import('@/lib/payments/instance');
    const { lookupPixKey } = await import('@/services/pix-dict-lookup');
    return lookupPixKey(getDb(), await getAsaasAddressKeys(), data.chave, data.tipo);
  });
