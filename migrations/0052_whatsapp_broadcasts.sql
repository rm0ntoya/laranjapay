-- Broadcast WhatsApp (Plano 2b, Task 3): disparo em massa de foto + legenda pra todo
-- usuário com whatsapp cadastrado, usando a sessão fixa `admin-broadcast` (Task 2).
-- whatsapp_broadcasts é a campanha (1 linha por disparo); whatsapp_broadcast_recipients
-- é 1 linha por destinatário, processada em lotes pequenos pelo cron
-- (/api/cron/broadcast-whatsapp) — nunca enviada de uma vez só (risco de ban por rajada).
CREATE TABLE IF NOT EXISTS "whatsapp_broadcasts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "admin_id" uuid NOT NULL REFERENCES "users"("id"),
  "image_asset_id" uuid NOT NULL REFERENCES "link_assets"("id"),
  "caption" text NOT NULL,
  "status" text NOT NULL DEFAULT 'queued', -- queued | sending | done | cancelled
  "total_targets" integer NOT NULL DEFAULT 0,
  "sent_count" integer NOT NULL DEFAULT 0,
  "failed_count" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "finished_at" timestamp with time zone
);
CREATE TABLE IF NOT EXISTS "whatsapp_broadcast_recipients" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "broadcast_id" uuid NOT NULL REFERENCES "whatsapp_broadcasts"("id"),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "status" text NOT NULL DEFAULT 'pending', -- pending | sent | failed | skipped_optout
  "error" text,
  "sent_at" timestamp with time zone,
  CONSTRAINT "whatsapp_broadcast_recipients_broadcast_user_unique" UNIQUE ("broadcast_id", "user_id")
);
CREATE INDEX IF NOT EXISTS "whatsapp_broadcast_recipients_pending_idx"
  ON "whatsapp_broadcast_recipients" ("broadcast_id", "status");
