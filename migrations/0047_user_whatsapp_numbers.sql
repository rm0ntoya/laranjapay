-- WhatsApp número próprio (BYON): tabela de sessões por usuário
-- (user_whatsapp_numbers) + config global de taxa adicional aplicada em
-- cima do fee de cash-in normal, diferenciada por origem do número
-- (número da plataforma vs. número próprio do usuário).
CREATE TABLE IF NOT EXISTS "user_whatsapp_numbers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") UNIQUE,
  "session_id" text NOT NULL UNIQUE,          -- ex.: 'u-<userId>'
  "phone_display" text,                       -- número detectado após parear (informativo)
  "status" text NOT NULL DEFAULT 'pending',   -- pending | connected | disconnected
  "connected_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- Taxa adicional (em bps + fixo) aplicada por cima do fee de cash-in normal,
-- diferenciada por origem do número. Linha única id='global'.
CREATE TABLE IF NOT EXISTS "whatsapp_fee_config" (
  "id" text PRIMARY KEY DEFAULT 'global',
  "platform_number_percent_bps" integer NOT NULL DEFAULT 0,
  "platform_number_fixed_cents" integer NOT NULL DEFAULT 0,
  "own_number_percent_bps" integer NOT NULL DEFAULT 0,
  "own_number_fixed_cents" integer NOT NULL DEFAULT 0,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
INSERT INTO "whatsapp_fee_config" ("id") VALUES ('global') ON CONFLICT DO NOTHING;
