import { createFileRoute } from '@tanstack/react-router';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/auth/refresh')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const { refresh_token } = body;
        if (typeof refresh_token !== 'string' || !refresh_token) {
          return apiError('MISSING_REQUIRED_FIELD', 'refresh_token é obrigatório.', 400);
        }

        const { DomainError } = await import('@/lib/errors');
        const { mobileRefresh } = await import('@/services/mobile-auth');

        try {
          const result = await mobileRefresh(db, refresh_token, request.headers.get('user-agent') ?? undefined);
          return apiSuccess({
            access_token: result.accessToken,
            refresh_token: result.refreshToken,
          });
        } catch (err) {
          if (err instanceof DomainError) {
            const statusCode = err.code === 'REFRESH_INVALID' ? 401 : 400;
            return apiError(err.code, err.message, statusCode);
          }
          throw err;
        }
      },
    },
  },
});
