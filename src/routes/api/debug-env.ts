import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

export const Route = createFileRoute('/api/debug-env')({
  server: {
    handlers: {
      GET: async () => {
        return new Response(JSON.stringify({ APP_URL: process.env.APP_URL ?? null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    },
  },
});
