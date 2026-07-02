-- Order bump: oferta adicional opcional por step de lembrete (título + descrição +
-- valor adicional). Aceite (via link público /cobranca-bump/<cobrancaId>/<configId>)
-- gera nova cobrança = valor da cobrança viva + bump_amount_cents, e fica registrado
-- em bump_cobranca_id na própria linha claimada de cobranca_reminders_sent — mesmo
-- padrão de idempotência já usado por discount_cobranca_id.
ALTER TABLE "charge_message_configs" ADD COLUMN IF NOT EXISTS "bump_title" text;
ALTER TABLE "charge_message_configs" ADD COLUMN IF NOT EXISTS "bump_description" text;
ALTER TABLE "charge_message_configs" ADD COLUMN IF NOT EXISTS "bump_amount_cents" bigint;
ALTER TABLE "cobranca_reminders_sent" ADD COLUMN IF NOT EXISTS "bump_cobranca_id" uuid REFERENCES "cobrancas"("id");
