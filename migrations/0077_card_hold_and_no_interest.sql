ALTER TABLE payment_links ADD COLUMN IF NOT EXISTS max_installments_no_interest integer NOT NULL DEFAULT 1;
ALTER TABLE card_cobrancas ADD COLUMN IF NOT EXISTS available_at timestamptz;
ALTER TABLE card_cobrancas ADD COLUMN IF NOT EXISTS released_at timestamptz;
CREATE INDEX IF NOT EXISTS card_cobrancas_release_idx ON card_cobrancas (status, released_at, available_at);
