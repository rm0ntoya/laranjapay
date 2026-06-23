CREATE TYPE demo_transaction_type AS ENUM ('entrada', 'saida');
--> statement-breakpoint
CREATE TABLE "affiliate_demo_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"affiliate_id" uuid NOT NULL,
	"type" demo_transaction_type NOT NULL,
	"amount_cents" bigint NOT NULL,
	"description" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "affiliate_demo_transactions_affiliate_idx" ON "affiliate_demo_transactions" ("affiliate_id");
--> statement-breakpoint
ALTER TABLE "affiliate_demo_transactions" ADD CONSTRAINT "affiliate_demo_transactions_affiliate_id_affiliates_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "affiliates"("id") ON DELETE no action ON UPDATE no action;
