import { pgTable, uuid, text, timestamp, index, unique } from 'drizzle-orm/pg-core';
import { paymentLinks } from './payment-links';

export const linkSubscribers = pgTable('link_subscribers', {
  id: uuid('id').defaultRandom().primaryKey(),
  linkId: uuid('link_id').notNull().references(() => paymentLinks.id),
  email: text('email').notNull(),
  name: text('name'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byLink: index('link_subscribers_link_idx').on(t.linkId, t.createdAt),
  uniqEmailPerLink: unique('link_subscribers_email_link_uniq').on(t.linkId, t.email),
}));

export type LinkSubscriber = typeof linkSubscribers.$inferSelect;
