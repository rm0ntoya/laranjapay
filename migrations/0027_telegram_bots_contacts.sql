-- Telegram Bot Flow Builder: tables for bots and contacts
CREATE TYPE "telegram_bot_status" AS ENUM('active', 'paused', 'disabled');
--> statement-breakpoint
CREATE TABLE "telegram_bots" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"username" text,
	"telegram_bot_id" text,
	"token_encrypted" text NOT NULL,
	"token_mask" text NOT NULL,
	"webhook_secret" text NOT NULL,
	"status" "telegram_bot_status" NOT NULL DEFAULT 'active',
	"default_flow_id" uuid,
	"last_update_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "telegram_contacts" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"bot_id" uuid NOT NULL,
	"telegram_user_id" text NOT NULL,
	"chat_id" text NOT NULL,
	"first_name" text,
	"last_name" text,
	"username" text,
	"language_code" text,
	"origin" text,
	"affiliate_code" text,
	"tags" jsonb NOT NULL DEFAULT '[]',
	"custom_fields" jsonb NOT NULL DEFAULT '{}',
	"last_message_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "telegram_bots_user_idx" ON "telegram_bots" ("user_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "telegram_contacts_bot_user_uq" ON "telegram_contacts" ("bot_id","telegram_user_id");
--> statement-breakpoint
CREATE INDEX "telegram_contacts_bot_idx" ON "telegram_contacts" ("bot_id","created_at");
--> statement-breakpoint
ALTER TABLE "telegram_bots" ADD CONSTRAINT "telegram_bots_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "telegram_contacts" ADD CONSTRAINT "telegram_contacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "telegram_contacts" ADD CONSTRAINT "telegram_contacts_bot_id_telegram_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "telegram_bots"("id") ON DELETE no action ON UPDATE no action;
