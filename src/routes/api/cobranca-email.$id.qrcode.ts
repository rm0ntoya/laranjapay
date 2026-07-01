import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

/** Endpoint público (sem auth) que renderiza o QR code PIX de uma cobrança como PNG —
 *  usado como <img src=...> dentro do email de "Cobrar por Email" (compatibilidade de
 *  cliente de email não confia em data-URI renderizado no client). IDs são UUIDs
 *  praticamente impossíveis de adivinhar, então não expomos nada sensível aqui. */
export const Route = createFileRoute('/api/cobranca-email/$id/qrcode')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { getDb } = await import('@/lib/server/db.server');
        const { getCobrancaById } = await import('@/services/cobranca');
        const cob = await getCobrancaById(getDb(), params.id);
        if (!cob || !cob.qrCode) return new Response('not found', { status: 404 });

        const QRCode = (await import('qrcode')).default;
        const buffer = await QRCode.toBuffer(cob.qrCode, { margin: 1, width: 400 });
        return new Response(new Uint8Array(buffer), {
          status: 200,
          headers: {
            'Content-Type': 'image/png',
            'Cache-Control': 'public, max-age=3600',
          },
        });
      },
    },
  },
});
