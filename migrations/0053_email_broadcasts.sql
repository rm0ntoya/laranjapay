-- Broadcast Email (Plano 2b, Task 4): disparo em massa de email HTML/CSS customizável
-- pra todo usuário cadastrado (email é NOT NULL/UNIQUE em users, então hoje é "todo
-- mundo" — quando a Task 5 adicionar opt-out de email, o filtro muda pra excluir
-- quem descadastrou). email_broadcasts é a campanha (1 linha por disparo);
-- email_broadcast_recipients é 1 linha por destinatário, processada em lotes pequenos
-- pelo cron (/api/cron/broadcast-email) — nunca enviada de uma vez só (evita timeout
-- de função e rajada excessiva pro provedor SMTP). Mesmo padrão da Task 3
-- (whatsapp_broadcasts / whatsapp_broadcast_recipients, migration 0052).
CREATE TABLE IF NOT EXISTS "email_broadcasts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "admin_id" uuid NOT NULL REFERENCES "users"("id"),
  "subject" text NOT NULL,
  "html_body" text NOT NULL,
  "status" text NOT NULL DEFAULT 'queued',
  "total_targets" integer NOT NULL DEFAULT 0,
  "sent_count" integer NOT NULL DEFAULT 0,
  "failed_count" integer NOT NULL DEFAULT 0,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "finished_at" timestamp with time zone
);
CREATE TABLE IF NOT EXISTS "email_broadcast_recipients" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "broadcast_id" uuid NOT NULL REFERENCES "email_broadcasts"("id"),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "status" text NOT NULL DEFAULT 'pending',
  "error" text,
  "sent_at" timestamp with time zone,
  CONSTRAINT "email_broadcast_recipients_broadcast_user_unique" UNIQUE ("broadcast_id", "user_id")
);
CREATE INDEX IF NOT EXISTS "email_broadcast_recipients_pending_idx"
  ON "email_broadcast_recipients" ("broadcast_id", "status");
