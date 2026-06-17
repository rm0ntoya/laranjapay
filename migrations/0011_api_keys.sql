CREATE TABLE "api_apps" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "name" text NOT NULL,
  "client_id" text NOT NULL,
  "secret_hash" text NOT NULL,
  "signing_key_hash" text NOT NULL,
  "scopes" text[] NOT NULL DEFAULT '{}',
  "webhook_url" text,
  "ip_whitelist" text[] NOT NULL DEFAULT '{}',
  "active" boolean NOT NULL DEFAULT true,
  "failed_auth_attempts" text NOT NULL DEFAULT '0',
  "auth_blocked_until" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "api_apps_client_id_unique" UNIQUE("client_id")
);
--> statement-breakpoint
CREATE TABLE "api_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "app_id" uuid NOT NULL REFERENCES "api_apps"("id"),
  "token_hash" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "api_tokens_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "api_nonces" (
  "nonce" text PRIMARY KEY NOT NULL,
  "app_id" uuid NOT NULL REFERENCES "api_apps"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_deliveries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "app_id" uuid NOT NULL REFERENCES "api_apps"("id"),
  "event" text NOT NULL,
  "payload" jsonb NOT NULL,
  "target_url" text NOT NULL,
  "attempts" integer NOT NULL DEFAULT 0,
  "next_attempt_at" timestamp with time zone NOT NULL DEFAULT now(),
  "delivered_at" timestamp with time zone,
  "last_error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "external_id" text;
--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "api_app_id" uuid REFERENCES "api_apps"("id");
--> statement-breakpoint
ALTER TABLE "transacoes" ADD COLUMN "external_id" text;
--> statement-breakpoint
ALTER TABLE "transacoes" ADD COLUMN "api_app_id" uuid REFERENCES "api_apps"("id");
--> statement-breakpoint
CREATE INDEX "api_apps_user_idx" ON "api_apps" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX "api_tokens_app_idx" ON "api_tokens" USING btree ("app_id", "expires_at");
--> statement-breakpoint
CREATE INDEX "api_nonces_created_idx" ON "api_nonces" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX "webhook_deliveries_next_idx" ON "webhook_deliveries" USING btree ("next_attempt_at");
--> statement-breakpoint
CREATE INDEX "webhook_deliveries_app_idx" ON "webhook_deliveries" USING btree ("app_id");
--> statement-breakpoint
CREATE INDEX "cobrancas_ext_id_idx" ON "cobrancas" USING btree ("api_app_id", "external_id");
--> statement-breakpoint
CREATE INDEX "transacoes_ext_id_idx" ON "transacoes" USING btree ("api_app_id", "external_id");
