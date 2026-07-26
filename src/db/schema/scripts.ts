import { pgTable, uuid, text, boolean, timestamp, index } from 'drizzle-orm/pg-core';

export const scripts = pgTable('scripts', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  shortDescription: text('short_description').notNull(),
  description: text('description').notNull(),
  imageUrl: text('image_url').notNull(),
  downloadUrl: text('download_url').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byActiveCreated: index('scripts_active_created_idx').on(t.active, t.createdAt),
}));

export type Script = typeof scripts.$inferSelect;
