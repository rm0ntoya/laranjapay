ALTER TABLE "contas" ADD COLUMN "saldo_efi_cents" bigint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "contas" ADD CONSTRAINT "saldo_efi_non_negative" CHECK ("contas"."saldo_efi_cents" >= 0);--> statement-breakpoint
ALTER TABLE "contas" DROP CONSTRAINT "saldo_wallets_sum_total";--> statement-breakpoint
ALTER TABLE "contas" ADD CONSTRAINT "saldo_wallets_sum_total" CHECK ("contas"."saldo_onlyup_cents" + "contas"."saldo_ggpix_cents" + "contas"."saldo_asaas_cents" + "contas"."saldo_efi_cents" = "contas"."saldo_disponivel_cents");
