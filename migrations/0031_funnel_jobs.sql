-- Funnel jobs (scheduled upsell/downsell/subscription/expiration actions)
CREATE TYPE "funnel_job_kind" AS ENUM('upsell', 'downsell_general', 'downsell_pix', 'subscription_reminder', 'expiration_action');
--> statement-breakpoint
CREATE TYPE "funnel_job_status" AS ENUM('pending', 'processing', 'done', 'cancelled', 'failed');
--> statement-breakpoint
CREATE TABLE "funnel_jobs" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"funnel_id" uuid NOT NULL,
	"bot_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"sale_id" uuid,
	"kind" "funnel_job_kind" NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"status" "funnel_job_status" NOT NULL DEFAULT 'pending',
	"payload_json" jsonb NOT NULL DEFAULT '{}'::jsonb,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "funnel_jobs_due_idx" ON "funnel_jobs" ("status","scheduled_at");
--> statement-breakpoint
CREATE INDEX "funnel_jobs_contact_kind_idx" ON "funnel_jobs" ("contact_id","kind","status");
--> statement-breakpoint
ALTER TABLE "funnel_jobs" ADD CONSTRAINT "funnel_jobs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_jobs" ADD CONSTRAINT "funnel_jobs_funnel_id_funnels_id_fk" FOREIGN KEY ("funnel_id") REFERENCES "funnels"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_jobs" ADD CONSTRAINT "funnel_jobs_bot_id_telegram_bots_id_fk" FOREIGN KEY ("bot_id") REFERENCES "telegram_bots"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_jobs" ADD CONSTRAINT "funnel_jobs_contact_id_telegram_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "telegram_contacts"("id") ON DELETE no action ON UPDATE no action;
