import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, makeRequestId } from '@/lib/api-response';
import { db } from '@/db/client';

// Códigos de DomainError que createPartnerAccount (src/services/partner-accounts.ts) lança
// por erro de VALIDAÇÃO DE INPUT do parceiro/titular — seguros de devolver como 422 com a
// mensagem real. Qualquer outro código (ex.: CONFIGURATION_ERROR de createApp quando
// APP_ENCRYPTION_KEY está ausente) é falha interna do servidor e NUNCA deve ser exposta a um
// chamador externo — ver uso abaixo, onde o catch relança para o 500 genérico do framework.
const KNOWN_PARTNER_ACCOUNT_VALIDATION_CODES = new Set([
  'PARTNER_NOT_ENABLED',
  'INVALID_CPF',
  'INVALID_EMAIL',
  'INVALID_NAME',
]);

export function isKnownPartnerAccountValidationError(code: string): boolean {
  return KNOWN_PARTNER_ACCOUNT_VALIDATION_CODES.has(code);
}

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

        // Chaveado pelo DONO da conta parceira (authed.app.userId), não pelo app individual
        // (authed.app.id): qualquer usuário pode criar múltiplos apps de API livremente
        // (self-service, sem limite de quantidade), então chavear por app.id permitiria a um
        // parceiro malicioso multiplicar sua cota efetiva criando vários apps.
        const { checkRateLimit } = await import('@/lib/server/rate-limit');
        if (!checkRateLimit(`partner-accounts:${authed.app.userId}`, { limit: 30, windowMs: 3_600_000 })) {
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

          // Auditoria best-effort (registro de compliance de criação de conta via API) — nunca
          // pode bloquear/atrasar a resposta ao parceiro nem falhar a criação já concluída.
          void (async () => {
            const { registrarAuditLog } = await import('@/services/admin/access');
            const { clientIpFrom } = await import('@/lib/server/rate-limit');
            await registrarAuditLog(db, {
              adminUserId: authed.app.userId,
              action: 'partner.account.create',
              entityType: 'user',
              entityId: r.userId,
              newValue: {
                email: r.email,
                username: r.username,
                apiAppId: authed.app.id,
                ip: clientIpFrom(request.headers),
                userAgent: request.headers.get('user-agent'),
              },
            });
          })().catch((err) => console.error('[partner/accounts] audit log falhou', String(err)));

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
            cashout_enabled: false,
            request_id: makeRequestId(),
            timestamp: new Date().toISOString(),
          }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        } catch (err) {
          // ConflictError extends DomainError — checar primeiro para não cair no ramo genérico.
          if (err instanceof ConflictError) return apiError('DUPLICATE_ACCOUNT', err.message, 409);
          // Allowlist explícito dos códigos de VALIDAÇÃO de input que createPartnerAccount
          // realmente lança (confirmado lendo partner-accounts.ts) — seguros de expor ao
          // parceiro chamador. Qualquer outro DomainError (ex.: CONFIGURATION_ERROR vindo de
          // createApp quando APP_ENCRYPTION_KEY está ausente) é problema interno do nosso lado,
          // não do parceiro: relança para cair no catch-all genérico de 500 do framework, que
          // não vaza mensagem/detalhe nenhum a um chamador externo.
          if (err instanceof DomainError && isKnownPartnerAccountValidationError(err.code)) {
            return apiError(err.code, err.message, 422);
          }
          throw err;
        }
      },
    },
  },
});
