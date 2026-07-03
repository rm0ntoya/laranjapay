import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/devices/')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Registrar push token é um fluxo exclusivamente mobile — mesmo raciocínio dos outros
        // endpoints da Task 0.x: só o próprio usuário logado no app registra o PRÓPRIO aparelho,
        // nunca um API app (server-to-server) em nome de um userId arbitrário.
        if (authed.kind !== 'mobile') {
          return apiError('FORBIDDEN', 'Endpoint disponível apenas para autenticação mobile.', 403);
        }

        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const { expo_token, device_info } = body;
        if (typeof expo_token !== 'string' || !expo_token.trim()) {
          return apiError('MISSING_REQUIRED_FIELD', 'expo_token é obrigatório.', 400);
        }
        if (device_info !== undefined && typeof device_info !== 'string') {
          return apiError('MISSING_REQUIRED_FIELD', 'device_info deve ser uma string.', 400);
        }

        const { registerPushToken } = await import('@/services/push');
        // authed.userId vem do JWT verificado — nunca do body, então não há como um usuário
        // registrar um token em nome de outra pessoa via este endpoint.
        await registerPushToken(db, authed.userId, expo_token.trim(), device_info);

        return apiSuccess({ message: 'token registrado' });
      },
    },
  },
});
