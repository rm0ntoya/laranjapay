ALTER TABLE "payment_links" ADD COLUMN "has_delivery" boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "delivery_content" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "delivery_email_subject" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "delivery_email_body" text;
