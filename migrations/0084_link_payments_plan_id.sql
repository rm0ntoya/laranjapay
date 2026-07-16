ALTER TABLE "link_payments" ADD COLUMN "plan_id" uuid;
--> statement-breakpoint
ALTER TABLE "link_payments" ADD CONSTRAINT "link_payments_plan_id_link_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."link_plans"("id") ON DELETE no action ON UPDATE no action;
