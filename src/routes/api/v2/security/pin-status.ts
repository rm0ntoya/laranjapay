import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';
import { securityKeys } from '@/db/schema';

export const Route = createFileRoute('/api/v2/security/pin-status')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Mesmo raciocínio de delete-account: o PIN de transação é dado pessoal exclusivo do
        // usuário logado no app — não faz sentido um API app (server-to-server) consultar/gerenciar
        // o PIN em nome de um userId arbitrário.
        if (authed.kind !== 'mobile') {
          return apiError('FORBIDDEN', 'Endpoint disponível apenas para autenticação mobile.', 403);
        }

        const [row] = await db
          .select({ userId: securityKeys.userId })
          .from(securityKeys)
          .where(eq(securityKeys.userId, authed.userId));

        return apiSuccess({ pin_set: !!row });
      },
    },
  },
});
