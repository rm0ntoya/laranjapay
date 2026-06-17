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
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido.', 401);
        if (!requireScope(authed.app, 'profile.read')) return apiError('FORBIDDEN', 'Scope profile.read necessário.', 403);

        const [user] = await db.select().from(users).where(eq(users.id, authed.app.userId)).limit(1);
        if (!user) return apiError('NOT_FOUND', 'Usuário não encontrado.', 404);

        const cpfMasked = user.cpf
          ? user.cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '***.$2.$3-**')
          : null;

        return new Response(JSON.stringify({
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
      },
    },
  },
});
