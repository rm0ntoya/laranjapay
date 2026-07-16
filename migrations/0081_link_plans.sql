CREATE TYPE "public"."plan_price_mode" AS ENUM('fixed', 'open');--> statement-breakpoint
CREATE TYPE "public"."plan_delivery_type" AS ENUM('none', 'email_content');--> statement-breakpoint
CREATE TABLE "link_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"link_id" uuid NOT NULL,
	"name" text,
	"price_mode" "plan_price_mode" NOT NULL DEFAULT 'fixed',
	"amount_cents" bigint,
	"min_amount_cents" bigint,
	"max_amount_cents" bigint,
	"is_default" boolean NOT NULL DEFAULT false,
	"sort_order" integer NOT NULL DEFAULT 0,
	"delivery_type" "plan_delivery_type" NOT NULL DEFAULT 'none',
	"delivery_content" text,
	"delivery_email_subject" text,
	"delivery_email_body" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "link_plans" ADD CONSTRAINT "link_plans_link_id_payment_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."payment_links"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "link_plans_link_idx" ON "link_plans" USING btree ("link_id","sort_order");
--> statement-breakpoint
-- Backfill: 1 plano default por link existente, migrando price_mode/amount/min/max/delivery
-- do link pra o plano. Links com checkoutTemplate='creator' viram planos a partir do
-- creator_packs_json (feito na Task 2, aqui só cobre o caso comum fixed/open/offer).
INSERT INTO "link_plans" ("link_id", "price_mode", "amount_cents", "min_amount_cents", "max_amount_cents", "is_default", "sort_order", "delivery_type", "delivery_content", "delivery_email_subject", "delivery_email_body")
SELECT
  "id",
  (CASE WHEN "price_mode" = 'open' THEN 'open' ELSE 'fixed' END)::plan_price_mode,
  "amount_cents",
  "min_amount_cents",
  "max_amount_cents",
  true,
  0,
  (CASE WHEN "has_delivery" THEN 'email_content' ELSE 'none' END)::plan_delivery_type,
  "delivery_content",
  "delivery_email_subject",
  "delivery_email_body"
FROM "payment_links"
WHERE "checkout_template" != 'creator';
