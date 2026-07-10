import { pgTable, text, boolean, timestamp } from 'drizzle-orm/pg-core';

export const platformSettings = pgTable('platform_settings', {
  id: text('id').primaryKey().default('global'),
  kycEnabled: boolean('kyc_enabled').notNull().default(false),
  // Toggles globais de carteira (spec 2026-07-09-carteira-asaas): desativada some
  // do seletor da dashboard e é recusada com WALLET_DISABLED em toda criação nova.
  walletOnlyupEnabled: boolean('wallet_onlyup_enabled').notNull().default(true),
  walletGgpixEnabled: boolean('wallet_ggpix_enabled').notNull().default(true),
  walletAsaasEnabled: boolean('wallet_asaas_enabled').notNull().default(false),
  // Cliente Fixo (Asaas): sem payer informado, cobrança usa o customer do próprio usuário.
  asaasClienteFixoEnabled: boolean('asaas_cliente_fixo_enabled').notNull().default(true),
  // Feature flag da chave Pix temporária (spec 2026-07-10): precisa TAMBÉM de
  // process.env.TEMP_PIX_KEY_ENABLED === 'true' pra funcionar (kill switch de deploy).
  tempPixKeyEnabled: boolean('temp_pix_key_enabled').notNull().default(false),
  // CAS pro rate-limit de 65s entre criações de EVP (Task 2) — evita 2 workers criando
  // simultaneamente sem precisar de lock distribuído.
  tempPixKeyLastCreateAttemptAt: timestamp('temp_pix_key_last_create_attempt_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type PlatformSettingsRow = typeof platformSettings.$inferSelect;
