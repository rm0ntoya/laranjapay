CREATE TYPE "billing_type" AS ENUM ('one_time', 'recurring');
--> statement-breakpoint
CREATE TABLE "offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"internal_name" text NOT NULL,
	"price_cents" bigint,
	"billing_type" "billing_type" DEFAULT 'one_time' NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "offers_product_idx" ON "offers" USING btree ("product_id","created_at");
--> statement-breakpoint
INSERT INTO "offers" ("product_id", "internal_name", "price_cents", "billing_type", "is_active")
SELECT "id", 'Padrão', "price_cents", 'one_time', true FROM "products";
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "offer_id" uuid;
--> statement-breakpoint
UPDATE "payment_links" pl
SET "offer_id" = o."id"
FROM "offers" o
WHERE pl."product_id" = o."product_id" AND pl."price_mode" = 'product';
--> statement-breakpoint
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TYPE "price_mode" RENAME TO "price_mode_old";
--> statement-breakpoint
CREATE TYPE "price_mode" AS ENUM ('fixed', 'open', 'offer');
--> statement-breakpoint
ALTER TABLE "payment_links" ALTER COLUMN "price_mode" TYPE "price_mode" USING (
	CASE WHEN "price_mode"::text = 'product' THEN 'offer' ELSE "price_mode"::text END
)::"price_mode";
--> statement-breakpoint
DROP TYPE "price_mode_old";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP CONSTRAINT IF EXISTS "payment_links_product_id_products_id_fk";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN "product_id";
--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "price_cents";
