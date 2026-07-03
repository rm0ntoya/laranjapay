import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

const bodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  fullName: z.string().max(140).optional(),
  cpf: z.string().min(1),
});

export const Route = createFileRoute('/api/v2/auth/register')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let raw: unknown;
        try { raw = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const parsed = bodySchema.safeParse(raw);
        if (!parsed.success) {
          return apiError('MISSING_REQUIRED_FIELD', 'email, password e cpf são obrigatórios.', 400);
        }

        const { DomainError } = await import('@/lib/errors');
        const { registerMobile } = await import('@/services/mobile-auth-flows');

        try {
          const result = await registerMobile(db, parsed.data);
          return apiSuccess({ user_id: result.userId, verification_required: true }, undefined, 201);
        } catch (err) {
          if (err instanceof DomainError) {
            const statusMap: Record<string, number> = {
              EMAIL_IN_USE: 409,
              CPF_IN_USE: 409,
              CONFLICT: 409,
              WEAK_PASSWORD: 422,
              INVALID_CPF: 422,
              INVALID_USERNAME: 422,
              INVALID_INPUT: 422,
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
