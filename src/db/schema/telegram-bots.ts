import { pgTable, uuid, text, boolean, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';

export const botStatus = pgEnum('telegram_bot_status', ['active', 'paused', 'disabled']);

export const telegramBots = pgTable('telegram_bots', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: text('name').notNull(),                       // nome interno
  username: text('username'),                         // @username do BotFather (após validar)
  telegramBotId: text('telegram_bot_id'),             // id numérico do getMe
  tokenEncrypted: text('token_encrypted').notNull(),  // AES-256-GCM (secret-box)
  tokenMask: text('token_mask').notNull(),            // ****1234 para exibição
  webhookSecret: text('webhook_secret').notNull(),    // valida X-Telegram-Bot-Api-Secret-Token
  status: botStatus('status').notNull().default('active'),
  defaultFlowId: uuid('default_flow_id'),             // FK lógica para flows (evita ciclo de import)
  lastUpdateAt: timestamp('last_update_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('telegram_bots_user_idx').on(t.userId, t.createdAt),
}));

export type TelegramBot = typeof telegramBots.$inferSelect;
