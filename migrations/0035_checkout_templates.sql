CREATE TYPE "public"."checkout_template" AS ENUM('simples', 'creator');
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "checkout_template" "checkout_template" NOT NULL DEFAULT 'simples';
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "creator_packs_json" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "preview_asset_ids_json" text;
