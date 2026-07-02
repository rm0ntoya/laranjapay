import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

/** Proxy autenticado (admin-only) que busca o PNG do QR code de conexão da
 *  sessão WhatsApp fixa `admin-broadcast` no serviço EC2
 *  (`GET /sessions/admin-broadcast/qr`), usada pro envio em massa (Plano 2b).
 *  NÃO é server function porque precisa devolver bytes de imagem, não JSON.
 *  A `WHATSAPP_SERVICE_API_KEY` nunca é repassada ao browser — só usada
 *  server-side no header da chamada pro EC2.
 *
 *  Admin-only: guarda manual (getUserId + assertAdmin), mesmo padrão usado em
 *  `api/admin/registrar-schedules.ts` — rota HTTP crua, não dá pra usar
 *  `adminMiddleware` de server function aqui. */
export const Route = createFileRoute('/api/admin/broadcast-whatsapp/qr')({
  server: {
    handlers: {
      GET: async () => {
        const { getUserId } = await import('@/lib/session');
        const userId = await getUserId();
        if (!userId) return new Response('unauthorized', { status: 401 });

        const { getDb } = await import('@/lib/server/db.server');
        const { assertAdmin } = await import('@/services/admin/access');
        try {
          await assertAdmin(getDb(), userId);
        } catch {
          return new Response('forbidden', { status: 403 });
        }

        const serviceUrl = process.env.WHATSAPP_SERVICE_URL;
        if (!serviceUrl) return new Response(JSON.stringify({ error: 'service não configurado' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });

        const sessionId = 'admin-broadcast';

        try {
          const res = await fetch(`${serviceUrl}/sessions/${sessionId}/qr`, {
            method: 'GET',
            headers: { 'x-api-key': process.env.WHATSAPP_SERVICE_API_KEY ?? '' },
            signal: AbortSignal.timeout(10000),
          });

          if (!res.ok) {
            return new Response(JSON.stringify({ error: 'qr indisponível' }), {
              status: 502,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const buffer = await res.arrayBuffer();
          return new Response(new Uint8Array(buffer), {
            status: 200,
            headers: {
              'Content-Type': 'image/png',
              'Cache-Control': 'no-store',
            },
          });
        } catch {
          return new Response(JSON.stringify({ error: 'falha ao buscar qr' }), {
            status: 502,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      },
    },
  },
});
