-- Log de disparos de lembrete/agradecimento (observabilidade): grava sucesso E
-- falha de cada tentativa de envio, pro merchant ver na página de config.
CREATE TABLE IF NOT EXISTS "reminder_send_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "cobranca_id" uuid NOT NULL REFERENCES "cobrancas"("id"),
  "channel" "charge_message_channel" NOT NULL,
  "kind" "charge_message_kind" NOT NULL,
  "step_number" integer NOT NULL,
  "success" boolean NOT NULL,
  "error" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "reminder_send_log_user_idx" ON "reminder_send_log" ("user_id", "created_at");
