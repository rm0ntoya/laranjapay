import { pgTable, uuid, text, bigint, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { linkAssets } from './link-assets';

export const products = pgTable('products', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  description: text('description'),
  priceCents: bigint('price_cents', { mode: 'number' }).notNull(),
  imageAssetId: uuid('image_asset_id').references(() => linkAssets.id),
  active: boolean('active').notNull().default(true),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('products_user_idx').on(t.userId, t.createdAt),
}));

export type Product = typeof products.$inferSelect;
