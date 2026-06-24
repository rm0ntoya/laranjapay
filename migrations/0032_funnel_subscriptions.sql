-- Funnel subscriptions (recurring subscription tracking per contact/funnel)
CREATE TYPE "funnel_subscription_status" AS ENUM('active', 'expiring', 'expired', 'cancelled');
--> statement-breakpoint
CREATE TABLE "funnel_subscriptions" (
	"id" uuid PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"funnel_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"plan_id" text NOT NULL,
	"status" "funnel_subscription_status" NOT NULL DEFAULT 'active',
	"started_at" timestamp with time zone NOT NULL DEFAULT now(),
	"current_period_end" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "funnel_subscriptions_contact_idx" ON "funnel_subscriptions" ("contact_id","status");
--> statement-breakpoint
CREATE INDEX "funnel_subscriptions_period_idx" ON "funnel_subscriptions" ("status","current_period_end");
--> statement-breakpoint
ALTER TABLE "funnel_subscriptions" ADD CONSTRAINT "funnel_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_subscriptions" ADD CONSTRAINT "funnel_subscriptions_funnel_id_funnels_id_fk" FOREIGN KEY ("funnel_id") REFERENCES "funnels"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "funnel_subscriptions" ADD CONSTRAINT "funnel_subscriptions_contact_id_telegram_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "telegram_contacts"("id") ON DELETE no action ON UPDATE no action;
