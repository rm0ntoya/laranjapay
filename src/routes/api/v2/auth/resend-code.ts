import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

const bodySchema = z.object({ email: z.string().email() });

export const Route = createFileRoute('/api/v2/auth/resend-code')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let raw: unknown;
        try { raw = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const parsed = bodySchema.safeParse(raw);
        if (!parsed.success) {
          return apiError('MISSING_REQUIRED_FIELD', 'email é obrigatório.', 400);
        }

        const { resendCodeMobile } = await import('@/services/mobile-auth-flows');
        // sempre 200 — não revela se a conta existe, se já está verificada, ou se o rate
        // limit foi atingido (comportamento idêntico em todos os casos).
        await resendCodeMobile(db, parsed.data);
        return apiSuccess({ message: 'se a conta existir, um novo código foi enviado' });
      },
    },
  },
});
