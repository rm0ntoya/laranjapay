-- Telegram Funnel Builder: funnels + funnel_bots (N:N funnel <-> bot)
CREATE TYPE "funnel_status" AS ENUM('draft', 'active', 'paused', 'archived');
--> statement-breakpoint
CREATE TYPE "funnel_country" AS ENUM('BR', 'GLOBAL');
--> statement-breakpoint
CREATE TABLE "funnels" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"status" "funnel_status" NOT NULL DEFAULT 'draft',
	"country" "funnel_country" NOT NULL DEFAULT 'BR',
	"config_json" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "funnel_bots" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"funnel_id" uuid NOT NULL,
	"bot_id" uuid NOT NULL,
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "funnels_user_idx" ON "funnels" ("user_id","created_at");
--> statement-breakpoint
CREATE UNIQUE INDEX "funnel_bots_funnel_bot_uq" ON "funnel_bots" ("funnel_id","bot_id");
--> statement-breakpoint
CREATE INDEX "funnel_bots_bot_idx" ON "funnel_bots" ("bot_id");
--> statement-breakpoint
ALTER TABLE "funnels" ADD CONSTRAINT "funnels_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_bots" ADD CONSTRAINT "funnel_bots_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_bots" ADD CONSTRAINT "funnel_bots_funnel_id_funnels_id_fk" FOREIGN KEY ("funnel_id") REFERENCES "funnels"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_bots" ADD CONSTRAINT "funnel_bots_bot_id_telegram_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "telegram_bots"("id") ON DELETE no action ON UPDATE no action;
