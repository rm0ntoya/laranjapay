ALTER TABLE "fee_config" ADD COLUMN "supplier_cash_in_percent_bps" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "fee_config" ADD COLUMN "supplier_cash_in_fixed_cents" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "fee_config" ADD COLUMN "supplier_cash_out_percent_bps" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "fee_config" ADD COLUMN "supplier_cash_out_fixed_cents" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "fee_config" ADD COLUMN "supplier_synced_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "user_fees" ADD COLUMN "supplier_cash_in_percent_bps" integer;
--> statement-breakpoint
ALTER TABLE "user_fees" ADD COLUMN "supplier_cash_in_fixed_cents" integer;
--> statement-breakpoint
ALTER TABLE "user_fees" ADD COLUMN "supplier_cash_out_percent_bps" integer;
--> statement-breakpoint
ALTER TABLE "user_fees" ADD COLUMN "supplier_cash_out_fixed_cents" integer;
