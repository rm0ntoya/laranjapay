import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

const bodySchema = z.object({
  email: z.string().email(),
  code: z.string().min(1),
  // mesma regra do web (confirmPasswordResetFn / signup): mínimo de 8 caracteres.
  newPassword: z.string().min(8),
});

export const Route = createFileRoute('/api/v2/auth/reset-password')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let raw: unknown;
        try { raw = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const parsed = bodySchema.safeParse(raw);
        if (!parsed.success) {
          // só é WEAK_PASSWORD se newPassword FOI enviado (string) e é curto demais — campo
          // ausente é MISSING_REQUIRED_FIELD (400), não confundir os dois casos.
          const rawNewPassword = (raw as Record<string, unknown> | null)?.newPassword;
          if (typeof rawNewPassword === 'string' && rawNewPassword.length < 8) {
            return apiError('WEAK_PASSWORD', 'a nova senha deve ter ao menos 8 caracteres', 422);
          }
          return apiError('MISSING_REQUIRED_FIELD', 'email, code e newPassword são obrigatórios.', 400);
        }

        const { DomainError } = await import('@/lib/errors');
        const { resetPasswordMobile } = await import('@/services/mobile-auth-flows');

        try {
          await resetPasswordMobile(db, parsed.data);
          return apiSuccess({ message: 'senha alterada' });
        } catch (err) {
          if (err instanceof DomainError) {
            const statusMap: Record<string, number> = { INVALID_CODE: 401, RATE_LIMITED: 429 };
            const statusCode = statusMap[err.code] ?? 400;
            return apiError(err.code, err.message, statusCode);
          }
          throw err;
        }
      },
    },
  },
});
