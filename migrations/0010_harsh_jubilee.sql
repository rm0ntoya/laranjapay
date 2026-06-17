CREATE TABLE "fee_config" (
	"id" text PRIMARY KEY DEFAULT 'global' NOT NULL,
	"cash_in_percent_bps" integer NOT NULL,
	"cash_in_fixed_cents" integer NOT NULL,
	"cash_out_percent_bps" integer NOT NULL,
	"cash_out_fixed_cents" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_fees" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"cash_in_percent_bps" integer,
	"cash_in_fixed_cents" integer,
	"cash_out_percent_bps" integer,
	"cash_out_fixed_cents" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_fees" ADD CONSTRAINT "user_fees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;

INSERT INTO "fee_config" ("id","cash_in_percent_bps","cash_in_fixed_cents","cash_out_percent_bps","cash_out_fixed_cents")
VALUES ('global', 200, 50, 200, 50) ON CONFLICT ("id") DO NOTHING;