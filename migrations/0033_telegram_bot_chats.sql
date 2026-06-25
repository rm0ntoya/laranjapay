-- Telegram bot chats (groups/channels o bot foi adicionado, via my_chat_member)
CREATE TYPE "telegram_bot_chat_type" AS ENUM('group', 'supergroup', 'channel');
--> statement-breakpoint
CREATE TYPE "telegram_bot_chat_status" AS ENUM('member', 'administrator', 'left', 'kicked');
--> statement-breakpoint
CREATE TABLE "telegram_bot_chats" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"bot_id" uuid NOT NULL,
	"chat_id" text NOT NULL,
	"chat_title" text,
	"chat_type" "telegram_bot_chat_type" NOT NULL,
	"status" "telegram_bot_chat_status" NOT NULL,
	"can_invite_users" boolean,
	"can_restrict_members" boolean,
	"last_seen_at" timestamp with time zone NOT NULL DEFAULT now(),
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "telegram_bot_chats_bot_chat_uq" ON "telegram_bot_chats" ("bot_id","chat_id");
--> statement-breakpoint
ALTER TABLE "telegram_bot_chats" ADD CONSTRAINT "telegram_bot_chats_bot_id_telegram_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "telegram_bots"("id") ON DELETE no action ON UPDATE no action;
