CREATE TYPE withdrawal_status AS ENUM ('solicitado', 'aprovado', 'pago', 'recusado');
--> statement-breakpoint
CREATE TABLE "affiliate_withdrawals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"affiliate_id" uuid NOT NULL,
	"amount_cents" bigint NOT NULL,
	"pix_key" text NOT NULL,
	"status" withdrawal_status NOT NULL DEFAULT 'solicitado',
	"requested_at" timestamp with time zone NOT NULL DEFAULT now(),
	"approved_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"rejected_reason" text,
	"created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX "affiliate_withdrawals_affiliate_status_idx" ON "affiliate_withdrawals" ("affiliate_id","status");
--> statement-breakpoint
ALTER TABLE "affiliate_withdrawals" ADD CONSTRAINT "affiliate_withdrawals_affiliate_id_affiliates_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "affiliates"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "affiliate_commissions" ADD COLUMN "withdrawal_id" uuid;
--> statement-breakpoint
ALTER TABLE "affiliate_commissions" ADD CONSTRAINT "affiliate_commissions_withdrawal_id_fk" FOREIGN KEY ("withdrawal_id") REFERENCES "affiliate_withdrawals"("id") ON DELETE no action ON UPDATE no action;
