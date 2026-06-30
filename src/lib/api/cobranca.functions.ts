import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

/** Mínimos por carteira em centavos. */
const WALLET_MIN_CENTS: Record<'onlyup' | 'ggpix', number> = {
  onlyup: 500, // R$ 5,00
  ggpix: 500,  // R$ 5,00
};

export const criarCobrancaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    valorReais: z.number().positive(),
    descricao: z.string().max(140).optional(),
    payerName: z.string().max(140).optional(),
    payerDocument: z.string().max(20).optional(),
    wallet: z.enum(['onlyup', 'ggpix']).optional().default('onlyup'),
    feeMode: z.enum(['absorb', 'pass']).optional().default('absorb'),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getPixProvider } = await import('@/lib/payments/instance');
    const { criarCobranca } = await import('@/services/cobranca');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const { assertVerified } = await import('@/services/verification');
    await assertVerified(getDb(), context.userId);

    const wallet = data.wallet;
    const valorCents = reaisToCents(data.valorReais);
    const minCents = WALLET_MIN_CENTS[wallet];
    if (valorCents < minCents) {
      const minReais = (minCents / 100).toFixed(2).replace('.', ',');
      throw new Error(`Valor mínimo para esta carteira é R$ ${minReais}`);
    }

    const pixProvider = getPixProvider(wallet);
    const cob = await criarCobranca(getDb(), pixProvider, {
      userId: context.userId,
      valorCents,
      descricao: data.descricao,
      payerName: data.payerName,
      payerDocument: data.payerDocument,
      wallet,
      feeMode: data.feeMode,
      postbackUrl: `${process.env.APP_URL}/api/webhook/ggpix`,
    });

    return {
      id: cob.id,
      qrCode: cob.qrCode,
      valor: centsToReais(cob.valorBaseCents),
      feeCents: cob.taxaCents,
      netCreditCents: cob.liquidoCents,
      wallet,
    };
  });

/** Status atual de uma cobrança do próprio usuário (para polling de confirmação). */
export const getCobrancaStatusFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCobranca } = await import('@/services/cobranca');
    const cob = await getCobranca(getDb(), { id: data.id, userId: context.userId });
    return { status: cob?.status ?? 'not_found' };
  });

/** DEV-only: simula o webhook PAID da própria cobrança para exercitar o fluxo de
 *  confirmação REAL (dedupe idempotente + crédito no ledger). Bloqueado em produção —
 *  em produção a confirmação só vem do webhook real da BSPay. */
export const simularPagamentoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    if (process.env.NODE_ENV === 'production') throw new Error('indisponível em produção');
    const { getDb } = await import('@/lib/server/db.server');
    const { getCobranca, processCobrancaWebhook } = await import('@/services/cobranca');
    const db = getDb();
    const cob = await getCobranca(db, { id: data.id, userId: context.userId });
    if (!cob) throw new Error('cobrança não encontrada');
    await processCobrancaWebhook(db, {
      providerEventId: `sim-${cob.id}`,
      externalId: cob.id,
      status: 'PAID',
      contraparte: 'Pagador (simulado)',
    });
    return { ok: true as const };
  });

/** Preview de taxa antes de gerar cobrança. */
export const calcularTaxaFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    valorReais: z.number().positive(),
    wallet: z.enum(['onlyup', 'ggpix']).optional().default('onlyup'),
    feeMode: z.enum(['absorb', 'pass']).optional().default('absorb'),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { resolveFeeConfig } = await import('@/services/fee');
    const { cashInFace, cashInNet } = await import('@/domain/fee/fee-engine');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const feeCfg = await resolveFeeConfig(getDb(), context.userId, data.wallet);
    const valorCents = reaisToCents(data.valorReais);
    const result = data.feeMode === 'pass'
      ? cashInNet(valorCents, feeCfg.cashIn)
      : cashInFace(valorCents, feeCfg.cashIn);
    return {
      payerPaysCents: result.payerPaysCents,
      feeCents: result.feeCents,
      netCreditCents: result.netCreditCents,
      payerPaysReais: centsToReais(result.payerPaysCents),
      feeReais: centsToReais(result.feeCents),
      netCreditReais: centsToReais(result.netCreditCents),
    };
  });

/** Saldos de todas as carteiras. */
export const getWalletBalancesFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async () => {
    const { onlyup, ggpix } = await import('@/lib/payments/instance');
    const [onlyupBal, ggpixBal] = await Promise.allSettled([
      onlyup.getBalance(),
      ggpix.getBalance(),
    ]);
    if (onlyupBal.status === 'rejected')
      console.error('[wallet-balance] onlyup.getBalance falhou:', onlyupBal.reason);
    if (ggpixBal.status === 'rejected')
      console.error('[wallet-balance] ggpix.getBalance falhou:', ggpixBal.reason);
    const { centsToReais } = await import('@/adapters/money');
    const onlyupCents = onlyupBal.status === 'fulfilled' ? onlyupBal.value.availableCents : 0;
    const ggpixCents = ggpixBal.status === 'fulfilled' ? ggpixBal.value.availableCents : 0;
    const onlyupErr = onlyupBal.status === 'rejected';
    const ggpixErr = ggpixBal.status === 'rejected';
    return {
      onlyup: { cents: onlyupCents, reais: centsToReais(onlyupCents), error: onlyupErr },
      ggpix: { cents: ggpixCents, reais: centsToReais(ggpixCents), error: ggpixErr },
      totalCents: onlyupCents + ggpixCents,
      totalReais: centsToReais(onlyupCents + ggpixCents),
    };
  });

/** Taxa configurada para cada carteira (para exibição no seletor). */
export const getWalletFeesFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { resolveFeeConfig } = await import('@/services/fee');
    const { centsToReais } = await import('@/adapters/money');
    const db = getDb();
    const [onlyupCfg, ggpixCfg] = await Promise.all([
      resolveFeeConfig(db, context.userId, 'onlyup'),
      resolveFeeConfig(db, context.userId, 'ggpix'),
    ]);
    const fmt = (cfg: typeof onlyupCfg) => ({
      percentBps: cfg.cashIn.percentBps,
      fixedCents: cfg.cashIn.fixedCents,
      percentStr: `${(cfg.cashIn.percentBps / 100).toFixed(cfg.cashIn.percentBps % 100 === 0 ? 0 : 2)}%`,
      fixedStr: cfg.cashIn.fixedCents > 0 ? ` + R$ ${centsToReais(cfg.cashIn.fixedCents).toFixed(2).replace('.', ',')}` : '',
    });
    return { onlyup: fmt(onlyupCfg), ggpix: fmt(ggpixCfg) };
  });

/** Cálculo de taxa público (sem auth) — usa a menor taxa admin configurada. Landing page. */
export const calcularTaxaPublicaFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({
    valorReais: z.number().positive(),
    feeMode: z.enum(['absorb', 'pass']).optional().default('absorb'),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getGlobalFeeConfig, getWalletFeeConfig } = await import('@/services/fee');
    const { cashInFace, cashInNet } = await import('@/domain/fee/fee-engine');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const db = getDb();
    // Pega configurações de todas as carteiras e usa a menor taxa
    const [globalCfg, onlyupCfg, ggpixCfg] = await Promise.all([
      getGlobalFeeConfig(db),
      getWalletFeeConfig(db, 'onlyup'),
      getWalletFeeConfig(db, 'ggpix'),
    ]);
    const configs = ([globalCfg, onlyupCfg, ggpixCfg] as (typeof globalCfg)[]).filter(Boolean);
    // Menor taxa = menor percentBps + menor fixedCents combinado
    const bestCashIn = configs.reduce((best, cfg) => {
      const score = cfg.cashIn.percentBps * 10000 + cfg.cashIn.fixedCents;
      const bestScore = best.percentBps * 10000 + best.fixedCents;
      return score < bestScore ? cfg.cashIn : best;
    }, configs[0].cashIn);
    const valorCents = reaisToCents(data.valorReais);
    const result = data.feeMode === 'pass'
      ? cashInNet(valorCents, bestCashIn)
      : cashInFace(valorCents, bestCashIn);
    return {
      payerPaysCents: result.payerPaysCents,
      feeCents: result.feeCents,
      netCreditCents: result.netCreditCents,
      payerPaysReais: centsToReais(result.payerPaysCents),
      feeReais: centsToReais(result.feeCents),
      netCreditReais: centsToReais(result.netCreditCents),
      feePercentBps: bestCashIn.percentBps,
      feeFixedCents: bestCashIn.fixedCents,
    };
  });
