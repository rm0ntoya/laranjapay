// src/db/schema/broadcasts.ts
import { pgTable, uuid, text, integer, timestamp, unique, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { linkAssets } from './link-assets';

/** Campanha de disparo em massa via WhatsApp (Plano 2b, Task 3): 1 linha por
 *  disparo criado pelo admin (foto + legenda). Processada em lotes pequenos pelo
 *  cron (`/api/cron/broadcast-whatsapp`) — a criação NUNCA envia nada
 *  sincronamente, só popula `whatsappBroadcastRecipients`. */
export const whatsappBroadcasts = pgTable('whatsapp_broadcasts', {
  id: uuid('id').defaultRandom().primaryKey(),
  adminId: uuid('admin_id').notNull().references(() => users.id),
  imageAssetId: uuid('image_asset_id').notNull().references(() => linkAssets.id),
  caption: text('caption').notNull(),
  // queued | sending | done | cancelled
  status: text('status').notNull().default('queued'),
  totalTargets: integer('total_targets').notNull().default(0),
  sentCount: integer('sent_count').notNull().default(0),
  failedCount: integer('failed_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
});

/** Um destinatário de uma campanha (`whatsappBroadcasts`). `pendingIdx` acelera o
 *  `SELECT ... WHERE broadcast_id = ? AND status = 'pending' LIMIT <batch>` que o
 *  cron roda a cada tick. */
export const whatsappBroadcastRecipients = pgTable('whatsapp_broadcast_recipients', {
  id: uuid('id').defaultRandom().primaryKey(),
  broadcastId: uuid('broadcast_id').notNull().references(() => whatsappBroadcasts.id),
  userId: uuid('user_id').notNull().references(() => users.id),
  // pending | sent | failed | skipped_optout
  status: text('status').notNull().default('pending'),
  error: text('error'),
  sentAt: timestamp('sent_at', { withTimezone: true }),
}, (t) => ({
  uniqRecipient: unique('whatsapp_broadcast_recipients_broadcast_user_unique').on(t.broadcastId, t.userId),
  pendingIdx: index('whatsapp_broadcast_recipients_pending_idx').on(t.broadcastId, t.status),
}));

export type WhatsappBroadcast = typeof whatsappBroadcasts.$inferSelect;
export type WhatsappBroadcastRecipient = typeof whatsappBroadcastRecipients.$inferSelect;

/** Campanha de disparo em massa via Email (Plano 2b, Task 4): 1 linha por disparo
 *  criado pelo admin (assunto + HTML/CSS cru). Mesmo padrão de `whatsappBroadcasts`
 *  acima — processada em lotes pequenos pelo cron (`/api/cron/broadcast-email`), a
 *  criação NUNCA envia nada sincronamente, só popula `emailBroadcastRecipients`. */
export const emailBroadcasts = pgTable('email_broadcasts', {
  id: uuid('id').defaultRandom().primaryKey(),
  adminId: uuid('admin_id').notNull().references(() => users.id),
  subject: text('subject').notNull(),
  htmlBody: text('html_body').notNull(),
  // queued | sending | done | cancelled
  status: text('status').notNull().default('queued'),
  totalTargets: integer('total_targets').notNull().default(0),
  sentCount: integer('sent_count').notNull().default(0),
  failedCount: integer('failed_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
});

/** Um destinatário de uma campanha de email (`emailBroadcasts`). `pendingIdx` acelera
 *  o `SELECT ... WHERE broadcast_id = ? AND status = 'pending' LIMIT <batch>` que o
 *  cron roda a cada tick. */
export const emailBroadcastRecipients = pgTable('email_broadcast_recipients', {
  id: uuid('id').defaultRandom().primaryKey(),
  broadcastId: uuid('broadcast_id').notNull().references(() => emailBroadcasts.id),
  userId: uuid('user_id').notNull().references(() => users.id),
  // pending | sent | failed | skipped_optout
  status: text('status').notNull().default('pending'),
  error: text('error'),
  sentAt: timestamp('sent_at', { withTimezone: true }),
}, (t) => ({
  uniqRecipient: unique('email_broadcast_recipients_broadcast_user_unique').on(t.broadcastId, t.userId),
  pendingIdx: index('email_broadcast_recipients_pending_idx').on(t.broadcastId, t.status),
}));

export type EmailBroadcast = typeof emailBroadcasts.$inferSelect;
export type EmailBroadcastRecipient = typeof emailBroadcastRecipients.$inferSelect;
