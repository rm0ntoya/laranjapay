import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const getActiveAnnouncementFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getAnuncioAtivo } = await import('@/services/announcements');
    const anuncio = await getAnuncioAtivo(getDb(), context.userId);
    if (!anuncio) return null;
    return { id: anuncio.id, message: anuncio.message };
  });

export const dismissAnnouncementFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { dismissAnuncio } = await import('@/services/announcements');
    await dismissAnuncio(getDb(), context.userId, data.id);
    return { ok: true as const };
  });
