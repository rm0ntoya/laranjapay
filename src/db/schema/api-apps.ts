import { pgTable, uuid, text, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';

export const USE_CASES = ['checkout', 'ecommerce', 'fintech', 'igaming', 'infoproduto', 'marketplace', 'saas', 'outro'] as const;
export type UseCase = typeof USE_CASES[number];

export const apiApps = pgTable('api_apps', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  clientId: text('client_id').notNull().unique(),
  secretHash: text('secret_hash').notNull(),
  signingKeyHash: text('signing_key_hash').notNull(),
  scopes: text('scopes').array().notNull().default([]),
  description: text('description'),
  useCase: text('use_case').$type<UseCase>(),
  webhookUrl: text('webhook_url'),
  ipWhitelist: text('ip_whitelist').array().notNull().default([]),
  active: boolean('active').notNull().default(true),
  failedAuthAttempts: text('failed_auth_attempts').notNull().default('0'),
  authBlockedUntil: timestamp('auth_blocked_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('api_apps_user_idx').on(t.userId),
}));

export const apiTokens = pgTable('api_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  appId: uuid('app_id').notNull().references(() => apiApps.id),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byApp: index('api_tokens_app_idx').on(t.appId, t.expiresAt),
}));

export const apiNonces = pgTable('api_nonces', {
  nonce: text('nonce').primaryKey(),
  appId: uuid('app_id').notNull().references(() => apiApps.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byCreated: index('api_nonces_created_idx').on(t.createdAt),
}));

export type ApiApp = typeof apiApps.$inferSelect;
export type ApiToken = typeof apiTokens.$inferSelect;
