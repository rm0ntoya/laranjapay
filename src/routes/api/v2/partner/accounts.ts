import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, makeRequestId } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/partner/accounts')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Auth mobile (JWT) não se aplica aqui — este endpoint é chamado server-to-server
        // por um app de API pertencente a uma conta parceira habilitada.
        if (authed.kind === 'mobile') return apiError('FORBIDDEN', 'Endpoint disponível apenas para apps de API.', 403);

        let body: Record<string, unknown>;
        try {
          body = await request.json();
        } catch {
          return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400);
        }

        const email = typeof body.email === 'string' ? body.email : '';
        const cpf = typeof body.cpf === 'string' ? body.cpf : '';
        const fullName = typeof body.full_name === 'string' ? body.full_name : '';
        if (!email || !cpf || !fullName) {
          return apiError('MISSING_REQUIRED_FIELD', 'Campos email, cpf e full_name são obrigatórios.', 422);
        }

        const { checkRateLimit } = await import('@/lib/server/rate-limit');
        if (!checkRateLimit(`partner-accounts:${authed.app.id}`, { limit: 30, windowMs: 3_600_000 })) {
          return apiError('RATE_LIMITED', 'Limite de criação de contas atingido, tente mais tarde.', 429);
        }

        const { createPartnerAccount } = await import('@/services/partner-accounts');
        const { ConflictError, DomainError } = await import('@/lib/errors');
        try {
          // createPartnerAccount (Task 3) já dispara o email de setup internamente —
          // NÃO chamar sendPartnerAccountSetupEmail aqui, senão o usuário recebe 2 emails.
          const r = await createPartnerAccount(db, {
            partnerUserId: authed.app.userId,
            email,
            cpf,
            fullName,
            username: typeof body.username === 'string' ? body.username : undefined,
            whatsapp: typeof body.whatsapp === 'string' ? body.whatsapp : undefined,
          });

          // Resposta montada campo a campo (nunca spread do retorno do service) — `r` inclui
          // `setupToken` em claro, que NUNCA pode chegar a um cliente da API: o link de setup
          // já foi enviado por email ao titular da conta.
          return new Response(JSON.stringify({
            success: true,
            account: { id: r.userId, email: r.email, username: r.username },
            api_credentials: {
              client_id: r.app.clientId,
              client_secret: r.app.clientSecret,
              signing_key: r.app.signingKey,
            },
            request_id: makeRequestId(),
            timestamp: new Date().toISOString(),
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        } catch (err) {
          // ConflictError extends DomainError — checar primeiro para não cair no ramo genérico.
          if (err instanceof ConflictError) return apiError('DUPLICATE_ACCOUNT', err.message, 409);
          if (err instanceof DomainError) return apiError(err.code, err.message, 422);
          throw err;
        }
      },
    },
  },
});
