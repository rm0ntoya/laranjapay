import { pgTable, uuid, text, boolean, timestamp, pgEnum, unique } from 'drizzle-orm/pg-core';
import { users } from './users';

export const announcementScope = pgEnum('announcement_scope', ['global', 'user']);

/** Aviso em pop-up mostrado ao usuário no login. `targetUserId` só é usado quando
 *  `scope='user'` (aviso pra uma pessoa só) — em `scope='global'` fica NULL e o aviso
 *  vale pra toda conta ativa. `active=false` = admin desligou, para de aparecer pra
 *  quem ainda não viu (quem já viu e fechou não vê de novo de qualquer forma). */
export const announcements = pgTable('announcements', {
  id: uuid('id').defaultRandom().primaryKey(),
  message: text('message').notNull(),
  scope: announcementScope('scope').notNull(),
  targetUserId: uuid('target_user_id').references(() => users.id),
  active: boolean('active').notNull().default(true),
  createdBy: uuid('created_by').references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Uma linha por (aviso, usuário) que já fechou o pop-up — depois disso ele nunca
 *  mais aparece pra essa pessoa, mesmo que o aviso continue ativo pra quem não viu. */
export const announcementDismissals = pgTable('announcement_dismissals', {
  id: uuid('id').defaultRandom().primaryKey(),
  announcementId: uuid('announcement_id').notNull().references(() => announcements.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  dismissedAt: timestamp('dismissed_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniq: unique('announcement_dismissals_unique').on(t.announcementId, t.userId),
}));

export type Announcement = typeof announcements.$inferSelect;
