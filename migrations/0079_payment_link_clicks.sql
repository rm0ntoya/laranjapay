-- Cliques em links de pagamento (/pay/:slug) — analytics de origem (país via
-- ipinfo) pro dono do link ver quantos cliques teve e de onde vieram.
CREATE TABLE "payment_link_clicks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"link_id" uuid NOT NULL,
	"ip_hash" text,
	"country" text,
	"country_code" text,
	"user_agent" text,
	"referrer" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_link_clicks" ADD CONSTRAINT "payment_link_clicks_link_id_payment_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."payment_links"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "payment_link_clicks_link_idx" ON "payment_link_clicks" USING btree ("link_id","created_at");
