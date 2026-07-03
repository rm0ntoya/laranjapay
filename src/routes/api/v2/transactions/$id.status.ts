import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';
import { cobrancas, transacoes } from '@/db/schema';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Vocabulário unificado exposto pra mobile — cobre tanto cobrança (cash-in) quanto envio (cash-out). */
type UnifiedStatus = 'pending' | 'paid' | 'expired' | 'processing' | 'completed' | 'failed';

// transacoes.estado (tx_estado) tem mais valores que o vocabulário unificado — mapeia pro mais
// próximo. 'confirmed' é sinônimo legado de 'completed' (mesmo tratamento em achievements.ts e
// admin/transacoes.ts: `inArray(['completed', 'confirmed'])` / `or(eq('confirmed'), eq('completed'))`).
// 'rejected' é tratado como 'failed' (mesma semântica de falha definitiva pro cliente).
const TX_ESTADO_TO_STATUS: Record<string, UnifiedStatus> = {
  pending_payment: 'pending',
  processing: 'processing',
  confirmed: 'completed',
  completed: 'completed',
  failed: 'failed',
  rejected: 'failed',
  expired: 'expired',
};

export const Route = createFileRoute('/api/v2/transactions/$id/status')({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Igual aos outros endpoints mobile-only da Task 0.x: só o próprio usuário logado no app
        // pode consultar o status das PRÓPRIAS transações — nunca um API app em nome de outro userId.
        if (authed.kind !== 'mobile') {
          return apiError('FORBIDDEN', 'Endpoint disponível apenas para autenticação mobile.', 403);
        }

        const id = params.id;
        // Formato inválido de UUID nunca bate com nenhuma linha real — trata igual a "não
        // encontrado" (mesmo código/status de quando o id existe mas é de outro usuário; nunca
        // um 400 diferenciado que ajudaria a enumerar formato de ids válidos).
        if (!UUID_RE.test(id)) {
          return apiError('NOT_FOUND', 'Transação não encontrada.', 404);
        }

        // O :id pode ser tanto uma cobrança (recebimento, criada no cash-in) quanto uma
        // transação de envio (cash-out) — não sabemos de antemão qual tabela. Tenta as duas.
        const [cobranca] = await db.select().from(cobrancas).where(eq(cobrancas.id, id));
        if (cobranca) {
          // 404 (não 403) quando a cobrança existe mas é de outro usuário — não vaza a
          // existência de ids de terceiros pra quem não é dono.
          if (cobranca.userId !== authed.userId) {
            return apiError('NOT_FOUND', 'Transação não encontrada.', 404);
          }
          return apiSuccess({
            status: cobranca.status,
            ...(cobranca.paidAt ? { paid_at: cobranca.paidAt.toISOString() } : {}),
          });
        }

        const [tx] = await db.select().from(transacoes).where(eq(transacoes.id, id));
        if (tx) {
          if (tx.userId !== authed.userId) {
            return apiError('NOT_FOUND', 'Transação não encontrada.', 404);
          }
          // transacoes não tem uma coluna de "paidAt" dedicada (só cobrancas tem) — paid_at
          // fica de fora da resposta pra envio, conforme contrato (`paid_at?`).
          return apiSuccess({
            status: TX_ESTADO_TO_STATUS[tx.estado] ?? 'processing',
          });
        }

        return apiError('NOT_FOUND', 'Transação não encontrada.', 404);
      },
    },
  },
});
