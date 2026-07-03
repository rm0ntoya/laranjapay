import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

// Mapa de códigos de DomainError pra status HTTP — mesmo raciocínio de
// transactions/cashout.ts. RATE_LIMITED (novo aqui) é o rate limit de 5min entre
// cobranças por email; NOT_VERIFIED é o gate de KYC/verificação (`assertVerified`);
// os demais vêm de `criarCobranca` (src/services/cobranca.ts).
const STATUS_MAP: Record<string, number> = {
  NOT_VERIFIED: 403,
  RATE_LIMITED: 429,
  INVALID_AMOUNT: 422,
  AMOUNT_BELOW_MIN: 422,
  INVALID_EMAIL: 422,
  INVALID_PAYER_DOCUMENT: 422,
  INVALID_PAYER_NAME: 422,
};

export const Route = createFileRoute('/api/v2/cobranca/email')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // "Cobrar por Email" é uma ação pessoal do usuário logado no app (cria cobrança em nome
        // da PRÓPRIA conta) — mesmo raciocínio mobile-only dos outros endpoints da Task 0.x.
        if (authed.kind !== 'mobile') {
          return apiError('FORBIDDEN', 'Endpoint disponível apenas para autenticação mobile.', 403);
        }

        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const { amount, recipient_email, description, primary_color, accent_color, wallet: walletInput, reminders_enabled } = body;

        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
          return apiError('INVALID_AMOUNT', 'Campo amount obrigatório e positivo.', 422);
        }
        if (typeof recipient_email !== 'string' || !recipient_email.trim()) {
          return apiError('MISSING_REQUIRED_FIELD', 'recipient_email é obrigatório.', 400);
        }
        if (description !== undefined && (typeof description !== 'string' || description.length > 140)) {
          return apiError('INVALID_DESCRIPTION', 'description deve ter no máximo 140 caracteres.', 422);
        }

        let wallet: 'onlyup' | 'ggpix' = 'onlyup';
        if (walletInput !== undefined) {
          if (walletInput !== 'onlyup' && walletInput !== 'ggpix') {
            return apiError('INVALID_WALLET', 'wallet deve ser onlyup ou ggpix.', 422);
          }
          wallet = walletInput;
        }

        const { DomainError } = await import('@/lib/errors');
        const { criarCobrancaPorEmail } = await import('@/services/cobranca-envio');

        try {
          const result = await criarCobrancaPorEmail(db, authed.userId, {
            valorReais: amount,
            recipientEmail: recipient_email,
            descricao: typeof description === 'string' ? description : undefined,
            primaryColor: typeof primary_color === 'string' ? primary_color : undefined,
            accentColor: typeof accent_color === 'string' ? accent_color : undefined,
            wallet,
            remindersEnabled: reminders_enabled === undefined ? true : !!reminders_enabled,
          });

          return apiSuccess({
            id: result.id,
            amount: result.valor,
            recipient_email: result.recipientEmail,
            description: result.descricao,
            status: result.status,
            created_at: result.createdAt,
            email_sent: result.emailSent,
          });
        } catch (err) {
          if (err instanceof DomainError) {
            return apiError(err.code, err.message, STATUS_MAP[err.code] ?? 422);
          }
          throw err;
        }
      },
    },
  },
});
