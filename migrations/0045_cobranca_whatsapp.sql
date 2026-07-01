-- Cobrar por WhatsApp: campos opcionais em cobrancas pra suportar cobranças enviadas por
-- WhatsApp (destinatário, timestamp de envio). Nenhuma coluna é NOT NULL e nenhuma linha
-- existente é tocada.
ALTER TABLE "cobrancas" ADD COLUMN IF NOT EXISTS "recipient_phone" text;
ALTER TABLE "cobrancas" ADD COLUMN IF NOT EXISTS "whatsapp_sent_at" timestamp with time zone;
