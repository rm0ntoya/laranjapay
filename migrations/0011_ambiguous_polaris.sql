DO $do$ BEGIN
  CREATE TYPE "public"."crypto_direcao" AS ENUM('deposit', 'withdraw', 'convert_in', 'convert_out');
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  CREATE TYPE "public"."crypto_estado" AS ENUM('pending', 'confirming', 'completed', 'failed', 'expired');
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  CREATE TYPE "public"."crypto_ledger_categoria" AS ENUM('bruto', 'taxa', 'conversao', 'estorno');
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api_apps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"client_id" text NOT NULL,
	"secret_hash" text NOT NULL,
	"signing_key_hash" text NOT NULL,
	"scopes" text[] DEFAULT '{}' NOT NULL,
	"description" text,
	"use_case" text,
	"webhook_url" text,
	"ip_whitelist" text[] DEFAULT '{}' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"failed_auth_attempts" text DEFAULT '0' NOT NULL,
	"auth_blocked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_apps_client_id_unique" UNIQUE("client_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api_nonces" (
	"nonce" text PRIMARY KEY NOT NULL,
	"app_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "webhook_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_id" uuid NOT NULL,
	"event" text NOT NULL,
	"payload" jsonb NOT NULL,
	"target_url" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delivered_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "api_request_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"app_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"method" text DEFAULT 'GET' NOT NULL,
	"status_code" integer NOT NULL,
	"duration_ms" integer,
	"ip" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "crypto_ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wallet_id" uuid NOT NULL,
	"crypto_transacao_id" uuid NOT NULL,
	"categoria" "crypto_ledger_categoria" NOT NULL,
	"valor_base_units" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "crypto_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wallet_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"direcao" "crypto_direcao" NOT NULL,
	"estado" "crypto_estado" NOT NULL,
	"amount_base_units" bigint NOT NULL,
	"fee_base_units" bigint DEFAULT 0 NOT NULL,
	"custo_bspay_base_units" bigint DEFAULT 0 NOT NULL,
	"asset" text NOT NULL,
	"network" text NOT NULL,
	"address" text,
	"tx_hash" text,
	"bspay_ref" text,
	"external_id" text,
	"idempotency_key" text NOT NULL,
	"confirmations" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crypto_transactions_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "crypto_wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"asset" text NOT NULL,
	"network" text NOT NULL,
	"saldo_base_units" bigint DEFAULT 0 NOT NULL,
	"saldo_pending_base_units" bigint DEFAULT 0 NOT NULL,
	"deposit_address" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "crypto_wallet_user_asset_network" UNIQUE("user_id","asset","network"),
	CONSTRAINT "crypto_saldo_non_negative" CHECK ("crypto_wallets"."saldo_base_units" >= 0),
	CONSTRAINT "crypto_pending_non_negative" CHECK ("crypto_wallets"."saldo_pending_base_units" >= 0)
);
--> statement-breakpoint
ALTER TABLE "transacoes" ADD COLUMN IF NOT EXISTS "external_id" text;--> statement-breakpoint
ALTER TABLE "transacoes" ADD COLUMN IF NOT EXISTS "api_app_id" uuid;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN IF NOT EXISTS "external_id" text;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN IF NOT EXISTS "api_app_id" uuid;--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "api_apps" ADD CONSTRAINT "api_apps_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "api_nonces" ADD CONSTRAINT "api_nonces_app_id_api_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."api_apps"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "api_tokens" ADD CONSTRAINT "api_tokens_app_id_api_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."api_apps"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_app_id_api_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."api_apps"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "api_request_logs" ADD CONSTRAINT "api_request_logs_app_id_api_apps_id_fk" FOREIGN KEY ("app_id") REFERENCES "public"."api_apps"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "crypto_ledger_entries" ADD CONSTRAINT "crypto_ledger_entries_wallet_id_crypto_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."crypto_wallets"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "crypto_ledger_entries" ADD CONSTRAINT "crypto_ledger_entries_crypto_transacao_id_crypto_transactions_id_fk" FOREIGN KEY ("crypto_transacao_id") REFERENCES "public"."crypto_transactions"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "crypto_transactions" ADD CONSTRAINT "crypto_transactions_wallet_id_crypto_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."crypto_wallets"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "crypto_transactions" ADD CONSTRAINT "crypto_transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "crypto_wallets" ADD CONSTRAINT "crypto_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "api_apps_user_idx" ON "api_apps" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "api_nonces_created_idx" ON "api_nonces" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "api_tokens_app_idx" ON "api_tokens" USING btree ("app_id","expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "webhook_deliveries_next_idx" ON "webhook_deliveries" USING btree ("next_attempt_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "webhook_deliveries_app_idx" ON "webhook_deliveries" USING btree ("app_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "api_request_logs_app_idx" ON "api_request_logs" USING btree ("app_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "crypto_ledger_wallet_idx" ON "crypto_ledger_entries" USING btree ("wallet_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "crypto_ledger_tx_idx" ON "crypto_ledger_entries" USING btree ("crypto_transacao_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "crypto_tx_user_idx" ON "crypto_transactions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "crypto_tx_wallet_idx" ON "crypto_transactions" USING btree ("wallet_id");--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "transacoes" ADD CONSTRAINT "transacoes_api_app_id_api_apps_id_fk" FOREIGN KEY ("api_app_id") REFERENCES "public"."api_apps"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
DO $do$ BEGIN
  ALTER TABLE "cobrancas" ADD CONSTRAINT "cobrancas_api_app_id_api_apps_id_fk" FOREIGN KEY ("api_app_id") REFERENCES "public"."api_apps"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $do$--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "transacoes_ext_id_idx" ON "transacoes" USING btree ("api_app_id","external_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cobrancas_ext_id_idx" ON "cobrancas" USING btree ("api_app_id","external_id");