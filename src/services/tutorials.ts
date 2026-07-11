import { and, asc, eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import {
  tutorialModules,
  tutorialVideos,
  tutorialProgress,
  type TutorialModule,
  type TutorialVideo,
} from '@/db/schema';
import { NotFoundError } from '@/lib/errors';

export interface CatalogVideo {
  id: string;
  title: string;
  durationSeconds: number | null;
  youtubeId: string;
  thumbAssetId: string | null;
  sortOrder: number;
}
export interface CatalogModule {
  id: string;
  title: string;
  description: string | null;
  videos: CatalogVideo[];
}
export interface VideoDetail {
  video: TutorialVideo;
  moduleTitle: string;
  moduleId: string;
  siblings: CatalogVideo[];
}

function toCatalogVideo(v: TutorialVideo): CatalogVideo {
  return {
    id: v.id,
    title: v.title,
    durationSeconds: v.durationSeconds,
    youtubeId: v.youtubeId,
    thumbAssetId: v.thumbAssetId,
    sortOrder: v.sortOrder,
  };
}

/** Catálogo público: só módulos published com pelo menos um vídeo published, ordenados por sortOrder. */
export async function getCatalog(db: DB): Promise<CatalogModule[]> {
  const modules = await db
    .select()
    .from(tutorialModules)
    .where(eq(tutorialModules.published, true))
    .orderBy(asc(tutorialModules.sortOrder));
  const videos = await db
    .select()
    .from(tutorialVideos)
    .where(eq(tutorialVideos.published, true))
    .orderBy(asc(tutorialVideos.moduleId), asc(tutorialVideos.sortOrder));

  const videosByModule = new Map<string, TutorialVideo[]>();
  for (const v of videos) {
    const list = videosByModule.get(v.moduleId) ?? [];
    list.push(v);
    videosByModule.set(v.moduleId, list);
  }

  return modules
    .map((m) => ({
      id: m.id,
      title: m.title,
      description: m.description,
      videos: (videosByModule.get(m.id) ?? []).map(toCatalogVideo),
    }))
    .filter((m) => m.videos.length > 0);
}

/** Detalhe de um vídeo público: vídeo e módulo precisam estar published, senão null. */
export async function getVideo(db: DB, videoId: string): Promise<VideoDetail | null> {
  const [row] = await db
    .select({ video: tutorialVideos, module: tutorialModules })
    .from(tutorialVideos)
    .innerJoin(tutorialModules, eq(tutorialVideos.moduleId, tutorialModules.id))
    .where(
      and(
        eq(tutorialVideos.id, videoId),
        eq(tutorialVideos.published, true),
        eq(tutorialModules.published, true),
      ),
    );
  if (!row) return null;

  const siblings = await db
    .select()
    .from(tutorialVideos)
    .where(and(eq(tutorialVideos.moduleId, row.module.id), eq(tutorialVideos.published, true)))
    .orderBy(asc(tutorialVideos.sortOrder));

  return {
    video: row.video,
    moduleTitle: row.module.title,
    moduleId: row.module.id,
    siblings: siblings.map(toCatalogVideo),
  };
}

/** Upsert de progresso. `watched` é terminal: uma vez true, nunca regride pra false
 *  (mesmo que a chamada seguinte mande watched:false). Vídeo inexistente (FK violation)
 *  é no-op silencioso — não é erro do usuário, é o vídeo ter sido apagado. */
export async function saveProgress(
  db: DB,
  userId: string,
  videoId: string,
  seconds: number,
  watched: boolean,
): Promise<void> {
  try {
    await db
      .insert(tutorialProgress)
      .values({ userId, videoId, seconds, watched, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [tutorialProgress.userId, tutorialProgress.videoId],
        set: {
          seconds,
          watched: sql`${tutorialProgress.watched} OR excluded.watched`,
          updatedAt: new Date(),
        },
      });
  } catch (err) {
    if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23503') {
      return; // FK violation: vídeo inexistente, no-op
    }
    throw err;
  }
}

/** Progresso do usuário em todos os vídeos, indexado por videoId. */
export async function getMyProgress(
  db: DB,
  userId: string,
): Promise<Record<string, { watched: boolean; seconds: number }>> {
  const rows = await db
    .select({
      videoId: tutorialProgress.videoId,
      watched: tutorialProgress.watched,
      seconds: tutorialProgress.seconds,
    })
    .from(tutorialProgress)
    .where(eq(tutorialProgress.userId, userId));
  const out: Record<string, { watched: boolean; seconds: number }> = {};
  for (const r of rows) out[r.videoId] = { watched: r.watched, seconds: r.seconds };
  return out;
}

/** Lista admin: todos os módulos (inclusive rascunho) com seus vídeos, ordenados. */
export async function adminListTutorials(
  db: DB,
): Promise<Array<TutorialModule & { videos: TutorialVideo[] }>> {
  const modules = await db
    .select()
    .from(tutorialModules)
    .orderBy(asc(tutorialModules.sortOrder));
  const videos = await db
    .select()
    .from(tutorialVideos)
    .orderBy(asc(tutorialVideos.moduleId), asc(tutorialVideos.sortOrder));

  const videosByModule = new Map<string, TutorialVideo[]>();
  for (const v of videos) {
    const list = videosByModule.get(v.moduleId) ?? [];
    list.push(v);
    videosByModule.set(v.moduleId, list);
  }

  return modules.map((m) => ({ ...m, videos: videosByModule.get(m.id) ?? [] }));
}

export async function createModule(
  db: DB,
  input: { title: string; description?: string },
): Promise<TutorialModule> {
  return db.transaction(async (tx) => {
    const [{ max }] = await tx
      .select({ max: sql<number>`coalesce(max(${tutorialModules.sortOrder}), -1)` })
      .from(tutorialModules);
    const [row] = await tx
      .insert(tutorialModules)
      .values({
        title: input.title,
        description: input.description ?? null,
        sortOrder: Number(max) + 1,
      })
      .returning();
    return row;
  });
}

export async function updateModule(
  db: DB,
  id: string,
  patch: { title?: string; description?: string | null; published?: boolean },
): Promise<void> {
  const values: Partial<typeof tutorialModules.$inferInsert> = {};
  if (patch.title !== undefined) values.title = patch.title;
  if (patch.description !== undefined) values.description = patch.description;
  if (patch.published !== undefined) values.published = patch.published;
  const res = await db
    .update(tutorialModules)
    .set(values)
    .where(eq(tutorialModules.id, id))
    .returning({ id: tutorialModules.id });
  if (res.length === 0) throw new NotFoundError('módulo não encontrado');
}

export async function deleteModule(db: DB, id: string): Promise<{ deletedVideos: number }> {
  return db.transaction(async (tx) => {
    const videos = await tx
      .select({ id: tutorialVideos.id })
      .from(tutorialVideos)
      .where(eq(tutorialVideos.moduleId, id));
    const res = await tx
      .delete(tutorialModules)
      .where(eq(tutorialModules.id, id))
      .returning({ id: tutorialModules.id });
    if (res.length === 0) throw new NotFoundError('módulo não encontrado');
    return { deletedVideos: videos.length };
  });
}

export async function moveModule(db: DB, id: string, direction: 'up' | 'down'): Promise<void> {
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(tutorialModules).where(eq(tutorialModules.id, id));
    if (!current) throw new NotFoundError('módulo não encontrado');

    const [neighbor] =
      direction === 'up'
        ? await tx
            .select()
            .from(tutorialModules)
            .where(sql`${tutorialModules.sortOrder} < ${current.sortOrder}`)
            .orderBy(sql`${tutorialModules.sortOrder} DESC`)
            .limit(1)
        : await tx
            .select()
            .from(tutorialModules)
            .where(sql`${tutorialModules.sortOrder} > ${current.sortOrder}`)
            .orderBy(asc(tutorialModules.sortOrder))
            .limit(1);
    if (!neighbor) return; // extremo: no-op

    await tx
      .update(tutorialModules)
      .set({ sortOrder: neighbor.sortOrder })
      .where(eq(tutorialModules.id, current.id));
    await tx
      .update(tutorialModules)
      .set({ sortOrder: current.sortOrder })
      .where(eq(tutorialModules.id, neighbor.id));
  });
}

export async function createVideo(
  db: DB,
  input: {
    moduleId: string;
    title: string;
    description?: string;
    youtubeId: string;
    durationSeconds?: number;
    thumbAssetId?: string;
  },
): Promise<TutorialVideo> {
  return db.transaction(async (tx) => {
    const [{ max }] = await tx
      .select({ max: sql<number>`coalesce(max(${tutorialVideos.sortOrder}), -1)` })
      .from(tutorialVideos)
      .where(eq(tutorialVideos.moduleId, input.moduleId));
    const [row] = await tx
      .insert(tutorialVideos)
      .values({
        moduleId: input.moduleId,
        title: input.title,
        description: input.description ?? null,
        youtubeId: input.youtubeId,
        durationSeconds: input.durationSeconds ?? null,
        thumbAssetId: input.thumbAssetId ?? null,
        sortOrder: Number(max) + 1,
      })
      .returning();
    return row;
  });
}

export async function updateVideo(
  db: DB,
  id: string,
  patch: {
    title?: string;
    description?: string | null;
    youtubeId?: string;
    durationSeconds?: number | null;
    thumbAssetId?: string | null;
    published?: boolean;
  },
): Promise<void> {
  const values: Partial<typeof tutorialVideos.$inferInsert> = {};
  if (patch.title !== undefined) values.title = patch.title;
  if (patch.description !== undefined) values.description = patch.description;
  if (patch.youtubeId !== undefined) values.youtubeId = patch.youtubeId;
  if (patch.durationSeconds !== undefined) values.durationSeconds = patch.durationSeconds;
  if (patch.thumbAssetId !== undefined) values.thumbAssetId = patch.thumbAssetId;
  if (patch.published !== undefined) values.published = patch.published;
  const res = await db
    .update(tutorialVideos)
    .set(values)
    .where(eq(tutorialVideos.id, id))
    .returning({ id: tutorialVideos.id });
  if (res.length === 0) throw new NotFoundError('vídeo não encontrado');
}

export async function deleteVideo(db: DB, id: string): Promise<void> {
  const res = await db
    .delete(tutorialVideos)
    .where(eq(tutorialVideos.id, id))
    .returning({ id: tutorialVideos.id });
  if (res.length === 0) throw new NotFoundError('vídeo não encontrado');
}

export async function moveVideo(db: DB, id: string, direction: 'up' | 'down'): Promise<void> {
  await db.transaction(async (tx) => {
    const [current] = await tx.select().from(tutorialVideos).where(eq(tutorialVideos.id, id));
    if (!current) throw new NotFoundError('vídeo não encontrado');

    const [neighbor] =
      direction === 'up'
        ? await tx
            .select()
            .from(tutorialVideos)
            .where(
              and(
                eq(tutorialVideos.moduleId, current.moduleId),
                sql`${tutorialVideos.sortOrder} < ${current.sortOrder}`,
              ),
            )
            .orderBy(sql`${tutorialVideos.sortOrder} DESC`)
            .limit(1)
        : await tx
            .select()
            .from(tutorialVideos)
            .where(
              and(
                eq(tutorialVideos.moduleId, current.moduleId),
                sql`${tutorialVideos.sortOrder} > ${current.sortOrder}`,
              ),
            )
            .orderBy(asc(tutorialVideos.sortOrder))
            .limit(1);
    if (!neighbor) return; // extremo: no-op

    await tx
      .update(tutorialVideos)
      .set({ sortOrder: neighbor.sortOrder })
      .where(eq(tutorialVideos.id, current.id));
    await tx
      .update(tutorialVideos)
      .set({ sortOrder: current.sortOrder })
      .where(eq(tutorialVideos.id, neighbor.id));
  });
}
