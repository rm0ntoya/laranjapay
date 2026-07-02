import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

/** Proxy autenticado por cookie de sessão que busca o PNG do QR code de
 *  conexão WhatsApp do usuário no serviço EC2 (`GET /sessions/u-<userId>/qr`).
 *  NÃO é server function porque precisa devolver bytes de imagem, não JSON.
 *  A `WHATSAPP_SERVICE_API_KEY` nunca é repassada ao browser — só usada
 *  server-side no header da chamada pro EC2. */
export const Route = createFileRoute('/api/user-whatsapp/qr')({
  server: {
    handlers: {
      GET: async () => {
        const { getUserId } = await import('@/lib/session');
        const userId = await getUserId();
        if (!userId) return new Response('unauthorized', { status: 401 });

        const serviceUrl = process.env.WHATSAPP_SERVICE_URL;
        if (!serviceUrl) return new Response(JSON.stringify({ error: 'service não configurado' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        });

        const sessionId = `u-${userId}`;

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
