CREATE TYPE "lovable_account_source" AS ENUM ('manual', 'sale');
CREATE TYPE "lovable_account_status" AS ENUM ('active', 'failed', 'deleted');

CREATE TABLE IF NOT EXISTS "lovable_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "lovable_user_id" uuid,
  "email" text NOT NULL,
  "name" text,
  "access_expires_at" timestamp with time zone,
  "access_days" integer,
  "source" "lovable_account_source" DEFAULT 'manual' NOT NULL,
  "status" "lovable_account_status" DEFAULT 'active' NOT NULL,
  "failure_reason" text,
  "link_payment_id" uuid REFERENCES "link_payments"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "lovable_accounts_link_payment_unique" UNIQUE("link_payment_id")
);

CREATE INDEX IF NOT EXISTS "lovable_accounts_user_idx" ON "lovable_accounts" ("user_id","created_at");

ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "lovable_fee_bps" integer DEFAULT 2000 NOT NULL;
ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "lovable_extension_url" text DEFAULT '' NOT NULL;

ALTER TYPE "plan_delivery_type" ADD VALUE IF NOT EXISTS 'lovable_account';

ALTER TABLE "link_plans" ADD COLUMN IF NOT EXISTS "lovable_access_days" integer;
