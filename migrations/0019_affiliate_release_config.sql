ALTER TABLE "fee_config" ADD COLUMN "commission_release_days" integer DEFAULT 30 NOT NULL;
--> statement-breakpoint
ALTER TABLE "fee_config" ADD COLUMN "withdrawal_min_cents" integer DEFAULT 5000 NOT NULL;
--> statement-breakpoint
ALTER TABLE "transacoes" ADD COLUMN "estornada" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "transacoes" ADD COLUMN "estornada_em" timestamp with time zone;
