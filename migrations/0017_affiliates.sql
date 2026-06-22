CREATE TYPE "affiliate_status" AS ENUM ('active', 'blocked', 'suspended');
--> statement-breakpoint
CREATE TABLE "affiliates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL UNIQUE,
  "code" text NOT NULL UNIQUE,
  "status" "affiliate_status" DEFAULT 'active' NOT NULL,
  "commission_rate_bps" integer DEFAULT 2000 NOT NULL,
  "cookie_days" integer DEFAULT 30 NOT NULL,
  "demo_balance_cents" bigint DEFAULT 0 NOT NULL,
  "can_withdraw_demo_balance" boolean DEFAULT false NOT NULL,
  "debt_cents" bigint DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "affiliates" ADD CONSTRAINT "affiliates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id");
--> statement-breakpoint
CREATE TABLE "affiliate_clicks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "affiliate_id" uuid NOT NULL,
  "ip_hash" text, "user_agent" text, "landing_page" text, "cookie_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "affiliate_clicks" ADD CONSTRAINT "affiliate_clicks_affiliate_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliates"("id");
--> statement-breakpoint
CREATE INDEX "affiliate_clicks_aff_idx" ON "affiliate_clicks" USING btree ("affiliate_id","created_at");
--> statement-breakpoint
CREATE TABLE "affiliate_conversions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "affiliate_id" uuid NOT NULL,
  "referred_user_id" uuid NOT NULL UNIQUE,
  "source_click_id" uuid,
  "needs_review" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "affiliate_conversions" ADD CONSTRAINT "affiliate_conversions_affiliate_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliates"("id");
--> statement-breakpoint
ALTER TABLE "affiliate_conversions" ADD CONSTRAINT "affiliate_conversions_referred_user_id_fk" FOREIGN KEY ("referred_user_id") REFERENCES "public"."users"("id");
--> statement-breakpoint
ALTER TABLE "affiliate_conversions" ADD CONSTRAINT "affiliate_conversions_source_click_id_fk" FOREIGN KEY ("source_click_id") REFERENCES "public"."affiliate_clicks"("id");
--> statement-breakpoint
CREATE INDEX "affiliate_conversions_aff_idx" ON "affiliate_conversions" USING btree ("affiliate_id","created_at");
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "referred_by_affiliate_id" uuid;
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_referred_by_affiliate_id_fk" FOREIGN KEY ("referred_by_affiliate_id") REFERENCES "public"."affiliates"("id");
