import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/devices/$token')({
  server: {
    handlers: {
      DELETE: async ({ request, params }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Mesmo raciocínio do POST de registro: remover push token é uma ação pessoal do
        // usuário logado no app sobre o PRÓPRIO aparelho.
        if (authed.kind !== 'mobile') {
          return apiError('FORBIDDEN', 'Endpoint disponível apenas para autenticação mobile.', 403);
        }

        // O expo_token (ex.: "ExponentPushToken[xxxxxxxx]") contém colchetes — o client precisa
        // mandar encodeURIComponent no path; decodifica de volta aqui antes de usar.
        let expoToken: string;
        try { expoToken = decodeURIComponent(params.token); } catch { return apiError('MISSING_REQUIRED_FIELD', 'token inválido.', 400); }
        if (!expoToken.trim()) return apiError('MISSING_REQUIRED_FIELD', 'token é obrigatório.', 400);

        const { removePushToken } = await import('@/services/push');
        // authed.userId vem do JWT verificado — a query já filtra por userId, então não há
        // como um usuário remover o token de outra pessoa via este endpoint (delete vira no-op).
        await removePushToken(db, authed.userId, expoToken);

        return apiSuccess({ message: 'token removido' });
      },
    },
  },
});
