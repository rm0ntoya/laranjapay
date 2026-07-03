import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/auth/delete-account')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Ao contrário dos outros endpoints v2 (que ainda só aceitam token opaco de API app),
        // deleção de conta É exclusivamente um fluxo mobile: só o próprio usuário logado no app
        // pode excluir a própria conta — não faz sentido um API app (server-to-server) chamar
        // isto em nome de um userId arbitrário.
        if (authed.kind !== 'mobile') {
          return apiError('FORBIDDEN', 'Endpoint disponível apenas para autenticação mobile.', 403);
        }

        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const { password } = body;
        if (typeof password !== 'string' || !password) {
          return apiError('MISSING_REQUIRED_FIELD', 'password é obrigatório.', 400);
        }

        const { DomainError } = await import('@/lib/errors');
        const { deleteAccount } = await import('@/services/account-deletion');

        try {
          // authed.userId vem do JWT verificado (verifyBearerToken) — nunca do body, então não
          // há como um usuário excluir a conta de outra pessoa via este endpoint.
          await deleteAccount(db, authed.userId, password);
          return apiSuccess({ message: 'conta excluída' });
        } catch (err) {
          if (err instanceof DomainError) {
            const statusMap: Record<string, number> = {
              INVALID_CREDENTIALS: 401,
              BALANCE_NOT_ZERO: 409,
              NOT_FOUND: 404,
            };
            const statusCode = statusMap[err.code] ?? 400;
            return apiError(err.code, err.message, statusCode);
          }
          throw err;
        }
      },
    },
  },
});
