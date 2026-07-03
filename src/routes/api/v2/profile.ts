import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken, requireScope } from '@/lib/api-auth';
import { apiError, makeRequestId } from '@/lib/api-response';
import { db } from '@/db/client';
import { eq } from 'drizzle-orm';
import { users } from '@/db/schema';

export const Route = createFileRoute('/api/v2/profile')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const startedAt = Date.now();
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido.', 401);
        // Endpoint de leitura: aceita tanto token de API app (server-to-server, com scope
        // granular) quanto JWT mobile (app é o próprio usuário logado, acesso total à própria
        // conta — ver AuthedMobile em src/lib/api-auth.ts).
        if (authed.kind === 'api_app' && !requireScope(authed.app, 'profile.read')) {
          return apiError('FORBIDDEN', 'Scope profile.read necessário.', 403);
        }
        const userId = authed.kind === 'mobile' ? authed.userId : authed.app.userId;

        const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
        if (!user) return apiError('NOT_FOUND', 'Usuário não encontrado.', 404);

        const cpfMasked = user.cpf
          ? user.cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '***.$2.$3-**')
          : null;

        const response = new Response(JSON.stringify({
          success: true,
          data: {
            name: user.fullName,
            document: cpfMasked,
            email: user.email,
            status: user.status,
            kyc_status: user.kycStatus,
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
              endpoint: '/v2/profile',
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
