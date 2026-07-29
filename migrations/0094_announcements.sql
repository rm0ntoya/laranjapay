CREATE TYPE "announcement_scope" AS ENUM ('global', 'user');

CREATE TABLE IF NOT EXISTS "announcements" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "message" text NOT NULL,
  "scope" "announcement_scope" NOT NULL,
  "target_user_id" uuid REFERENCES "users"("id"),
  "active" boolean DEFAULT true NOT NULL,
  "created_by" uuid REFERENCES "users"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "announcement_dismissals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "announcement_id" uuid NOT NULL REFERENCES "announcements"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "dismissed_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "announcement_dismissals_unique" UNIQUE("announcement_id","user_id")
);

CREATE INDEX IF NOT EXISTS "announcements_active_idx" ON "announcements" ("active", "scope");
CREATE INDEX IF NOT EXISTS "announcement_dismissals_user_idx" ON "announcement_dismissals" ("user_id");
