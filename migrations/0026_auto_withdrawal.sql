-- Saque automático: regra de varredura de saldo por usuário.
CREATE TABLE "auto_withdrawal_config" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean NOT NULL DEFAULT false,
	"threshold_cents" bigint NOT NULL,
	"pix_key" text NOT NULL,
	"pix_key_type" text NOT NULL,
	"recipient_name" text NOT NULL,
	"recipient_document" text,
	"last_run_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL DEFAULT now(),
	"updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "auto_withdrawal_config" ADD CONSTRAINT "auto_withdrawal_config_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
