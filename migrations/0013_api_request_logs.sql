CREATE TABLE IF NOT EXISTS "api_request_logs" (
  "id" uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  "app_id" uuid NOT NULL REFERENCES "api_apps"("id") ON DELETE CASCADE,
  "endpoint" text NOT NULL,
  "method" text NOT NULL DEFAULT 'GET',
  "status_code" integer NOT NULL,
  "duration_ms" integer,
  "ip" text,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "api_request_logs_app_idx" ON "api_request_logs" ("app_id", "created_at" DESC);
