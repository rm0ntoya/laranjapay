import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/security/pin')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Mesmo raciocínio de delete-account: definir/trocar o PIN de transação é um fluxo
        // exclusivamente mobile — só o próprio usuário logado no app pode gerenciar o segundo
        // fator da própria conta, nunca um API app (server-to-server) em nome de outro userId.
        if (authed.kind !== 'mobile') {
          return apiError('FORBIDDEN', 'Endpoint disponível apenas para autenticação mobile.', 403);
        }

        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const { pin, currentPin } = body;
        if (typeof pin !== 'string' || !pin) {
          return apiError('MISSING_REQUIRED_FIELD', 'pin é obrigatório.', 400);
        }
        if (currentPin !== undefined && typeof currentPin !== 'string') {
          return apiError('MISSING_REQUIRED_FIELD', 'currentPin deve ser uma string.', 400);
        }

        const { DomainError, SecurityKeyError, SecurityKeyLockedError } = await import('@/lib/errors');
        const { changeSecurityKey } = await import('@/services/security-key');

        try {
          // authed.userId vem do JWT verificado — nunca do body, então não há como um usuário
          // trocar o PIN de outra pessoa via este endpoint.
          await changeSecurityKey(db, authed.userId, { pin, pinAtual: currentPin });
          return apiSuccess({ message: 'PIN atualizado' });
        } catch (err) {
          if (err instanceof SecurityKeyLockedError) {
            return apiError('SECURITY_KEY_LOCKED', err.message, 401);
          }
          if (err instanceof SecurityKeyError) {
            return apiError('INVALID_SECURITY_KEY', err.message, 401);
          }
          if (err instanceof DomainError) {
            const statusMap: Record<string, number> = {
              INVALID_KEY_FORMAT: 422,
              WEAK_KEY: 422,
              CURRENT_KEY_REQUIRED: 401,
            };
            const codeMap: Record<string, string> = {
              INVALID_KEY_FORMAT: 'INVALID_PIN_FORMAT',
              WEAK_KEY: 'INVALID_PIN_FORMAT',
              CURRENT_KEY_REQUIRED: 'INVALID_SECURITY_KEY',
            };
            const statusCode = statusMap[err.code] ?? 400;
            const code = codeMap[err.code] ?? err.code;
            return apiError(code, err.message, statusCode);
          }
          throw err;
        }
      },
    },
  },
});
