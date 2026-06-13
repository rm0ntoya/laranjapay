CREATE TABLE "kyc_sessions" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"didit_session_id" text NOT NULL,
	"didit_status" text NOT NULL,
	"decision_summary" jsonb,
	"url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kyc_sessions" ADD CONSTRAINT "kyc_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;