import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const getTutorialCatalogFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { getCatalog } = await import('@/services/tutorials');
  return getCatalog(getDb());
});

export const getTutorialVideoFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ videoId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getVideo } = await import('@/services/tutorials');
    return getVideo(getDb(), data.videoId);
  });

export const saveTutorialProgressFn = createServerFn({ method: 'POST' }).middleware([authMiddleware])
  .inputValidator(z.object({ videoId: z.string().uuid(), seconds: z.number().int().min(0), watched: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { checkRateLimit } = await import('@/lib/server/rate-limit');
    if (!checkRateLimit(`tutorial-progress:${context.userId}`, { limit: 60, windowMs: 60_000 })) return { ok: false };
    const { getDb } = await import('@/lib/server/db.server');
    const { saveProgress } = await import('@/services/tutorials');
    await saveProgress(getDb(), context.userId, data.videoId, data.seconds, data.watched);
    return { ok: true };
  });

export const getMyTutorialProgressFn = createServerFn({ method: 'GET' }).middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getMyProgress } = await import('@/services/tutorials');
    return getMyProgress(getDb(), context.userId);
  });
