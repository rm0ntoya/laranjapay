import { pgTable, uuid, text, integer, bigint, boolean, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { users } from './users';

export const affiliateStatus = pgEnum('affiliate_status', ['active', 'blocked', 'suspended']);

export const affiliates = pgTable('affiliates', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id).unique(),
  code: text('code').notNull().unique(),
  status: affiliateStatus('status').notNull().default('active'),
  commissionRateBps: integer('commission_rate_bps').notNull().default(2000),
  cookieDays: integer('cookie_days').notNull().default(30),
  demoBalanceCents: bigint('demo_balance_cents', { mode: 'number' }).notNull().default(0),
  canWithdrawDemoBalance: boolean('can_withdraw_demo_balance').notNull().default(false),
  debtCents: bigint('debt_cents', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const affiliateClicks = pgTable('affiliate_clicks', {
  id: uuid('id').defaultRandom().primaryKey(),
  affiliateId: uuid('affiliate_id').notNull().references(() => affiliates.id),
  ipHash: text('ip_hash'),
  userAgent: text('user_agent'),
  landingPage: text('landing_page'),
  cookieId: text('cookie_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ byAff: index('affiliate_clicks_aff_idx').on(t.affiliateId, t.createdAt) }));

export const affiliateConversions = pgTable('affiliate_conversions', {
  id: uuid('id').defaultRandom().primaryKey(),
  affiliateId: uuid('affiliate_id').notNull().references(() => affiliates.id),
  referredUserId: uuid('referred_user_id').notNull().references(() => users.id).unique(),
  sourceClickId: uuid('source_click_id').references(() => affiliateClicks.id),
  needsReview: boolean('needs_review').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ byAff: index('affiliate_conversions_aff_idx').on(t.affiliateId, t.createdAt) }));

export type Affiliate = typeof affiliates.$inferSelect;
export type AffiliateClick = typeof affiliateClicks.$inferSelect;
export type AffiliateConversion = typeof affiliateConversions.$inferSelect;
