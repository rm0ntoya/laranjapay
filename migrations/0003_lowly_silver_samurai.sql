CREATE TABLE "contatos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"pix_key" text NOT NULL,
	"pix_key_type" text NOT NULL,
	"banco" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contatos_user_pix_key_unique" UNIQUE("user_id","pix_key")
);
--> statement-breakpoint
ALTER TABLE "contatos" ADD CONSTRAINT "contatos_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;