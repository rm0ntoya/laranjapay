-- Lembretes de cobrança: configuração de lembrete/agradecimento por merchant/canal
-- (charge_message_configs) + rastreio de envios já feitos, pra idempotência e pra
-- achar o próximo step devido (cobranca_reminders_sent).
DO $$ BEGIN
  CREATE TYPE "charge_message_channel" AS ENUM ('email', 'whatsapp');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "charge_message_kind" AS ENUM ('reminder', 'thank_you');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "charge_message_configs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "channel" "charge_message_channel" NOT NULL,
  "kind" "charge_message_kind" NOT NULL,
  "step_number" integer NOT NULL DEFAULT 0,
  "delay_minutes" integer,
  "message_template" text NOT NULL,
  "discount_percent" integer,
  "enabled" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "charge_message_configs_user_channel_kind_step_unique" UNIQUE ("user_id", "channel", "kind", "step_number")
);

CREATE TABLE IF NOT EXISTS "cobranca_reminders_sent" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "cobranca_id" uuid NOT NULL REFERENCES "cobrancas"("id"),
  "channel" "charge_message_channel" NOT NULL,
  "step_number" integer NOT NULL,
  "sent_at" timestamp with time zone NOT NULL DEFAULT now(),
  "discount_cobranca_id" uuid REFERENCES "cobrancas"("id"),
  CONSTRAINT "cobranca_reminders_sent_cobranca_channel_step_unique" UNIQUE ("cobranca_id", "channel", "step_number")
);
