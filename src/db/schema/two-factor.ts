import { pgTable, uuid, text, boolean, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

// 2FA TOTP (app autenticador). Secret cifrado com AES-256-GCM (APP_ENCRYPTION_KEY).
export const twoFactor = pgTable('two_factor', {
  userId: uuid('user_id').notNull().references(() => users.id).primaryKey(),
  secretEnc: text('secret_enc').notNull(),
  enabled: boolean('enabled').notNull().default(false),
  // códigos de recuperação (JSON cifrado de hashes) — uso único, fallback se perder o app.
  recoveryCodesEnc: text('recovery_codes_enc'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type TwoFactor = typeof twoFactor.$inferSelect;
