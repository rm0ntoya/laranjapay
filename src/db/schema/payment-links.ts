import { pgTable, uuid, text, bigint, integer, boolean, timestamp, pgEnum, index, unique, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { offers } from './offers';
import { linkAssets } from './link-assets';
import { cobrancas } from './cobrancas';
import { boletoCobrancas } from './boleto-cobrancas';
import { cardCobrancas } from './card-cobrancas';

export const priceMode = pgEnum('price_mode', ['fixed', 'open', 'offer']);
export const feeMode = pgEnum('fee_mode', ['absorb', 'pass']);
export const linkStatus = pgEnum('link_status', ['active', 'paused']);
export const discountType = pgEnum('discount_type', ['percent', 'fixed']);
export const linkPaymentStatus = pgEnum('link_payment_status', ['pending', 'paid', 'expired']);
export const fieldMode = pgEnum('field_mode', ['off', 'optional', 'required']);
export const checkoutTemplate = pgEnum('checkout_template', ['simples', 'creator', 'formal', 'completo']);

export const paymentLinks = pgTable('payment_links', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  description: text('description'),
  priceMode: priceMode('price_mode').notNull(),
  offerId: uuid('offer_id').references(() => offers.id),
  amountCents: bigint('amount_cents', { mode: 'number' }),
  minAmountCents: bigint('min_amount_cents', { mode: 'number' }),
  maxAmountCents: bigint('max_amount_cents', { mode: 'number' }),
  feeMode: feeMode('fee_mode').notNull().default('absorb'),
  wallet: text('wallet').notNull().default('onlyup'),
  bannerAssetId: uuid('banner_asset_id').references(() => linkAssets.id),
  primaryColor: text('primary_color').notNull().default('#10b981'),
  accentColor: text('accent_color').notNull().default('#0ea5e9'),
  nameFieldMode: fieldMode('name_field_mode').notNull().default('required'),
  emailFieldMode: fieldMode('email_field_mode').notNull().default('off'),
  cpfFieldMode: fieldMode('cpf_field_mode').notNull().default('off'),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  maxUses: integer('max_uses'),
  usedCount: integer('used_count').notNull().default(0),
  status: linkStatus('status').notNull().default('active'),
  checkoutTemplate: checkoutTemplate('checkout_template').notNull().default('simples'),
  creatorPacksJson: text('creator_packs_json'),
  previewAssetIdsJson: text('preview_asset_ids_json'),
  hasDelivery: boolean('has_delivery').notNull().default(false),
  deliveryContent: text('delivery_content'),
  deliveryEmailSubject: text('delivery_email_subject'),
  deliveryEmailBody: text('delivery_email_body'),
  acceptsBoleto: boolean('accepts_boleto').notNull().default(false),
  acceptsCard: boolean('accepts_card').notNull().default(false),
  maxInstallments: integer('max_installments').notNull().default(1),
  maxInstallmentsNoInterest: integer('max_installments_no_interest').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('payment_links_user_idx').on(t.userId, t.createdAt),
}));

export const coupons = pgTable('coupons', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  paymentLinkId: uuid('payment_link_id').references(() => paymentLinks.id),
  code: text('code').notNull(),
  discountType: discountType('discount_type').notNull(),
  discountValue: integer('discount_value').notNull(),
  maxRedemptions: integer('max_redemptions'),
  redeemedCount: integer('redeemed_count').notNull().default(0),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniqByUserCode: unique('coupons_user_code_unique').on(t.userId, t.code),
  byLink: index('coupons_link_idx').on(t.paymentLinkId),
}));

export const linkPayments = pgTable('link_payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  paymentLinkId: uuid('payment_link_id').notNull().references(() => paymentLinks.id),
  cobrancaId: uuid('cobranca_id').references(() => cobrancas.id).unique(),
  boletoCobrancaId: uuid('boleto_cobranca_id').references(() => boletoCobrancas.id).unique(),
  cardCobrancaId: uuid('card_cobranca_id').references(() => cardCobrancas.id).unique(),
  couponId: uuid('coupon_id').references(() => coupons.id),
  payerName: text('payer_name'),
  payerEmail: text('payer_email'),
  payerCpf: text('payer_cpf'),
  grossAmountCents: bigint('gross_amount_cents', { mode: 'number' }).notNull(),
  discountCents: bigint('discount_cents', { mode: 'number' }).notNull().default(0),
  status: linkPaymentStatus('status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byLink: index('link_payments_link_idx').on(t.paymentLinkId, t.createdAt),
  // Invariante: exatamente um de (cobrancaId, boletoCobrancaId, cardCobrancaId) preenchido por linha.
  oneCharge: check('link_payments_one_charge_chk', sql`num_nonnulls(${t.cobrancaId}, ${t.boletoCobrancaId}, ${t.cardCobrancaId}) = 1`),
}));

export type PaymentLink = typeof paymentLinks.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type LinkPayment = typeof linkPayments.$inferSelect;

export interface CreatorPack {
  label: string;
  priceCents: number;
  description: string;
  featured?: boolean;
}
