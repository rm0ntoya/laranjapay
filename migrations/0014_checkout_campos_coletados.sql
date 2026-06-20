CREATE TYPE "field_mode" AS ENUM ('off', 'optional', 'required');
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "name_field_mode" "field_mode" NOT NULL DEFAULT 'required';
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "email_field_mode" "field_mode" NOT NULL DEFAULT 'off';
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "cpf_field_mode" "field_mode" NOT NULL DEFAULT 'off';
--> statement-breakpoint
UPDATE "payment_links" SET "name_field_mode" = (CASE WHEN "collect_payer_name" THEN 'required' ELSE 'off' END)::"field_mode";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN "collect_payer_name";
--> statement-breakpoint
ALTER TABLE "link_payments" ADD COLUMN "payer_email" text;
--> statement-breakpoint
ALTER TABLE "link_payments" ADD COLUMN "payer_cpf" text;
