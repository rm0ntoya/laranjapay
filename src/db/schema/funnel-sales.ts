// src/db/schema/funnel-sales.ts
import { pgTable, uuid, text, jsonb, bigint, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import { funnels } from './funnels';
import { telegramBots } from './telegram-bots';
import { telegramContacts } from './telegram-contacts';
import type { SaleItem } from '@/domain/funnel/config-types';

export const saleStatus = pgEnum('funnel_sale_status', ['cart', 'pix_created', 'paid', 'expired', 'cancelled', 'refunded']);
export const saleSource = pgEnum('funnel_sale_source', ['main_plan', 'upsell', 'downsell', 'pack', 'renewal']);

export const funnelSales = pgTable('funnel_sales', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  funnelId: uuid('funnel_id').notNull().references(() => funnels.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  contactId: uuid('contact_id').notNull().references(() => telegramContacts.id),
  provider: text('provider').notNull().default('ggpix'),
  providerChargeId: text('provider_charge_id'),   // cobranca.id — chave de idempotência do webhook
  status: saleStatus('status').notNull().default('cart'),
  source: saleSource('source').notNull().default('main_plan'),
  planId: text('plan_id'),
  packId: text('pack_id'),
  itemsJson: jsonb('items_json').$type<SaleItem[]>().notNull().default([]),
  subtotalCents: bigint('subtotal_cents', { mode: 'number' }).notNull().default(0),
  discountCents: bigint('discount_cents', { mode: 'number' }).notNull().default(0),
  totalCents: bigint('total_cents', { mode: 'number' }).notNull().default(0),
  pixCopyPaste: text('pix_copy_paste'),
  qrCodeUrl: text('qr_code_url'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byFunnel: index('funnel_sales_funnel_idx').on(t.funnelId, t.createdAt),
  byContact: index('funnel_sales_contact_idx').on(t.contactId, t.status),
  byCharge: index('funnel_sales_charge_idx').on(t.providerChargeId),
}));

export type FunnelSale = typeof funnelSales.$inferSelect;
