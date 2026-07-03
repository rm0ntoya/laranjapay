import { createFileRoute } from '@tanstack/react-router';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/auth/login')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const { email, password, twoFactorCode } = body;
        if (typeof email !== 'string' || !email.trim()) {
          return apiError('MISSING_REQUIRED_FIELD', 'email é obrigatório.', 400);
        }
        if (typeof password !== 'string' || !password) {
          return apiError('MISSING_REQUIRED_FIELD', 'password é obrigatório.', 400);
        }

        const { DomainError } = await import('@/lib/errors');
        const { mobileLogin } = await import('@/services/mobile-auth');

        try {
          const result = await mobileLogin(db, {
            email,
            password,
            twoFactorCode: typeof twoFactorCode === 'string' ? twoFactorCode : undefined,
            deviceInfo: request.headers.get('user-agent') ?? undefined,
          });

          return apiSuccess({
            access_token: result.accessToken,
            refresh_token: result.refreshToken,
            user: {
              id: result.user.id,
              email: result.user.email,
              fullName: result.user.fullName,
              username: result.user.username,
            },
          });
        } catch (err) {
          if (err instanceof DomainError) {
            // TOTP_REQUIRED (sem code) e TOTP_INVALID (code errado) mapeiam pro MESMO
            // 401 TWO_FACTOR_REQUIRED do contrato — o app mobile só precisa saber "peça o
            // código de novo", não distinguir os dois casos nesta resposta.
            if (err.code === 'TOTP_REQUIRED' || err.code === 'TOTP_INVALID') {
              return apiError('TWO_FACTOR_REQUIRED', 'código 2FA obrigatório ou inválido', 401);
            }
            const statusMap: Record<string, number> = {
              INVALID_CREDENTIALS: 401,
              ACCOUNT_SUSPENDED: 423,
              RATE_LIMITED: 429,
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
