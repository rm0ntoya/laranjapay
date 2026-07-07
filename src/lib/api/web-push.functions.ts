import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const registerWebPushFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { saveSubscription } = await import('@/services/web-push');
    await saveSubscription(getDb(), context.userId, data);
    return { registered: true };
  });

export const unregisterWebPushFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ endpoint: z.string().url() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { removeSubscription } = await import('@/services/web-push');
    await removeSubscription(getDb(), context.userId, data.endpoint);
    return { removed: true };
  });
