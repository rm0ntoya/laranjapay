-- Telegram Bot Flow Builder: execution engine tables (executions, events, message logs, scheduled jobs)
CREATE TYPE "flow_execution_status" AS ENUM('running', 'waiting', 'completed', 'failed');
--> statement-breakpoint
CREATE TYPE "flow_waiting_for" AS ENUM('message', 'button', 'payment', 'timeout');
--> statement-breakpoint
CREATE TYPE "flow_job_status" AS ENUM('pending', 'done', 'cancelled');
--> statement-breakpoint
CREATE TABLE "flow_executions" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"bot_id" uuid NOT NULL,
	"flow_id" uuid NOT NULL,
	"flow_version_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"status" "flow_execution_status" NOT NULL DEFAULT 'running',
	"current_node_id" text,
	"variables_json" jsonb NOT NULL DEFAULT '{}',
	"waiting_for" "flow_waiting_for",
	"waiting_until" timestamp with time zone,
	"started_at" timestamp with time zone NOT NULL DEFAULT now(),
	"finished_at" timestamp with time zone,
	"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "flow_events" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"execution_id" uuid NOT NULL,
	"node_id" text,
	"type" text NOT NULL,
	"payload_json" jsonb NOT NULL DEFAULT '{}',
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "message_logs" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"bot_id" uuid NOT NULL,
	"chat_id" text NOT NULL,
	"direction" text NOT NULL,
	"kind" text NOT NULL,
	"content_json" jsonb NOT NULL DEFAULT '{}',
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "flow_jobs" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"execution_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"run_at" timestamp with time zone NOT NULL,
	"status" "flow_job_status" NOT NULL DEFAULT 'pending',
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "cobrancas" ADD COLUMN "flow_execution_id" uuid;
--> statement-breakpoint
CREATE INDEX "flow_executions_contact_idx" ON "flow_executions" ("contact_id","status");
--> statement-breakpoint
CREATE INDEX "flow_executions_waiting_idx" ON "flow_executions" ("status","waiting_until");
--> statement-breakpoint
CREATE INDEX "flow_events_exec_idx" ON "flow_events" ("execution_id","created_at");
--> statement-breakpoint
CREATE INDEX "message_logs_bot_idx" ON "message_logs" ("bot_id","created_at");
--> statement-breakpoint
CREATE INDEX "flow_jobs_due_idx" ON "flow_jobs" ("status","run_at");
--> statement-breakpoint
ALTER TABLE "flow_executions" ADD CONSTRAINT "flow_executions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "flow_executions" ADD CONSTRAINT "flow_executions_bot_id_telegram_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "telegram_bots"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "flow_executions" ADD CONSTRAINT "flow_executions_flow_id_flows_id_fk" FOREIGN KEY ("flow_id") REFERENCES "flows"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "flow_executions" ADD CONSTRAINT "flow_executions_flow_version_id_flow_versions_id_fk" FOREIGN KEY ("flow_version_id") REFERENCES "flow_versions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "flow_executions" ADD CONSTRAINT "flow_executions_contact_id_telegram_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "telegram_contacts"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "flow_events" ADD CONSTRAINT "flow_events_execution_id_flow_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "flow_executions"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "message_logs" ADD CONSTRAINT "message_logs_bot_id_telegram_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "telegram_bots"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "flow_jobs" ADD CONSTRAINT "flow_jobs_execution_id_flow_executions_id_fk" FOREIGN KEY ("execution_id") REFERENCES "flow_executions"("id") ON DELETE no action ON UPDATE no action;
