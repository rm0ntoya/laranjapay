-- Migração BSPay -> GGPixAPI
-- Renomeia colunas provider-agnósticas (preserva dados), adiciona coluna provider,
-- cria tesouraria USDT e remove a carteira cripto do usuário.

-- transacoes: renomeia + provider
ALTER TABLE "transacoes" RENAME COLUMN "custo_bspay_cents" TO "custo_gateway_cents";
--> statement-breakpoint
ALTER TABLE "transacoes" RENAME COLUMN "bspay_ref" TO "provider_ref";
--> statement-breakpoint
ALTER TABLE "transacoes" ADD COLUMN "provider" text NOT NULL DEFAULT 'ggpix';
--> statement-breakpoint

-- cobrancas: renomeia + provider
ALTER TABLE "cobrancas" RENAME COLUMN "custo_bspay_cents" TO "custo_gateway_cents";
--> statement-breakpoint
ALTER TABLE "cobrancas" RENAME COLUMN "bspay_ref" TO "provider_ref";
--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "provider" text NOT NULL DEFAULT 'ggpix';
--> statement-breakpoint

-- tesouraria USDT (admin) via GGPix /crypto/withdraw
CREATE TYPE "treasury_withdrawal_status" AS ENUM ('pending', 'paid', 'failed', 'canceled');
--> statement-breakpoint
CREATE TABLE "treasury_withdrawals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"external_id" text NOT NULL UNIQUE,
	"provider_ref" text,
	"amount_brl_cents" bigint NOT NULL,
	"wallet_address" text NOT NULL,
	"wallet_id" text,
	"status" treasury_withdrawal_status NOT NULL DEFAULT 'pending',
	"estimated_usdt" double precision,
	"actual_usdt" double precision,
	"tx_hash" text,
	"failure_reason" text,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "treasury_withdrawals_status_idx" ON "treasury_withdrawals" ("status","created_at");
--> statement-breakpoint

-- remove carteira cripto do usuário (sem paridade no GGPix)
DROP TABLE IF EXISTS "crypto_ledger_entries";
--> statement-breakpoint
DROP TABLE IF EXISTS "crypto_transactions";
--> statement-breakpoint
DROP TABLE IF EXISTS "crypto_wallets";
--> statement-breakpoint
DROP TYPE IF EXISTS "crypto_ledger_categoria";
--> statement-breakpoint
DROP TYPE IF EXISTS "crypto_direcao";
--> statement-breakpoint
DROP TYPE IF EXISTS "crypto_estado";
