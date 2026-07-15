import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const moduleInput = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional(),
});

const videoInput = z.object({
  moduleId: z.string().uuid(),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(2000).optional(),
  youtubeUrl: z.string().min(1),
  durationSeconds: z.number().int().positive().optional(),
  thumbAssetId: z.string().uuid().optional(),
});

const moduleUpdateInput = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(500).optional(),
  published: z.boolean().optional(),
});

const videoUpdateInput = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(2000).optional(),
  youtubeUrl: z.string().min(1).optional(),
  durationSeconds: z.number().int().positive().optional(),
  thumbAssetId: z.string().uuid().optional(),
  published: z.boolean().optional(),
});

const direction = z.enum(['up', 'down']);

export const adminListTutorialsFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { adminListTutorials } = await import('@/services/tutorials');
    return adminListTutorials(getDb());
  });

export const adminCreateModuleFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(moduleInput)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { createModule } = await import('@/services/tutorials');
    return createModule(getDb(), {
      title: data.title,
      description: data.description,
    });
  });

export const adminUpdateModuleFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    id: z.string().uuid(),
    ...moduleUpdateInput.shape,
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { updateModule } = await import('@/services/tutorials');
    await updateModule(getDb(), data.id, {
      title: data.title,
      description: data.description,
      published: data.published,
    });
    return { ok: true };
  });

export const adminDeleteModuleFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { deleteModule } = await import('@/services/tutorials');
    return deleteModule(getDb(), data.id);
  });

export const adminMoveModuleFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid(), direction }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { moveModule } = await import('@/services/tutorials');
    await moveModule(getDb(), data.id, data.direction);
    return { ok: true };
  });

export const adminCreateVideoFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(videoInput)
  .handler(async ({ data }) => {
    const { parseYoutubeId } = await import('@/lib/tutorials/youtube');
    const { DomainError } = await import('@/lib/errors');
    const youtubeId = parseYoutubeId(data.youtubeUrl);
    if (!youtubeId) {
      throw new DomainError('URL do YouTube inválida', 'INVALID_YOUTUBE_URL');
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { createVideo } = await import('@/services/tutorials');
    return createVideo(getDb(), {
      moduleId: data.moduleId,
      title: data.title,
      description: data.description,
      youtubeId,
      durationSeconds: data.durationSeconds,
      thumbAssetId: data.thumbAssetId,
    });
  });

export const adminUpdateVideoFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    id: z.string().uuid(),
    ...videoUpdateInput.shape,
  }))
  .handler(async ({ data }) => {
    let youtubeId: string | undefined;
    if (data.youtubeUrl !== undefined) {
      const { parseYoutubeId } = await import('@/lib/tutorials/youtube');
      const { DomainError } = await import('@/lib/errors');
      const parsed = parseYoutubeId(data.youtubeUrl);
      if (!parsed) {
        throw new DomainError('URL do YouTube inválida', 'INVALID_YOUTUBE_URL');
      }
      youtubeId = parsed;
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { updateVideo } = await import('@/services/tutorials');
    await updateVideo(getDb(), data.id, {
      title: data.title,
      description: data.description,
      youtubeId,
      durationSeconds: data.durationSeconds,
      thumbAssetId: data.thumbAssetId,
      published: data.published,
    });
    return { ok: true };
  });

export const adminDeleteVideoFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { deleteVideo } = await import('@/services/tutorials');
    await deleteVideo(getDb(), data.id);
    return { ok: true };
  });

export const adminMoveVideoFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid(), direction }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { moveVideo } = await import('@/services/tutorials');
    await moveVideo(getDb(), data.id, data.direction);
    return { ok: true };
  });
