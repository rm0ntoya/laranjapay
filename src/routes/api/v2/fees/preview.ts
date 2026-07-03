import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/fees/preview')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Preview de taxa é consulta pessoal (o app mostra "quanto você vai pagar/receber" antes
        // de confirmar) — mesmo raciocínio mobile-only dos outros endpoints da Task 0.x.
        if (authed.kind !== 'mobile') {
          return apiError('FORBIDDEN', 'Endpoint disponível apenas para autenticação mobile.', 403);
        }

        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const { amount, wallet: walletInput, direction, fee_mode: feeModeInput } = body;

        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
          return apiError('INVALID_AMOUNT', 'Campo amount obrigatório e positivo.', 422);
        }
        if (direction !== 'cashin' && direction !== 'cashout') {
          return apiError('INVALID_DIRECTION', 'direction deve ser cashin ou cashout.', 422);
        }

        let wallet: 'onlyup' | 'ggpix' = 'onlyup';
        if (walletInput !== undefined) {
          if (walletInput !== 'onlyup' && walletInput !== 'ggpix') {
            return apiError('INVALID_WALLET', 'wallet deve ser onlyup ou ggpix.', 422);
          }
          wallet = walletInput;
        }

        // fee_mode espelha o `feeMode: 'absorb' | 'pass'` já usado em calcularTaxaFn/cobranca.ts/
        // payment-link.ts: 'absorb' (default) = taxa sai do valor recebido (cashInFace);
        // 'pass' = taxa é somada ao valor que o pagador paga, pra você receber o valor de face
        // inteiro (cashInNet). Só se aplica a cash-in — cash-out só tem um modo (cashOut: você
        // informa quanto o recebedor recebe, sua conta é debitada valor + taxa).
        let feeMode: 'absorb' | 'pass' = 'absorb';
        if (feeModeInput !== undefined) {
          if (feeModeInput !== 'absorb' && feeModeInput !== 'pass') {
            return apiError('INVALID_FEE_MODE', 'fee_mode deve ser absorb ou pass.', 422);
          }
          feeMode = feeModeInput;
        }

        const { resolveFeeConfig } = await import('@/services/fee');
        const { cashInFace, cashInNet, cashOut } = await import('@/domain/fee/fee-engine');
        const { reaisToCents, centsToReais } = await import('@/adapters/money');

        const amountCents = reaisToCents(amount);
        const feeCfg = await resolveFeeConfig(db, authed.userId, wallet);

        try {
          if (direction === 'cashin') {
            const result = feeMode === 'pass'
              ? cashInNet(amountCents, feeCfg.cashIn)
              : cashInFace(amountCents, feeCfg.cashIn);
            return apiSuccess({
              fee: centsToReais(result.feeCents),
              net: centsToReais(result.netCreditCents),
              payer_pays: centsToReais(result.payerPaysCents),
            });
          }

          const result = cashOut(amountCents, feeCfg.cashOut);
          return apiSuccess({
            fee: centsToReais(result.feeCents),
            // net = quanto o recebedor recebe (é o próprio `amount` informado — cashOut(A) sempre
            // credita A ao destinatário; a taxa é cobrada A MAIS de quem envia, não descontada de A).
            net: centsToReais(result.amountCents),
            // payer_pays = quanto sai da SUA conta (você é quem paga/envia neste fluxo).
            payer_pays: centsToReais(result.totalDebitCents),
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Não foi possível calcular a taxa para esse valor.';
          return apiError('INVALID_AMOUNT', message, 422);
        }
      },
    },
  },
});
