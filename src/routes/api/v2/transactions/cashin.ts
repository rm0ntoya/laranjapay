import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope } from '@/lib/api-auth';
import { apiError, makeRequestId } from '@/lib/api-response';
import { assertSafeWebhookUrl } from '@/lib/ssrf-guard';
import { DomainError } from '@/lib/errors';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/transactions/cashin')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Auth mobile (JWT) ainda não foi habilitada pra este endpoint — só token de API app
        // (fluxo server-to-server). Ver Task 4 do Plano 3 pro auth híbrido em src/lib/api-auth.ts.
        if (authed.kind === 'mobile') return apiError('FORBIDDEN', 'Endpoint ainda não disponível para autenticação mobile.', 403);
        if (!requireScope(authed.app, 'pix.receive')) return apiError('FORBIDDEN', 'Scope pix.receive necessário.', 403);

        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const amount = body.amount as number;
        if (typeof amount !== 'number' || amount <= 0) {
          return apiError('INVALID_AMOUNT', 'Campo amount obrigatório e positivo.', 422);
        }
        if (body.currency && body.currency !== 'BRL') {
          return apiError('INVALID_CURRENCY', 'Apenas BRL suportado.', 422);
        }

        // Default sem wallet no body = terciaria (Asaas) — carteira principal do produto
        // desde 2026-07-11. 'principal'/'secundaria' continuam funcionando se explícitas.
        let publicWallet: 'principal' | 'secundaria' | 'terciaria' = 'terciaria';
        if (body.wallet !== undefined) {
          if (body.wallet !== 'principal' && body.wallet !== 'secundaria' && body.wallet !== 'terciaria') {
            return apiError('INVALID_WALLET', 'wallet deve ser principal, secundaria ou terciaria.', 422);
          }
          publicWallet = body.wallet;
        }
        const wallet: 'onlyup' | 'ggpix' | 'asaas' =
          publicWallet === 'secundaria' ? 'ggpix' : publicWallet === 'terciaria' ? 'asaas' : 'onlyup';

        const { parseAsaasPayer } = await import('@/lib/api-payer');
        const payerResult = parseAsaasPayer(body);
        if (!payerResult.ok) return apiError(payerResult.code, payerResult.message, 422);
        if (payerResult.payer && wallet !== 'asaas') {
          return apiError(
            'INVALID_WALLET_FOR_PAYER',
            'O objeto payer só é aceito com wallet terciaria.',
            422,
          );
        }

        let webhookUrl: string | undefined;
        if (body.webhook_url !== undefined) {
          if (typeof body.webhook_url !== 'string') {
            return apiError('INVALID_WEBHOOK_URL', 'webhook_url deve ser uma string.', 422);
          }
          try {
            await assertSafeWebhookUrl(body.webhook_url);
          } catch (err) {
            if (err instanceof DomainError) return apiError(err.code, err.message, 422);
            throw err;
          }
          webhookUrl = body.webhook_url;
        }

        const amountCents = Math.round(amount * 100);
        const { handleApiCashin } = await import('@/services/api-cashin');
        const { getPixProvider } = await import('@/lib/payments/instance');
        const pix = await getPixProvider(wallet);

        try {
          const result = await handleApiCashin(db, pix, {
            userId: authed.app.userId,
            apiAppId: authed.app.id,
            amountCents,
            externalId: typeof body.external_id === 'string' ? body.external_id : undefined,
            descricao: typeof body.description === 'string' ? body.description : undefined,
            wallet,
            asaasPayer: payerResult.payer,
            webhookUrl,
          });

          const response = new Response(JSON.stringify({
            success: true,
            transaction_id: result.transactionId,
            external_id: result.externalId,
            currency: result.currency,
            amount: result.amount,
            fee: result.fee,
            payment_method: result.paymentMethod,
            payment_info: {
              qrcode: result.paymentInfo.qrcode,
              expiration: result.paymentInfo.expiration,
              expires_at: result.paymentInfo.expiresAt,
            },
            status: result.status,
            wallet: publicWallet,
            postback_url: webhookUrl ?? null,
            created_at: result.createdAt,
            request_id: makeRequestId(),
            timestamp: new Date().toISOString(),
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });

          // fire-and-forget — não bloqueia resposta
          import('@/db/schema/api-request-logs').then(({ apiRequestLogs }) => {
            db.insert(apiRequestLogs).values({
              appId: authed.app.id,
              endpoint: '/v2/transactions/cashin',
              method: 'POST',
              statusCode: 200,
              durationMs: Date.now() - startedAt,
              ip: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
            }).catch(() => {});
          });

          return response;
        } catch (err) {
          if (err instanceof DomainError) {
            const statusMap: Record<string, number> = {
              INVALID_AMOUNT: 422, DUPLICATE_EXTERNAL_ID: 409, NOT_FOUND: 404,
            };
            const statusCode = statusMap[err.code] ?? 422;

            // fire-and-forget para erros de domínio
            import('@/db/schema/api-request-logs').then(({ apiRequestLogs }) => {
              db.insert(apiRequestLogs).values({
                appId: authed.app.id,
                endpoint: '/v2/transactions/cashin',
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
