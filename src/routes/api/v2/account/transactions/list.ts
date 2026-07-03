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
        // Auth mobile (JWT) ainda não foi habilitada pra este endpoint — só token de API app
        // (fluxo server-to-server). Ver Task 4 do Plano 3 pro auth híbrido em src/lib/api-auth.ts.
        if (authed.kind === 'mobile') return apiError('FORBIDDEN', 'Endpoint ainda não disponível para autenticação mobile.', 403);
        if (!requireScope(authed.app, 'transactions.read')) return apiError('FORBIDDEN', 'Scope transactions.read necessário.', 403);

        let body: Record<string, unknown> = {};
        try { body = await request.json(); } catch { /* empty body ok */ }

        const { listApiTransactions } = await import('@/services/api-transactions');
        const result = await listApiTransactions(db, {
          userId: authed.app.userId,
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

        // fire-and-forget — não bloqueia resposta
        import('@/db/schema/api-request-logs').then(({ apiRequestLogs }) => {
          db.insert(apiRequestLogs).values({
            appId: authed.app.id,
            endpoint: '/v2/account/transactions',
            method: 'GET',
            statusCode: 200,
            durationMs: Date.now() - startedAt,
            ip: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
          }).catch(() => {});
        });

        return response;
      },
    },
  },
});
