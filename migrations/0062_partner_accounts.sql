ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "partner_enabled" boolean NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "created_by_partner_id" uuid REFERENCES "users"("id");

CREATE TABLE IF NOT EXISTS "account_setup_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "token_hash" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "used_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "account_setup_tokens_user_idx" ON "account_setup_tokens" ("user_id");
