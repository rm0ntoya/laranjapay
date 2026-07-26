import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const getPublicScriptsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { listActiveScripts } = await import('@/services/scripts');
  return listActiveScripts(getDb());
});

export const getScriptBySlugFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ slug: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getActiveScriptBySlug } = await import('@/services/scripts');
    return getActiveScriptBySlug(getDb(), data.slug);
  });
