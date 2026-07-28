import { pgTable, uuid, text, bigint, boolean, integer, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { paymentLinks } from './payment-links';

export const planPriceMode = pgEnum('plan_price_mode', ['fixed', 'open']);
export const planDeliveryType = pgEnum('plan_delivery_type', ['none', 'email_content', 'lovable_account']);

export const linkPlans = pgTable('link_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  linkId: uuid('link_id').notNull().references(() => paymentLinks.id),
  name: text('name'),
  priceMode: planPriceMode('price_mode').notNull().default('fixed'),
  amountCents: bigint('amount_cents', { mode: 'number' }),
  minAmountCents: bigint('min_amount_cents', { mode: 'number' }),
  maxAmountCents: bigint('max_amount_cents', { mode: 'number' }),
  isDefault: boolean('is_default').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  deliveryType: planDeliveryType('delivery_type').notNull().default('none'),
  deliveryContent: text('delivery_content'),
  deliveryEmailSubject: text('delivery_email_subject'),
  deliveryEmailBody: text('delivery_email_body'),
  /** Dias de acesso vendidos quando deliveryType='lovable_account'. Null = vitalício. */
  lovableAccessDays: integer('lovable_access_days'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byLink: index('link_plans_link_idx').on(t.linkId, t.sortOrder),
}));

export type LinkPlan = typeof linkPlans.$inferSelect;
