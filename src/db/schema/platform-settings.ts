import { pgTable, text, boolean, timestamp, integer } from 'drizzle-orm/pg-core';

export const platformSettings = pgTable('platform_settings', {
  id: text('id').primaryKey().default('global'),
  kycEnabled: boolean('kyc_enabled').notNull().default(false),
  // Modo manutenção global: quando true, TODA página pública/app mostra a tela de
  // manutenção. Admins (role='admin') e as rotas /auth e /admin seguem acessíveis
  // para que o admin consiga entrar e desligar o modo. Ver gate em routes/__root.tsx.
  maintenanceMode: boolean('maintenance_mode').notNull().default(false),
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
  // Quando true, TODO uso da Asaas (cash-in, boletos, address-keys, customers) passa a
  // resolver as credenciais *_SANDBOX em vez das de produção (provider_credentials,
  // mesmo provider 'asaas', key_name com sufixo _SANDBOX) — ver asaasConfig() em
  // src/lib/payments/instance.ts. Conta real ainda não aprovada pela Asaas (2026-07-11):
  // todo teste de chave temporária/boleto/cobrança precisa rodar em sandbox até aprovação.
  asaasSandboxEnabled: boolean('asaas_sandbox_enabled').notNull().default(false),
  // Espelha asaasSandboxEnabled pro sistema NOVO de chave Pix temporária via Efí. PADRÃO
  // true (decisão de segurança 2026-07-16): o certificado fornecido tem nome "producao" mas
  // as credenciais foram descritas como "de teste" — enquanto essa ambiguidade não for
  // resolvida pelo usuário acordado, todo uso da Efí resolve as credenciais *_SANDBOX e sai
  // pela base https://pix-h.api.efipay.com.br. Nenhuma chamada real contra produção nesta sessão.
  efiSandboxEnabled: boolean('efi_sandbox_enabled').notNull().default(true),
  // Feature flag da chave Pix temporária via Efí (Task C, espelha tempPixKeyEnabled):
  // precisa TAMBÉM de process.env.EFI_PIX_KEY_ENABLED === 'true' (kill switch de deploy).
  efiPixKeyEnabled: boolean('efi_pix_key_enabled').notNull().default(false),
  // CAS pro rate-limit entre criações de EVP na Efí — mesmo padrão de tempPixKeyLastCreateAttemptAt.
  efiPixKeyLastCreateAttemptAt: timestamp('efi_pix_key_last_create_attempt_at', { withTimezone: true }),
  // Janela global de rate-limit da consulta DICT (Asaas: 5/min por conta; nossa margem: 4).
  // Mesmo padrão CAS do tempPixKeyLastCreateAttemptAt — UPDATE condicional, sem lock.
  dictWindowStartedAt: timestamp('dict_window_started_at', { withTimezone: true }),
  dictWindowCount: integer('dict_window_count').notNull().default(0),
  // Créditos Infinitos Lovable (spec 2026-07-28): percentual retido pela plataforma
  // na venda de acesso por link, em basis points (2000 = 20%), e URL de download da
  // extensão usada no botão do painel e no email de entrega.
  lovableFeeBps: integer('lovable_fee_bps').notNull().default(2000),
  lovableExtensionUrl: text('lovable_extension_url').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type PlatformSettingsRow = typeof platformSettings.$inferSelect;
