import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope } from '@/lib/api-auth';
import { apiError, makeRequestId } from '@/lib/api-response';
import { DomainError, NotFoundError } from '@/lib/errors';
import { db } from '@/db/client';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute('/api/v2/boletos/$id')({
  server: {
    handlers: {
      DELETE: async ({ request, params }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        if (authed.kind === 'mobile') return apiError('FORBIDDEN', 'Endpoint ainda não disponível para autenticação mobile.', 403);
        if (!requireScope(authed.app, 'boleto.manage')) return apiError('FORBIDDEN', 'Scope boleto.manage necessário.', 403);

        const { id } = params as { id: string };
        if (!UUID_RE.test(id)) return apiError('NOT_FOUND', 'Boleto não encontrado.', 404);

        const logRequest = (statusCode: number) => {
          import('@/db/schema/api-request-logs').then(({ apiRequestLogs }) => {
            db.insert(apiRequestLogs).values({
              appId: authed.app.id,
              endpoint: '/v2/boletos/:id',
              method: 'DELETE',
              statusCode,
              durationMs: Date.now() - startedAt,
              ip: request.headers.get('x-forwarded-for') ?? request.headers.get('x-real-ip') ?? undefined,
            }).catch(() => {});
          });
        };

        try {
          const { cancelarBoleto } = await import('@/services/boleto');
          const { getAsaasBoleto } = await import('@/lib/payments/instance');
          await cancelarBoleto(db, await getAsaasBoleto(), { id, userId: authed.app.userId });

          logRequest(200);
          return new Response(JSON.stringify({
            success: true,
            boleto_id: id,
            status: 'canceled',
            request_id: makeRequestId(),
            timestamp: new Date().toISOString(),
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        } catch (err) {
          if (err instanceof NotFoundError) {
            logRequest(404);
            return apiError('NOT_FOUND', 'Boleto não encontrado.', 404);
          }
          if (err instanceof DomainError) {
            // INVALID_STATE: boleto já pago/cancelado — conflito, não erro de validação
            const statusCode = err.code === 'INVALID_STATE' ? 409 : 422;
            logRequest(statusCode);
            return apiError(err.code, err.message, statusCode);
          }
          throw err;
        }
      },
    },
  },
});
