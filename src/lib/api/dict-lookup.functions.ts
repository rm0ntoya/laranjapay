import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

const consultarSchema = z.object({
  key: z.string().trim().min(3).max(140),
  preferred: z.enum(['PHONE', 'CPF']).optional(),
});

export type ConsultarChavePixResult =
  | { status: 'found'; ownerName: string; ownerDocumentMasked: string; bankName: string; keyType: string; remainingToday: number }
  | { status: 'not_found'; remainingToday: number }
  | { status: 'rate_limited' }
  | { status: 'unavailable' }
  | { status: 'quota_exceeded' };

/** Consulta DICT pra exibir dono de uma chave PIX (página "Consultar chave PIX").
 *  Documento SEMPRE mascarado antes de sair do servidor — o cliente nunca recebe o
 *  CPF/CNPJ completo de terceiros (LGPD). Quota de 30/dia por usuário (ver
 *  dict-user-quota.ts) além do rate-limit global de 4/min já existente em
 *  lookupPixKey (proteção de conta Asaas). */
export const consultarChavePixFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(consultarSchema)
  .handler(async ({ context, data }): Promise<ConsultarChavePixResult> => {
    const { getDb } = await import('@/lib/server/db.server');
    const { tryClaimUserDictQuota, getUserDictQuotaUsedToday, DICT_USER_DAILY_LIMIT } =
      await import('@/services/dict-user-quota');
    const { lookupPixKey } = await import('@/services/pix-dict-lookup');
    const { getAsaasAddressKeys } = await import('@/lib/payments/instance');
    const { maskDocument } = await import('@/domain/document-validation');

    const db = getDb();

    // Qualquer falha inesperada aqui (banco fora do ar, coluna faltando, etc.) vira
    // 'unavailable' pro cliente — nunca deixa a exceção/erro de query bruto vazar (o
    // client não deve ver texto de SQL nem nome de tabela interna).
    try {
      if (!(await tryClaimUserDictQuota(db, context.userId))) {
        return { status: 'quota_exceeded' };
      }

      const asaas = await getAsaasAddressKeys();
      const result = await lookupPixKey(db, asaas, data.key, data.preferred);
      const used = await getUserDictQuotaUsedToday(db, context.userId);
      const remainingToday = Math.max(0, DICT_USER_DAILY_LIMIT - used);

      if (result.found === null) {
        return result.reason === 'RATE_LIMITED' ? { status: 'rate_limited' } : { status: 'unavailable' };
      }
      if (!result.found) return { status: 'not_found', remainingToday };

      return {
        status: 'found',
        ownerName: result.ownerName,
        ownerDocumentMasked: maskDocument(result.ownerDocument),
        bankName: result.bankName,
        keyType: result.keyType,
        remainingToday,
      };
    } catch (err) {
      console.error('[consultarChavePixFn] falha inesperada', err);
      return { status: 'unavailable' };
    }
  });
