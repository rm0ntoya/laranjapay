import { pgTable, uuid, text, integer, boolean, timestamp, index, primaryKey } from 'drizzle-orm/pg-core';
import { users } from './users';
import { linkAssets } from './link-assets';

export const tutorialModules = pgTable('tutorial_modules', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  sortOrder: integer('sort_order').notNull().default(0),
  published: boolean('published').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tutorialVideos = pgTable('tutorial_videos', {
  id: uuid('id').defaultRandom().primaryKey(),
  moduleId: uuid('module_id').notNull().references(() => tutorialModules.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description'),
  // só o ID de 11 chars — nunca URL completa (parseYoutubeId valida na borda)
  youtubeId: text('youtube_id').notNull(),
  durationSeconds: integer('duration_seconds'),
  // capa custom opcional; null = thumbnail do YouTube (i.ytimg.com/vi/{id}/hqdefault.jpg)
  thumbAssetId: uuid('thumb_asset_id').references(() => linkAssets.id),
  sortOrder: integer('sort_order').notNull().default(0),
  published: boolean('published').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byModule: index('tutorial_videos_module_idx').on(t.moduleId, t.sortOrder),
}));

export const tutorialProgress = pgTable('tutorial_progress', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  videoId: uuid('video_id').notNull().references(() => tutorialVideos.id, { onDelete: 'cascade' }),
  watched: boolean('watched').notNull().default(false),
  seconds: integer('seconds').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  pk: primaryKey({ columns: [t.userId, t.videoId] }),
}));

export type TutorialModule = typeof tutorialModules.$inferSelect;
export type TutorialVideo = typeof tutorialVideos.$inferSelect;
export type TutorialProgress = typeof tutorialProgress.$inferSelect;
