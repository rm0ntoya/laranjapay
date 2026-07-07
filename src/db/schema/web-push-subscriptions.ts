// src/db/schema/web-push-subscriptions.ts
import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

/** Assinatura de Web Push (protocolo padrão do browser, RFC 8030) por usuário — um
 *  usuário pode ter N assinaturas (uma por aparelho/instalação de PWA). `endpoint` é
 *  único porque `saveSubscription` faz upsert por ele (reinstalar o PWA ou reconceder
 *  permissão no mesmo aparelho reaproveita a linha, nunca duplica). `p256dh`/`auth` são
 *  as chaves de criptografia da assinatura, exigidas pelo protocolo Web Push. */
export const webPushSubscriptions = pgTable('web_push_subscriptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type WebPushSubscription = typeof webPushSubscriptions.$inferSelect;
