ALTER TABLE "funnels" ADD COLUMN "ai_mode_enabled" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "funnels" ADD COLUMN "ai_api_key_encrypted" text;
--> statement-breakpoint
ALTER TABLE "telegram_contacts" ADD COLUMN "ai_degraded_at" timestamp with time zone;
