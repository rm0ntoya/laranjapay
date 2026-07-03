import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

const bodySchema = z.object({
  email: z.string().email(),
  code: z.string().min(1),
});

export const Route = createFileRoute('/api/v2/auth/verify-email')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let raw: unknown;
        try { raw = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const parsed = bodySchema.safeParse(raw);
        if (!parsed.success) {
          return apiError('MISSING_REQUIRED_FIELD', 'email e code são obrigatórios.', 400);
        }

        const { DomainError } = await import('@/lib/errors');
        const { verifyEmailMobile } = await import('@/services/mobile-auth-flows');

        try {
          await verifyEmailMobile(db, parsed.data);
          return apiSuccess({ message: 'e-mail verificado' });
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
