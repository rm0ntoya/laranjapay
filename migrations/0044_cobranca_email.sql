-- Cobrar por Email: campos opcionais em cobrancas pra suportar cobranças enviadas por email
-- (destinatário, cores de marca do merchant, timestamp de envio). Nenhuma coluna é NOT NULL
-- e nenhuma linha existente é tocada.
ALTER TABLE "cobrancas" ADD COLUMN IF NOT EXISTS "recipient_email" text;
ALTER TABLE "cobrancas" ADD COLUMN IF NOT EXISTS "primary_color" text;
ALTER TABLE "cobrancas" ADD COLUMN IF NOT EXISTS "accent_color" text;
ALTER TABLE "cobrancas" ADD COLUMN IF NOT EXISTS "email_sent_at" timestamp with time zone;
