import { pgTable, uuid, text, bigint, boolean, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { products } from './products';

export const billingType = pgEnum('billing_type', ['one_time', 'recurring']);

export const offers = pgTable('offers', {
  id: uuid('id').defaultRandom().primaryKey(),
  productId: uuid('product_id').notNull().references(() => products.id),
  internalName: text('internal_name').notNull(),
  priceCents: bigint('price_cents', { mode: 'number' }),
  billingType: billingType('billing_type').notNull().default('one_time'),
  isActive: boolean('is_active').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byProduct: index('offers_product_idx').on(t.productId, t.createdAt),
}));

export type Offer = typeof offers.$inferSelect;
