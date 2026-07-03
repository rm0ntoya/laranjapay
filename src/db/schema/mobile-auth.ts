import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';

// Refresh token do app mobile — OPACO (hash sha256 em token_hash, nunca texto puro),
// mesmo padrão de api_tokens/hashToken (src/lib/api-signature.ts). O access token (JWT
// curto, 15min) não tem tabela própria: é verificado de forma stateless via MOBILE_JWT_SECRET.
export const mobileRefreshTokens = pgTable('mobile_refresh_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  deviceInfo: text('device_info'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('mobile_refresh_tokens_user_idx').on(t.userId),
}));

// Rate limit do /auth/login: só tentativas FALHAS são inseridas (ver assertLoginRateLimit
// em src/services/mobile-auth.ts) — login válido não conta contra o limite.
export const loginAttempts = pgTable('login_attempts', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byEmailCreated: index('login_attempts_email_created_idx').on(t.email, t.createdAt),
}));

// Rate limit dos endpoints de código do app mobile (Plano 4, Task 0.1 — verify-email,
// resend-code, forgot-password, reset-password): 5 chamadas/15min por email. Tabela SEPARADA
// de login_attempts de propósito — são rate limits de propósitos diferentes (login vs código);
// ver migrations/0056_verification_attempts.sql para o raciocínio completo.
export const verificationAttempts = pgTable('verification_attempts', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byEmailCreated: index('verification_attempts_email_created_idx').on(t.email, t.createdAt),
}));

export type MobileRefreshToken = typeof mobileRefreshTokens.$inferSelect;
export type LoginAttempt = typeof loginAttempts.$inferSelect;
export type VerificationAttempt = typeof verificationAttempts.$inferSelect;
