import { createFileRoute } from '@tanstack/react-router';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/auth/logout')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const { refresh_token } = body;
        if (typeof refresh_token !== 'string' || !refresh_token) {
          return apiError('MISSING_REQUIRED_FIELD', 'refresh_token é obrigatório.', 400);
        }

        const { mobileLogout } = await import('@/services/mobile-auth');
        // Idempotente por design (mobileLogout não lança pra token já revogado/inexistente) —
        // não vaza se o refresh_token era válido ou não.
        await mobileLogout(db, refresh_token);

        return apiSuccess({ message: 'logout realizado' });
      },
    },
  },
});
