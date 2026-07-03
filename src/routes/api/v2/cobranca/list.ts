import { createFileRoute } from '@tanstack/react-router';
import { verifyBearerToken } from '@/lib/api-auth';
import { apiError, apiSuccess } from '@/lib/api-response';
import { db } from '@/db/client';

export const Route = createFileRoute('/api/v2/cobranca/list')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const authed = await verifyBearerToken(db, request.headers.get('authorization'));
        if (!authed) return apiError('UNAUTHORIZED', 'Token inválido ou expirado.', 401);
        // Listagem das PRÓPRIAS cobranças por email/whatsapp — mesmo raciocínio mobile-only
        // dos outros endpoints da Task 0.x.
        if (authed.kind !== 'mobile') {
          return apiError('FORBIDDEN', 'Endpoint disponível apenas para autenticação mobile.', 403);
        }

        // ?channel=email|whatsapp filtra por canal; omitido mescla os dois (últimas 50 de
        // cada, reordenadas juntas) — útil pro app mostrar um feed único de "cobranças enviadas".
        const channel = new URL(request.url).searchParams.get('channel');
        if (channel !== null && channel !== 'email' && channel !== 'whatsapp') {
          return apiError('INVALID_CHANNEL', 'channel deve ser email ou whatsapp.', 422);
        }

        const { listarCobrancasPorEmail, listarCobrancasPorWhatsapp } = await import('@/services/cobranca-envio');

        const emailItems = channel === 'whatsapp' ? [] : (await listarCobrancasPorEmail(db, authed.userId)).map((r) => ({
          id: r.id,
          channel: 'email' as const,
          amount: r.valorReais,
          description: r.descricao,
          recipient: r.recipientEmail,
          status: r.status,
          created_at: r.createdAt,
          paid_at: r.paidAt,
          sent_at: r.emailSentAt,
        }));

        const whatsappItems = channel === 'email' ? [] : (await listarCobrancasPorWhatsapp(db, authed.userId)).map((r) => ({
          id: r.id,
          channel: 'whatsapp' as const,
          amount: r.valorReais,
          description: r.descricao,
          recipient: r.recipientPhone,
          status: r.status,
          created_at: r.createdAt,
          paid_at: r.paidAt,
          sent_at: r.whatsappSentAt,
        }));

        const items = [...emailItems, ...whatsappItems]
          .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
          .slice(0, 50);

        return apiSuccess({ items });
      },
    },
  },
});
