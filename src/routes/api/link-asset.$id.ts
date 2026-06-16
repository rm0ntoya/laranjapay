import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

export const Route = createFileRoute('/api/link-asset/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { getDb } = await import('@/lib/server/db.server');
        const { getAsset } = await import('@/services/link-asset');
        const asset = await getAsset(getDb(), params.id);
        if (!asset) return new Response('not found', { status: 404 });
        return new Response(new Uint8Array(asset.data), {
          status: 200,
          headers: {
            'Content-Type': asset.mime,
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      },
    },
  },
});
