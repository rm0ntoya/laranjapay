DO $$ BEGIN
  CREATE TYPE card_cobranca_status AS ENUM ('pending','confirmed','received','refused','refunded','chargeback');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS card_cobrancas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  valor_cents bigint NOT NULL,
  taxa_cents bigint NOT NULL,
  liquido_cents bigint NOT NULL,
  custo_gateway_cents bigint NOT NULL DEFAULT 0,
  descricao text,
  installment_count integer NOT NULL DEFAULT 1,
  status card_cobranca_status NOT NULL DEFAULT 'pending',
  card_brand text,
  card_last4 text,
  asaas_payment_id text,
  payer_name text NOT NULL,
  payer_cpf_cnpj text NOT NULL,
  payer_email text,
  refused_reason text,
  confirmed_at timestamptz,
  received_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS card_cobrancas_user_idx ON card_cobrancas (user_id, created_at);
CREATE INDEX IF NOT EXISTS card_cobrancas_asaas_id_idx ON card_cobrancas (asaas_payment_id);

ALTER TABLE payment_links ADD COLUMN IF NOT EXISTS accepts_card boolean NOT NULL DEFAULT false;
ALTER TABLE payment_links ADD COLUMN IF NOT EXISTS max_installments integer NOT NULL DEFAULT 1;

ALTER TABLE link_payments ADD COLUMN IF NOT EXISTS card_cobranca_id uuid UNIQUE REFERENCES card_cobrancas(id);
ALTER TABLE link_payments DROP CONSTRAINT IF EXISTS link_payments_one_charge_chk;
ALTER TABLE link_payments ADD CONSTRAINT link_payments_one_charge_chk
  CHECK (num_nonnulls(cobranca_id, boleto_cobranca_id, card_cobranca_id) = 1);
