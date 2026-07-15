import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope } from '@/lib/api-auth';
import { apiError, makeRequestId } from '@/lib/api-response';
import { db } from '@/db/client';
import { eq } from 'drizzle-orm';
import { contas } from '@/db/schema';
import { getSaldoPorCarteira } from '@/services/ledger';

const WALLET_LABELS = {
  principal: 'PIX Principal',
  secundaria: 'PIX Plus',
  terciaria: 'PIX Turbo',
} as const;

export const Route = createFileRoute('/api/v2/balance')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido.', 401);
        // Endpoint de leitura: aceita tanto token de API app (server-to-server, com scope
        // granular) quanto JWT mobile (app é o próprio usuário logado, acesso total à própria
        // conta — ver AuthedMobile em src/lib/api-auth.ts).
        if (authed.kind === 'api_app' && !requireScope(authed.app, 'balance.read')) {
          return apiError('FORBIDDEN', 'Scope balance.read necessário.', 403);
        }
        const userId = authed.kind === 'mobile' ? authed.userId : authed.app.userId;

        const [conta] = await db.select().from(contas).where(eq(contas.userId, userId)).limit(1);
        const porCarteira = await getSaldoPorCarteira(db, userId);
        const { getSaldoPendenteCartao } = await import('@/services/card-balance-release');
        const pendingCents = await getSaldoPendenteCartao(db, userId);

        const response = new Response(JSON.stringify({
          success: true,
          data: {
            available: (conta?.saldoDisponivelCents ?? 0) / 100,
            pending: pendingCents / 100,
            currency: 'BRL',
            wallets: {
              principal: { label: WALLET_LABELS.principal, available: porCarteira.onlyup / 100 },
              secundaria: { label: WALLET_LABELS.secundaria, available: porCarteira.ggpix / 100 },
              terciaria: { label: WALLET_LABELS.terciaria, available: porCarteira.asaas / 100 },
            },
          },
          request_id: makeRequestId(),
          timestamp: new Date().toISOString(),
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });

        // fire-and-forget — não bloqueia resposta. api_request_logs.app_id é NOT NULL (FK pra
        // api_apps), então requests mobile (sem ApiApp real) não geram linha nesta tabela — ver
        // relatório de fix de auth mobile em rotas read-only pra contexto.
        if (authed.kind === 'api_app') {
          const app = authed.app;
          import('@/db/schema/api-request-logs').then(({ apiRequestLogs }) => {
            db.insert(apiRequestLogs).values({
              appId: app.id,
              endpoint: '/v2/balance',
              method: 'GET',
              statusCode: 200,
              durationMs: Date.now() - startedAt,
              ip: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
            }).catch(() => {});
          });
        }

        return response;
      },
    },
  },
});
