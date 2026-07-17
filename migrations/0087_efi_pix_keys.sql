CREATE TYPE "public"."efi_pix_key_status" AS ENUM('CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING', 'DELETION_REQUESTED', 'DELETED', 'RETIRED', 'ERROR');--> statement-breakpoint
CREATE TYPE "public"."efi_pix_key_session_status" AS ENUM('ACTIVE', 'CLOSING', 'CLOSED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."efi_pix_receipt_classification" AS ENUM('VALID_IN_WINDOW', 'VALID_DURING_DELETION_GRACE', 'LATE_AFTER_EXPIRATION', 'ORPHAN_KEY');--> statement-breakpoint
CREATE TABLE "efi_pix_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_key_id" text,
	"status" "efi_pix_key_status" NOT NULL DEFAULT 'CREATING',
	"assigned_user_id" uuid,
	"assigned_session_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"activated_at" timestamp with time zone,
	"assigned_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"deletion_requested_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"retired_at" timestamp with time zone,
	"create_attempts" integer NOT NULL DEFAULT 0,
	"delete_attempts" integer NOT NULL DEFAULT 0,
	"last_error" text,
	CONSTRAINT "efi_pix_keys_provider_key_id_unique" UNIQUE("provider_key_id"),
	CONSTRAINT "efi_keys_assigned_fields_consistent" CHECK (
		(status IN ('ASSIGNED','EXPIRING','DELETION_REQUESTED','DELETED','RETIRED'))
		OR (assigned_user_id IS NULL AND assigned_session_id IS NULL)
	)
);
--> statement-breakpoint
CREATE TABLE "efi_pix_key_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"efi_pix_key_id" uuid NOT NULL,
	"status" "efi_pix_key_session_status" NOT NULL DEFAULT 'ACTIVE',
	"starts_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"close_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "efi_pix_key_sessions_efi_pix_key_id_unique" UNIQUE("efi_pix_key_id")
);
--> statement-breakpoint
CREATE TABLE "efi_pix_key_receipts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_transaction_id" text NOT NULL,
	"end_to_end_id" text NOT NULL,
	"efi_pix_key_id" uuid,
	"efi_pix_key_session_id" uuid,
	"user_id" uuid,
	"transacao_id" uuid,
	"address_key" text NOT NULL,
	"gross_amount_cents" bigint NOT NULL,
	"platform_fee_cents" bigint NOT NULL DEFAULT 0,
	"net_amount_cents" bigint NOT NULL,
	"effective_at" timestamp with time zone,
	"classification" "efi_pix_receipt_classification" NOT NULL,
	"payer_info" text,
	"raw_transaction" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "efi_pix_key_receipts_provider_transaction_id_unique" UNIQUE("provider_transaction_id"),
	CONSTRAINT "efi_pix_key_receipts_end_to_end_id_unique" UNIQUE("end_to_end_id")
);
--> statement-breakpoint
ALTER TABLE "efi_pix_keys" ADD CONSTRAINT "efi_pix_keys_assigned_user_id_users_id_fk" FOREIGN KEY ("assigned_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efi_pix_key_sessions" ADD CONSTRAINT "efi_pix_key_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efi_pix_key_sessions" ADD CONSTRAINT "efi_pix_key_sessions_efi_pix_key_id_efi_pix_keys_id_fk" FOREIGN KEY ("efi_pix_key_id") REFERENCES "public"."efi_pix_keys"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efi_pix_key_receipts" ADD CONSTRAINT "efi_pix_key_receipts_efi_pix_key_id_efi_pix_keys_id_fk" FOREIGN KEY ("efi_pix_key_id") REFERENCES "public"."efi_pix_keys"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efi_pix_key_receipts" ADD CONSTRAINT "efi_pix_key_receipts_efi_pix_key_session_id_efi_pix_key_sessions_id_fk" FOREIGN KEY ("efi_pix_key_session_id") REFERENCES "public"."efi_pix_key_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efi_pix_key_receipts" ADD CONSTRAINT "efi_pix_key_receipts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efi_pix_key_receipts" ADD CONSTRAINT "efi_pix_key_receipts_transacao_id_transacoes_id_fk" FOREIGN KEY ("transacao_id") REFERENCES "public"."transacoes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "efi_keys_available_idx" ON "efi_pix_keys" USING btree ("status","activated_at");--> statement-breakpoint
CREATE INDEX "efi_keys_expiry_idx" ON "efi_pix_keys" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "efi_keys_user_idx" ON "efi_pix_keys" USING btree ("assigned_user_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "uniq_active_efi_pix_session_per_user" ON "efi_pix_key_sessions" USING btree ("user_id") WHERE status IN ('ACTIVE', 'CLOSING');--> statement-breakpoint
CREATE INDEX "efi_pix_receipts_user_idx" ON "efi_pix_key_receipts" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "efi_pix_receipts_key_idx" ON "efi_pix_key_receipts" USING btree ("address_key","created_at");--> statement-breakpoint
CREATE INDEX "efi_pix_receipts_needs_credit_idx" ON "efi_pix_key_receipts" USING btree ("transacao_id");--> statement-breakpoint
ALTER TABLE "platform_settings" ADD COLUMN IF NOT EXISTS "efi_sandbox_enabled" boolean NOT NULL DEFAULT true;
