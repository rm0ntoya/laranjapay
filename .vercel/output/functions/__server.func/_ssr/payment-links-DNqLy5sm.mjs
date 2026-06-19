import { a as apiApps, u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { p as products } from "./products-Cicf4h9Z.mjs";
import { l as linkAssets } from "./link-assets-DPpS-pFc.mjs";
import { t as transacoes } from "./transacoes-4n2rYAxz.mjs";
import { p as pgTable, t as timestamp, u as uuid, h as text, o as bigint, m as pgEnum, k as integer, j as boolean, n as index, w as unique } from "../_libs/drizzle-orm.mjs";
const cobrancaStatus = pgEnum("cobranca_status", ["pending", "paid", "expired"]);
const cobrancas = pgTable("cobrancas", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  // valor que o pagador paga (centavos)
  valorBaseCents: bigint("valor_base_cents", { mode: "number" }).notNull(),
  // taxa travada no momento da criação (fee-engine)
  taxaCents: bigint("taxa_cents", { mode: "number" }).notNull(),
  // preview do crédito líquido (valorBaseCents - taxaCents), travado junto
  liquidoCents: bigint("liquido_cents", { mode: "number" }).notNull(),
  custoBspayCents: bigint("custo_bspay_cents", { mode: "number" }).notNull().default(0),
  descricao: text("descricao"),
  bspayRef: text("bspay_ref"),
  // payload copia-e-cola (EMV) retornado pela bspay
  qrCode: text("qr_code"),
  status: cobrancaStatus("status").notNull().default("pending"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  transacaoId: uuid("transacao_id").references(() => transacoes.id),
  paymentLinkId: uuid("payment_link_id"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  externalId: text("external_id"),
  apiAppId: uuid("api_app_id").references(() => apiApps.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byUser: index("cobrancas_user_idx").on(t.userId, t.createdAt),
  extIdIdx: index("cobrancas_ext_id_idx").on(t.apiAppId, t.externalId)
}));
const priceMode = pgEnum("price_mode", ["fixed", "open", "product"]);
const feeMode = pgEnum("fee_mode", ["absorb", "pass"]);
const linkStatus = pgEnum("link_status", ["active", "paused"]);
const discountType = pgEnum("discount_type", ["percent", "fixed"]);
const linkPaymentStatus = pgEnum("link_payment_status", ["pending", "paid", "expired"]);
const paymentLinks = pgTable("payment_links", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  priceMode: priceMode("price_mode").notNull(),
  productId: uuid("product_id").references(() => products.id),
  amountCents: bigint("amount_cents", { mode: "number" }),
  minAmountCents: bigint("min_amount_cents", { mode: "number" }),
  maxAmountCents: bigint("max_amount_cents", { mode: "number" }),
  feeMode: feeMode("fee_mode").notNull().default("absorb"),
  bannerAssetId: uuid("banner_asset_id").references(() => linkAssets.id),
  primaryColor: text("primary_color").notNull().default("#10b981"),
  accentColor: text("accent_color").notNull().default("#0ea5e9"),
  collectPayerName: boolean("collect_payer_name").notNull().default(true),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  maxUses: integer("max_uses"),
  usedCount: integer("used_count").notNull().default(0),
  status: linkStatus("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byUser: index("payment_links_user_idx").on(t.userId, t.createdAt)
}));
const coupons = pgTable("coupons", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  paymentLinkId: uuid("payment_link_id").references(() => paymentLinks.id),
  code: text("code").notNull(),
  discountType: discountType("discount_type").notNull(),
  discountValue: integer("discount_value").notNull(),
  maxRedemptions: integer("max_redemptions"),
  redeemedCount: integer("redeemed_count").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  uniqByUserCode: unique("coupons_user_code_unique").on(t.userId, t.code),
  byLink: index("coupons_link_idx").on(t.paymentLinkId)
}));
const linkPayments = pgTable("link_payments", {
  id: uuid("id").defaultRandom().primaryKey(),
  paymentLinkId: uuid("payment_link_id").notNull().references(() => paymentLinks.id),
  cobrancaId: uuid("cobranca_id").notNull().references(() => cobrancas.id).unique(),
  couponId: uuid("coupon_id").references(() => coupons.id),
  payerName: text("payer_name"),
  grossAmountCents: bigint("gross_amount_cents", { mode: "number" }).notNull(),
  discountCents: bigint("discount_cents", { mode: "number" }).notNull().default(0),
  status: linkPaymentStatus("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byLink: index("link_payments_link_idx").on(t.paymentLinkId, t.createdAt)
}));
export {
  coupons as a,
  priceMode as b,
  cobrancas as c,
  linkStatus as d,
  linkPaymentStatus as e,
  feeMode as f,
  discountType as g,
  cobrancaStatus as h,
  linkPayments as l,
  paymentLinks as p
};
