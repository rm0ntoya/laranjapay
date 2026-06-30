CREATE TABLE "link_subscribers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "link_id" uuid NOT NULL REFERENCES "payment_links"("id"),
  "email" text NOT NULL,
  "name" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "link_subscribers_link_idx" ON "link_subscribers" ("link_id","created_at");
--> statement-breakpoint
ALTER TABLE "link_subscribers" ADD CONSTRAINT "link_subscribers_email_link_uniq" UNIQUE("link_id","email");
