// src/db/schema/push-tokens.ts
import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

/** Registro de push token (Expo) por usuário — Plano 4, Task 0.6. Um usuário pode ter
 *  N tokens (um por aparelho instalado); `expoToken` é único porque `registerPushToken`
 *  faz upsert por ele (reinstalar o app ou logar em outro usuário no mesmo aparelho
 *  reaproveita a mesma linha, nunca duplica). */
export const userPushTokens = pgTable('user_push_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  expoToken: text('expo_token').notNull().unique(),
  deviceInfo: text('device_info'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type UserPushToken = typeof userPushTokens.$inferSelect;
