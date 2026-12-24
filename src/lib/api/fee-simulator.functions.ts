import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/auth-middleware';

export type FeeRow = { id: string; label: string; percentBps: number; fixedCents: number };

/** Retorna a taxa de cash-in EFETIVA (global + override pessoal já resolvidos por
 *  resolveFeeConfig — mesma função usada pra cobrar de verdade) de TODA carteira do
 *  usuário, mais o schedule dedicado da chave Pix temporária. Só leitura: alimenta o
 *  comparador de taxas, nunca decide cobrança.
 *
 *  Nomes de provedor nunca saem daqui — mesmo vocabulário público (principal/
 *  secundária/terciária/temporária) usado no resto do produto (ver PUBLIC_WALLET_LABEL
 *  em lib/errors.ts). "Chave PIX Temporária" é uma FEATURE (chave com expiração), não
 *  uma carteira — schedule próprio (getTempPixKeyFeeSchedule), configurável à parte no
 *  admin do da carteira que a credita por baixo.
 */
export const getAllFeesFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FeeRow[]> => {
    const { getDb } = await import('@/lib/server/db.server');
    const { resolveFeeConfig, getTempPixKeyFeeSchedule } = await import('@/services/fee');
    const db = getDb();

    const [principal, secundaria, terciaria, temporaria, chaveTemp] = await Promise.all([
      resolveFeeConfig(db, context.userId, 'onlyup'),
      resolveFeeConfig(db, context.userId, 'ggpix'),
      resolveFeeConfig(db, context.userId, 'asaas'),
      resolveFeeConfig(db, context.userId, 'efi'),
      getTempPixKeyFeeSchedule(db),
    ]);

    return [
      { id: 'onlyup', label: 'Carteira Principal', percentBps: principal.cashIn.percentBps, fixedCents: principal.cashIn.fixedCents },
      { id: 'ggpix', label: 'Carteira Secundária', percentBps: secundaria.cashIn.percentBps, fixedCents: secundaria.cashIn.fixedCents },
      { id: 'asaas', label: 'Carteira Terciária', percentBps: terciaria.cashIn.percentBps, fixedCents: terciaria.cashIn.fixedCents },
      { id: 'efi', label: 'Carteira Temporária', percentBps: temporaria.cashIn.percentBps, fixedCents: temporaria.cashIn.fixedCents },
      { id: 'chave_temp', label: 'Chave PIX Temporária', percentBps: chaveTemp.percentBps, fixedCents: chaveTemp.fixedCents },
    ];
  });
