import { pgTable, uuid, text, timestamp, pgEnum, boolean, integer } from 'drizzle-orm/pg-core';

export const kycStatus = pgEnum('kyc_status', ['pending', 'in_review', 'approved', 'rejected']);
export const userStatus = pgEnum('user_status', ['active', 'suspended']);
export const userRole = pgEnum('user_role', ['user', 'admin']);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  cpf: text('cpf').notNull().unique(),          // normalizado (11 dígitos)
  // Customer do próprio usuário na Asaas (cus_...), grupo ClienteLaranjaPay.
  // Criado best-effort no signup; null = backfill lazy na primeira cobrança Asaas.
  // Colunas separadas por ambiente: cus_ de sandbox não existe em produção.
  asaasCustomerId: text('asaas_customer_id'),
  asaasCustomerIdSandbox: text('asaas_customer_id_sandbox'),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name'),
  username: text('username').unique(),
  usernameChanged: boolean('username_changed').notNull().default(false),
  kycStatus: kycStatus('kyc_status').notNull().default('pending'),
  emailVerified: boolean('email_verified').notNull().default(false),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  status: userStatus('status').notNull().default('active'),
  role: userRole('role').notNull().default('user'),
  // cadastro completo (perfil + endereço) — preenchidos no fluxo multi-step.
  whatsapp: text('whatsapp'),
  ramoAtuacao: text('ramo_atuacao'),
  site: text('site'),
  /** client_id do GA4, capturado no cadastro. É o que liga a primeira venda
   *  (criada no webhook, sem navegador) à visita original da landing. */
  gaClientId: text('ga_client_id'),
  cep: text('cep'),
  logradouro: text('logradouro'),
  numero: text('numero'),
  complemento: text('complemento'),
  bairro: text('bairro'),
  cidade: text('cidade'),
  uf: text('uf'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  // FK real para affiliates.id é aplicada via SQL na migration 0017 (ver migrations/0017_affiliates.sql).
  // Sem `.references()` aqui de propósito: affiliates.ts importa users.ts, então adicionar
  // `.references(() => affiliates.id)` criaria um import circular em TS.
  referredByAffiliateId: uuid('referred_by_affiliate_id'),
  // FK real para link_assets.id é aplicada via SQL na migration 0039 (ver migrations/0039_user_avatar.sql).
  // Sem `.references()` aqui de propósito: link-assets.ts importa users.ts, então adicionar
  // `.references(() => linkAssets.id)` criaria um import circular em TS.
  avatarAssetId: uuid('avatar_asset_id'),
  // Opt-out de broadcast em massa (Plano 2b, Task 5 — LGPD). Colunas independentes por
  // canal (ver migrations/0054_broadcast_optout.sql), mas o toggle único no perfil
  // grava os dois juntos. Consultadas pelas queries de elegibilidade dos broadcasts
  // (broadcast-whatsapp.ts / broadcast-email.ts) e pela rota pública de descadastro.
  optedOutWhatsapp: boolean('opted_out_whatsapp').notNull().default(false),
  optedOutEmail: boolean('opted_out_email').notNull().default(false),
  // Modo parceiro: ativado só pelo admin; libera menu "Documentação Parceiro"
  // e o endpoint POST /api/v2/partner/accounts (criação de contas via API).
  partnerEnabled: boolean('partner_enabled').notNull().default(false),
  // Rastreio: conta criada via API de parceiro aponta pro user parceiro criador.
  createdByPartnerId: uuid('created_by_partner_id'),
  // Logout automático por inatividade (migration 0096). Vale SÓ no navegador: no PWA
  // instalado (`mode: 'app'` na sessão selada) a sessão dura 90 dias deslizantes e estas
  // colunas são ignoradas. Default 5min = o valor que useIdleTimeout já usava hardcoded.
  autoLogoutEnabled: boolean('auto_logout_enabled').notNull().default(true),
  autoLogoutMinutes: integer('auto_logout_minutes').notNull().default(5),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
