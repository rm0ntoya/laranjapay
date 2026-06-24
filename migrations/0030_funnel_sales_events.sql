-- Funnel sales (cart/PIX) + append-only funnel events; extend telegram_contacts
ALTER TABLE "telegram_contacts" ADD COLUMN "email" text;
--> statement-breakpoint
ALTER TABLE "telegram_contacts" ADD COLUMN "phone" text;
--> statement-breakpoint
ALTER TABLE "telegram_contacts" ADD COLUMN "state" text;
--> statement-breakpoint
ALTER TABLE "telegram_contacts" ADD COLUMN "city" text;
--> statement-breakpoint
CREATE TYPE "funnel_sale_status" AS ENUM('cart', 'pix_created', 'paid', 'expired', 'cancelled', 'refunded');
--> statement-breakpoint
CREATE TYPE "funnel_sale_source" AS ENUM('main_plan', 'upsell', 'downsell', 'pack', 'renewal');
--> statement-breakpoint
CREATE TABLE "funnel_sales" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"funnel_id" uuid NOT NULL,
	"bot_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"provider" text NOT NULL DEFAULT 'ggpix',
	"provider_charge_id" text,
	"status" "funnel_sale_status" NOT NULL DEFAULT 'cart',
	"source" "funnel_sale_source" NOT NULL DEFAULT 'main_plan',
	"plan_id" text,
	"pack_id" text,
	"items_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
	"subtotal_cents" bigint NOT NULL DEFAULT 0,
	"discount_cents" bigint NOT NULL DEFAULT 0,
	"total_cents" bigint NOT NULL DEFAULT 0,
	"pix_copy_paste" text,
	"qr_code_url" text,
	"expires_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "funnel_events" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"funnel_id" uuid NOT NULL,
	"bot_id" uuid,
	"contact_id" uuid,
	"sale_id" uuid,
	"type" text NOT NULL,
	"payload_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "funnel_sales_funnel_idx" ON "funnel_sales" ("funnel_id","created_at");
--> statement-breakpoint
CREATE INDEX "funnel_sales_contact_idx" ON "funnel_sales" ("contact_id","status");
--> statement-breakpoint
CREATE INDEX "funnel_sales_charge_idx" ON "funnel_sales" ("provider_charge_id");
--> statement-breakpoint
CREATE INDEX "funnel_events_funnel_type_idx" ON "funnel_events" ("funnel_id","type","created_at");
--> statement-breakpoint
ALTER TABLE "funnel_sales" ADD CONSTRAINT "funnel_sales_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_sales" ADD CONSTRAINT "funnel_sales_funnel_id_funnels_id_fk" FOREIGN KEY ("funnel_id") REFERENCES "funnels"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_sales" ADD CONSTRAINT "funnel_sales_bot_id_telegram_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "telegram_bots"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_sales" ADD CONSTRAINT "funnel_sales_contact_id_telegram_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "telegram_contacts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_events" ADD CONSTRAINT "funnel_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_events" ADD CONSTRAINT "funnel_events_funnel_id_funnels_id_fk" FOREIGN KEY ("funnel_id") REFERENCES "funnels"("id") ON DELETE no action ON UPDATE no action;
