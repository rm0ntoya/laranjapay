import { createFileRoute } from '@tanstack/react-router';
import { parseBasicAuth } from '@/lib/api-auth';
import { apiError, makeRequestId } from '@/lib/api-response';

export const Route = createFileRoute('/api/v2/oauth/token')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = parseBasicAuth(request.headers.get('authorization'));
        if (!auth) {
          return apiError('UNAUTHORIZED', 'Credenciais ausentes.', 401);
        }

        const body = await request.text();
        const params = new URLSearchParams(body);
        if (params.get('grant_type') !== 'client_credentials') {
          return apiError('MISSING_REQUIRED_FIELD', 'grant_type deve ser client_credentials.', 400);
        }

        const { db } = await import('@/db/client');
        const { issueToken } = await import('@/services/api-apps');
        const { DomainError } = await import('@/lib/errors');

        try {
          const { accessToken, expiresIn } = await issueToken(db, auth.clientId, auth.clientSecret);
          return new Response(
            JSON.stringify({
              access_token: accessToken,
              expires_in: expiresIn,
              meta: { request_id: makeRequestId(), timestamp: new Date().toISOString() },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        } catch (err) {
          if (err instanceof DomainError) {
            const status = err.code === 'FORBIDDEN' ? 403 : err.code === 'RATE_LIMITED' ? 429 : 401;
            return apiError(err.code, err.message, status);
          }
          throw err;
        }
      },
    },
  },
});
