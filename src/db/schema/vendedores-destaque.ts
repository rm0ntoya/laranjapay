// src/db/schema/vendedores-destaque.ts
import { pgTable, uuid, text, bigint, timestamp } from 'drizzle-orm/pg-core';

/** Vendedores fictícios/reais exibidos em destaque no dashboard (Top 5 Vendedores).
 *  `valorBaseCents` + `mediaDiariaCents` simulam acúmulo diário de faturamento sem
 *  precisar de cron: o valor "atual" é projetado sob demanda (ver `projetarValorAtualCents`
 *  em `src/services/vendedor-destaque.ts`) a partir de `lastUpdatedAt`. Sem FK pra
 *  `link_assets` propositalmente — o avatar pode ser removido de `link_assets`
 *  independentemente, sem invalidar o registro de destaque. */
export const vendedoresDestaque = pgTable('vendedores_destaque', {
  id: uuid('id').defaultRandom().primaryKey(),
  nomeExibicao: text('nome_exibicao').notNull(),
  usernameExibicao: text('username_exibicao').notNull(),
  avatarAssetId: uuid('avatar_asset_id'),
  valorBaseCents: bigint('valor_base_cents', { mode: 'number' }).notNull(),
  mediaDiariaCents: bigint('media_diaria_cents', { mode: 'number' }).notNull().default(0),
  lastUpdatedAt: timestamp('last_updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type VendedorDestaque = typeof vendedoresDestaque.$inferSelect;
