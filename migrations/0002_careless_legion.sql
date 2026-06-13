CREATE TYPE "public"."cobranca_status" AS ENUM('pending', 'paid', 'expired');--> statement-breakpoint
CREATE TABLE "cobrancas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"valor_base_cents" bigint NOT NULL,
	"taxa_cents" bigint NOT NULL,
	"liquido_cents" bigint NOT NULL,
	"custo_bspay_cents" bigint DEFAULT 0 NOT NULL,
	"descricao" text,
	"bspay_ref" text,
	"qr_code" text,
	"status" "cobranca_status" DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"transacao_id" uuid,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cobrancas" ADD CONSTRAINT "cobrancas_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cobrancas" ADD CONSTRAINT "cobrancas_transacao_id_transacoes_id_fk" FOREIGN KEY ("transacao_id") REFERENCES "public"."transacoes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cobrancas_user_idx" ON "cobrancas" USING btree ("user_id","created_at");