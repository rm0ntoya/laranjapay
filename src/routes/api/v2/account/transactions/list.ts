import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope } from '@/lib/api-auth';
import { apiError, makeRequestId } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/account/transactions/list')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido.', 401);
        // Endpoint de leitura: aceita tanto token de API app (server-to-server, com scope
        // granular) quanto JWT mobile (app é o próprio usuário logado, acesso total à própria
        // conta — ver AuthedMobile em src/lib/api-auth.ts).
        if (authed.kind === 'api_app' && !requireScope(authed.app, 'transactions.read')) {
          return apiError('FORBIDDEN', 'Scope transactions.read necessário.', 403);
        }
        const userId = authed.kind === 'mobile' ? authed.userId : authed.app.userId;

        let body: Record<string, unknown> = {};
        try { body = await request.json(); } catch { /* empty body ok */ }

        const { listApiTransactions } = await import('@/services/api-transactions');
        const result = await listApiTransactions(db, {
          userId,
          page: typeof body.page === 'number' ? body.page : undefined,
          pageSize: typeof body.page_size === 'number' ? body.page_size : undefined,
          status: typeof body.status === 'string' ? body.status : undefined,
          type: body.type === 'cashin' || body.type === 'cashout' ? body.type : undefined,
          fromDate: typeof body.from_date === 'string' ? body.from_date : undefined,
          toDate: typeof body.to_date === 'string' ? body.to_date : undefined,
          transactionId: typeof body.transaction_id === 'string' ? body.transaction_id : undefined,
          externalId: typeof body.external_id === 'string' ? body.external_id : undefined,
        });

        const response = new Response(JSON.stringify({
          success: true,
          data: result.data,
          pagination: result.pagination,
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
              endpoint: '/v2/account/transactions',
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
