ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "price_mode";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "offer_id";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "amount_cents";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "min_amount_cents";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "max_amount_cents";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "creator_packs_json";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "has_delivery";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "delivery_content";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "delivery_email_subject";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "delivery_email_body";
