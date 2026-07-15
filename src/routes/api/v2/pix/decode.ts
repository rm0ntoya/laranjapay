import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/pix/decode')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Decodificar um copia-e-cola é uma leitura pessoal do app (escanear QR antes de pagar) —
        // mesmo raciocínio mobile-only dos outros endpoints da Task 0.x.
        if (authed.kind !== 'mobile') {
          return apiError('FORBIDDEN', 'Endpoint disponível apenas para autenticação mobile.', 403);
        }

        let body: Record<string, unknown>;
        try { body = await request.json(); } catch { return apiError('MISSING_REQUIRED_FIELD', 'Body JSON inválido.', 400); }

        const { emv } = body;
        if (typeof emv !== 'string' || !emv.trim()) {
          return apiError('MISSING_REQUIRED_FIELD', 'emv é obrigatório.', 400);
        }

        const { centsToReais } = await import('@/adapters/money');
        const { getPixProvider } = await import('@/lib/payments/instance');
        // decode() é decodificação de payload EMV/copia-e-cola — não é uma operação de dinheiro
        // amarrada a uma carteira específica, então o contrato não recebe `wallet`. MAS não é um
        // parse local (puramente EMV) igual em qualquer provedor: é uma chamada de API real ao
        // provedor. Só a GGPix implementa isso —`onlyup/real.ts`.decode() lança explicitamente
        // "onlyup: decode QR não suportado — use GGPix para decodificar", e o mock da OnlyUp
        // (`onlyup/mock.ts`) também lança. GGPix é o único provedor que decodifica de fato, real
        // ou mockado — por isso é a escolha fixa aqui, não um "default arbitrário".
        const pix = await getPixProvider('ggpix');

        try {
          const result = await pix.decode(emv);
          return apiSuccess({
            key: result.pixKey ?? undefined,
            name: result.beneficiaryName || undefined,
            amount: result.amountCents != null ? centsToReais(result.amountCents) : undefined,
            // DecodeResult (src/lib/payments/types.ts) não tem um campo de descrição/txid — só
            // beneficiaryName, city, amountCents, pixKey, institution. Não há dado real pra
            // preencher `description`; fica de fora da resposta (undefined) em vez de inventado.
          });
        } catch {
          return apiError('INVALID_QR_CODE', 'Não foi possível decodificar o código PIX informado.', 422);
        }
      },
    },
  },
});
