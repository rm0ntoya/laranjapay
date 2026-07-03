import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

const bodySchema = z.object({ email: z.string().email() });

export const Route = createFileRoute('/api/v2/auth/forgot-password')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let raw: unknown;
        try { raw = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const parsed = bodySchema.safeParse(raw);
        if (!parsed.success) {
          return apiError('MISSING_REQUIRED_FIELD', 'email é obrigatório.', 400);
        }

        const { forgotPasswordMobile } = await import('@/services/mobile-auth-flows');
        // sempre 200 — anti-enumeração de conta, mesmo padrão do requestPasswordResetFn web.
        await forgotPasswordMobile(db, parsed.data);
        return apiSuccess({ message: 'se a conta existir, um código de reset foi enviado' });
      },
    },
  },
});
