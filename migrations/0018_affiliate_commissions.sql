CREATE TYPE "commission_status" AS ENUM ('pendente','disponivel','paga','cancelada','bloqueada','em_analise');
--> statement-breakpoint
CREATE TABLE "affiliate_commissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "affiliate_id" uuid NOT NULL,
  "referred_user_id" uuid NOT NULL,
  "transaction_id" uuid NOT NULL UNIQUE,
  "transaction_amount_cents" bigint NOT NULL,
  "client_fee_cents" bigint NOT NULL,
  "supplier_cost_cents" bigint NOT NULL,
  "platform_margin_cents" bigint NOT NULL,
  "commission_rate_bps" integer NOT NULL,
  "commission_cents" bigint NOT NULL,
  "status" "commission_status" DEFAULT 'pendente' NOT NULL,
  "available_at" timestamp with time zone,
  "paid_at" timestamp with time zone,
  "cancel_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "affiliate_commissions" ADD CONSTRAINT "affiliate_commissions_affiliate_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliates"("id");
--> statement-breakpoint
ALTER TABLE "affiliate_commissions" ADD CONSTRAINT "affiliate_commissions_referred_user_id_fk" FOREIGN KEY ("referred_user_id") REFERENCES "public"."users"("id");
--> statement-breakpoint
ALTER TABLE "affiliate_commissions" ADD CONSTRAINT "affiliate_commissions_transaction_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transacoes"("id");
--> statement-breakpoint
CREATE INDEX "aff_comm_aff_idx" ON "affiliate_commissions" USING btree ("affiliate_id","status");
--> statement-breakpoint
CREATE INDEX "aff_comm_user_idx" ON "affiliate_commissions" USING btree ("referred_user_id");
