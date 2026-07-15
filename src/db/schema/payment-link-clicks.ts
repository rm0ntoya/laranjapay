import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core';
import { paymentLinks } from './payment-links';

/** Um registro por carregamento da página pública de checkout (/pay/:slug) —
 *  alimenta o painel de "cliques" do link (quantos, de onde veio cada um,
 *  bandeira do país via ipinfo). ipHash guarda o IP com hash (nunca em claro,
 *  só pra permitir contagem de visitantes únicos sem reter IP real). */
export const paymentLinkClicks = pgTable('payment_link_clicks', {
  id: uuid('id').defaultRandom().primaryKey(),
  linkId: uuid('link_id').notNull().references(() => paymentLinks.id),
  ipHash: text('ip_hash'),
  country: text('country'),
  countryCode: text('country_code'),
  /** Estado (UF) — só preenchido quando countryCode = 'BR' (fonte: ip-api.com,
   *  o ipinfo Lite usado pro país não cobre região/estado). */
  regionCode: text('region_code'),
  regionName: text('region_name'),
  userAgent: text('user_agent'),
  referrer: text('referrer'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byLink: index('payment_link_clicks_link_idx').on(t.linkId, t.createdAt),
}));

export type PaymentLinkClick = typeof paymentLinkClicks.$inferSelect;
