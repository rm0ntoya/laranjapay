import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope, extractClientIp, isIpAllowed } from '@/lib/api-auth';
import { verifyHmacSignature, decryptSigningKey } from '@/lib/api-signature';
import { apiError, accepted } from '@/lib/api-response';
import { db } from '@/db/client';

const TIMESTAMP_TOLERANCE_S = 5 * 60;

export const Route = createFileRoute('/api/v2/transactions/cashout')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // DONE_WITH_CONCERNS (Task 4, Plano 3): o contrato pede cashout mobile isento de
        // HMAC/IP-whitelist mas exigindo securityKey (PIN). Não implementado ainda — bloqueado
        // por handleApiCashout/api_request_logs serem modelados em torno de apiAppId NOT NULL
        // (idempotency key `api:${apiAppId}:${externalId}`, FK obrigatória em api_request_logs),
        // que não existe pra um request autenticado só por userId mobile. Precisa de decisão de
        // schema (nullable + userId alternativo) antes de wirar — ver relatório da Task 4.
        if (authed.kind === 'mobile') return apiError('FORBIDDEN', 'Cashout via autenticação mobile ainda não implementado.', 403);
        if (!requireScope(authed.app, 'pix.send')) return apiError('FORBIDDEN', 'Scope pix.send necessário.', 403);

        const clientIp = extractClientIp(request);
        if (!isIpAllowed(authed.app, clientIp)) {
          return apiError('FORBIDDEN', `IP ${clientIp} não permitido.`, 403);
        }

        const sigHeader = request.headers.get('x-signature');
        const tsHeader = request.headers.get('x-timestamp');
        const nonceHeader = request.headers.get('x-nonce');

        if (!sigHeader || !tsHeader || !nonceHeader) {
          return apiError('MISSING_SIGNATURE', 'Headers X-Signature, X-Timestamp e X-Nonce são obrigatórios.', 401);
        }

        const tsNum = parseInt(tsHeader, 10);
        const nowS = Math.floor(Date.now() / 1000);
        if (isNaN(tsNum) || Math.abs(nowS - tsNum) > TIMESTAMP_TOLERANCE_S) {
          return apiError('INVALID_TIMESTAMP', 'Timestamp fora do intervalo permitido (±5 min).', 401);
        }

        const rawBody = await request.text();

        const { consumeNonce } = await import('@/services/api-apps');
        const nonceOk = await consumeNonce(db, nonceHeader, authed.app.id);
        if (!nonceOk) return apiError('REPLAY_DETECTED', 'Nonce já utilizado.', 401);

        const encKey = process.env.APP_ENCRYPTION_KEY;
        if (!encKey) return apiError('CONFIGURATION_ERROR', 'Chave de criptografia não configurada.', 500);

        const signingKeyPlain = await decryptSigningKey(authed.app.signingKeyHash, encKey);
        if (!signingKeyPlain) return apiError('CONFIGURATION_ERROR', 'Erro ao decriptar chave de assinatura.', 500);

        const sigValid = verifyHmacSignature(tsHeader, nonceHeader, rawBody, signingKeyPlain, sigHeader);
        if (!sigValid) return apiError('INVALID_SIGNATURE', 'Assinatura HMAC inválida.', 401);

        let body: Record<string, unknown>;
        try { body = JSON.parse(rawBody); } catch {
          return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400);
        }

        const { external_id, amount, key, key_type, name, recipient_document, description, wallet: walletInput } = body as Record<string, unknown>;

        if (!external_id || typeof external_id !== 'string') {
          return apiError('MISSING_REQUIRED_FIELD', 'external_id é obrigatório.', 400);
        }
        if (typeof amount !== 'number' || amount <= 0) {
          return apiError('INVALID_AMOUNT', 'amount deve ser positivo.', 422);
        }
        if (!key || typeof key !== 'string') {
          return apiError('MISSING_REQUIRED_FIELD', 'key (chave PIX) é obrigatória.', 400);
        }
        if (!name || typeof name !== 'string') {
          return apiError('MISSING_REQUIRED_FIELD', 'name (nome do destinatário) é obrigatório.', 400);
        }

        let publicWallet: 'principal' | 'secundaria' | 'terciaria' = 'principal';
        if (walletInput !== undefined) {
          if (walletInput !== 'principal' && walletInput !== 'secundaria' && walletInput !== 'terciaria') {
            return apiError('INVALID_WALLET', 'wallet deve ser principal, secundaria ou terciaria.', 422);
          }
          publicWallet = walletInput;
        }
        const wallet: 'onlyup' | 'ggpix' | 'asaas' =
          publicWallet === 'secundaria' ? 'ggpix' : publicWallet === 'terciaria' ? 'asaas' : 'onlyup';

        const { DomainError } = await import('@/lib/errors');
        const { handleApiCashout } = await import('@/services/api-cashout');
        const { getPixProvider } = await import('@/lib/payments/instance');
        const pix = await getPixProvider(wallet);

        // Sem assertWalletEnabled aqui de propósito: o toggle de carteira só bloqueia
        // entrada de dinheiro novo (cash-in), nunca saída — saldo que já está numa
        // carteira desativada continua sacável. debitCashOut (ledger.ts) já impede
        // overdraft por carteira via WHERE saldo_<x>_cents >= total no UPDATE.
        try {
          const result = await handleApiCashout(db, pix, {
            userId: authed.app.userId,
            apiAppId: authed.app.id,
            externalId: external_id,
            amountCents: Math.round((amount as number) * 100),
            pixKey: key,
            keyType: typeof key_type === 'string' ? key_type : 'random',
            recipientName: name,
            recipientDocument: typeof recipient_document === 'string' ? recipient_document : undefined,
            description: typeof description === 'string' ? description : undefined,
          });

          // fire-and-forget — não bloqueia resposta
          import('@/db/schema/api-request-logs').then(({ apiRequestLogs }) => {
            db.insert(apiRequestLogs).values({
              appId: authed.app.id,
              endpoint: '/v2/transactions/cashout',
              method: 'POST',
              statusCode: 202,
              durationMs: Date.now() - startedAt,
              ip: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
            }).catch(() => {});
          });

          return accepted({
            transaction_id: result.transactionId,
            external_id: result.externalId,
            currency: result.currency,
            amount: result.amount,
            fee: result.fee,
            status: result.status,
            wallet: publicWallet,
            created_at: result.createdAt,
          });
        } catch (err) {
          if (err instanceof DomainError) {
            const statusMap: Record<string, number> = {
              INSUFFICIENT_FUNDS: 422, DAILY_LIMIT_EXCEEDED: 409, INVALID_AMOUNT: 422,
              INVALID_PIX_KEY: 422, NOT_VERIFIED: 403, DUPLICATE_EXTERNAL_ID: 409,
              PAYMENT_PROVIDER_ERROR: 502, PAYMENT_REJECTED: 422, RECIPIENT_DOC_REQUIRED: 422,
            };
            const statusCode = statusMap[err.code] ?? 422;

            // fire-and-forget para erros de domínio
            import('@/db/schema/api-request-logs').then(({ apiRequestLogs }) => {
              db.insert(apiRequestLogs).values({
                appId: authed.app.id,
                endpoint: '/v2/transactions/cashout',
                method: 'POST',
                statusCode,
                durationMs: Date.now() - startedAt,
                ip: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
              }).catch(() => {});
            });

            return apiError(err.code, err.message, statusCode);
          }
          throw err;
        }
      },
    },
  },
});
