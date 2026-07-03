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
        // Auth mobile (JWT) ainda não foi habilitada pra este endpoint — só token de API app
        // (fluxo server-to-server). Ver Task 4 do Plano 3 pro auth híbrido em src/lib/api-auth.ts.
        if (authed.kind === 'mobile') return apiError('FORBIDDEN', 'Endpoint ainda não disponível para autenticação mobile.', 403);
        if (!requireScope(authed.app, 'profile.read')) return apiError('FORBIDDEN', 'Scope profile.read necessário.', 403);

        const [user] = await db.select().from(users).where(eq(users.id, authed.app.userId)).limit(1);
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

        // fire-and-forget — não bloqueia resposta
        import('@/db/schema/api-request-logs').then(({ apiRequestLogs }) => {
          db.insert(apiRequestLogs).values({
            appId: authed.app.id,
            endpoint: '/v2/profile',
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
