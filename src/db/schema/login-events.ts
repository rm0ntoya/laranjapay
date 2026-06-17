import { pgTable, uuid, text, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';

export const loginEvents = pgTable('login_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id),
  identifier: text('identifier'),
  ip: text('ip'),
  userAgent: text('user_agent'),
  success: boolean('success').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('login_events_user_idx').on(t.userId, t.createdAt),
  byCreated: index('login_events_created_idx').on(t.createdAt),
}));

export type LoginEvent = typeof loginEvents.$inferSelect;
