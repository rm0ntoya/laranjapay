-- Telegram Bot Flow Builder: tables for flows and flow_versions
-- (gap fix: schema files src/db/schema/flows.ts e flow-versions.ts existiam sem migration própria;
-- 0028 referencia "flows" via FK e falhava com "relation flows does not exist")
CREATE TYPE "flow_status" AS ENUM('draft', 'published', 'paused', 'archived');
--> statement-breakpoint
CREATE TABLE "flows" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"bot_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"status" "flow_status" NOT NULL DEFAULT 'draft',
	"published_version_id" uuid,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "flow_versions" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"flow_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"status" text NOT NULL DEFAULT 'draft',
	"nodes_json" jsonb NOT NULL DEFAULT '[]',
	"edges_json" jsonb NOT NULL DEFAULT '[]',
	"created_by" uuid,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "flows_bot_idx" ON "flows" ("bot_id","created_at");
--> statement-breakpoint
CREATE INDEX "flow_versions_flow_idx" ON "flow_versions" ("flow_id","version_number");
--> statement-breakpoint
ALTER TABLE "flows" ADD CONSTRAINT "flows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "flows" ADD CONSTRAINT "flows_bot_id_telegram_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "telegram_bots"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "flow_versions" ADD CONSTRAINT "flow_versions_flow_id_flows_id_fk" FOREIGN KEY ("flow_id") REFERENCES "flows"("id") ON DELETE no action ON UPDATE no action;
