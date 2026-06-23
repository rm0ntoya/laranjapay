import { createFileRoute, redirect } from '@tanstack/react-router';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

const registrarCliqueAfiliadoFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ code: z.string().min(1) }))
  .handler(async ({ data }) => {
    try {
      const { createHash, randomUUID } = await import('node:crypto');
      const { getDb } = await import('@/lib/server/db.server');
      const { getAfiliadoByCode, registrarClique } = await import('@/services/affiliate');
      const { getRequestHeaders, setCookie } = await import('@tanstack/react-start/server');
      const { clientIpFrom } = await import('@/lib/server/rate-limit');

      const db = getDb();
      const aff = await getAfiliadoByCode(db, data.code);
      if (aff && aff.status === 'active') {
        const headers = getRequestHeaders();
        const ip = clientIpFrom(headers);
        const userAgent = String((headers as unknown as Record<string, string | undefined>)['user-agent'] ?? '');
        const ipHash = createHash('sha256').update(ip).digest('hex');
        const cookieId = randomUUID();

        await registrarClique(db, {
          affiliateId: aff.id,
          ipHash,
          userAgent,
          landingPage: '/',
          cookieId,
        });

        setCookie('lp_ref', JSON.stringify({ code: aff.code, cookieId }), {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          path: '/',
          maxAge: aff.cookieDays * 86400,
        });
      }
    } catch (err) {
      console.error('[r/:code] falha ao registrar clique de afiliado', String(err));
    }
    return { ok: true as const };
  });

export const Route = createFileRoute('/r/$code')({
  beforeLoad: async ({ params }) => {
    await registrarCliqueAfiliadoFn({ data: { code: params.code } });
    throw redirect({ to: '/' });
  },
});
