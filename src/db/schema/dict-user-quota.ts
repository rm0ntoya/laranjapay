import { pgTable, text, integer, date, primaryKey } from 'drizzle-orm/pg-core';

/** Limite diário de consultas DICT por usuário (30/dia — separado do limite global de
 *  4/min por conta na Asaas em pix-dict-lookups). Página "Consultar chave PIX" expõe
 *  nome+documento do dono de uma chave: sem esse freio por usuário vira ferramenta de
 *  enumeração de CPFs (LGPD). PK composta (user_id, date) — upsert atômico via
 *  ON CONFLICT, mesmo padrão do platform_settings.dict_window_*. */
export const dictUserDailyQuota = pgTable('dict_user_daily_quota', {
  userId: text('user_id').notNull(),
  date: date('date').notNull(),
  count: integer('count').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.userId, t.date] })]);

export type DictUserDailyQuota = typeof dictUserDailyQuota.$inferSelect;
