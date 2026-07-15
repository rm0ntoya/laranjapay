CREATE TABLE IF NOT EXISTS boleto_cobrancas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  payer_name text NOT NULL,
  payer_cpf_cnpj text NOT NULL,
  payer_email text,
  payer_phone text,
  valor_cents bigint NOT NULL,
  taxa_cents bigint NOT NULL,
  liquido_cents bigint NOT NULL,
  custo_gateway_cents bigint NOT NULL DEFAULT 0,
  descricao text,
  due_date date NOT NULL,
  discount_value numeric,
  discount_type text,
  discount_due_date_limit_days bigint,
  interest_percent numeric,
  fine_value numeric,
  fine_type text,
  status text NOT NULL DEFAULT 'pending',
  asaas_payment_id text,
  bank_slip_url text,
  identification_field text,
  invoice_url text,
  has_delivery boolean NOT NULL DEFAULT false,
  delivery_content text,
  delivery_email_subject text,
  delivery_email_body text,
  delivery_sent_at timestamptz,
  send_email_on_create boolean NOT NULL DEFAULT false,
  email_sent_at timestamptz,
  reminder_before_sent_at timestamptz,
  reminder_due_sent_at timestamptz,
  reminder_overdue_sent_at timestamptz,
  transacao_id uuid REFERENCES transacoes(id),
  paid_at timestamptz,
  canceled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS boleto_cobrancas_user_idx ON boleto_cobrancas (user_id, created_at);
CREATE INDEX IF NOT EXISTS boleto_cobrancas_due_idx ON boleto_cobrancas (status, due_date);
CREATE INDEX IF NOT EXISTS boleto_cobrancas_asaas_id_idx ON boleto_cobrancas (asaas_payment_id);

ALTER TABLE payment_links ADD COLUMN IF NOT EXISTS accepts_boleto boolean NOT NULL DEFAULT false;

ALTER TABLE link_payments ALTER COLUMN cobranca_id DROP NOT NULL;
ALTER TABLE link_payments ADD COLUMN IF NOT EXISTS boleto_cobranca_id uuid REFERENCES boleto_cobrancas(id);
-- Invariante: no máx 1 link_payment por boleto (espelha a unique de cobranca_id).
-- NULLs distintos no Postgres → linhas PIX (boleto_cobranca_id NULL) não colidem.
CREATE UNIQUE INDEX IF NOT EXISTS link_payments_boleto_cobranca_id_uq
  ON link_payments (boleto_cobranca_id) WHERE boleto_cobranca_id IS NOT NULL;

-- Invariante: exatamente UM de (cobranca_id, boleto_cobranca_id) preenchido por linha.
-- Guardado em DO block porque Postgres não suporta ADD CONSTRAINT IF NOT EXISTS.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'link_payments_one_charge_chk') THEN
    ALTER TABLE link_payments ADD CONSTRAINT link_payments_one_charge_chk
      CHECK ((cobranca_id IS NOT NULL) <> (boleto_cobranca_id IS NOT NULL));
  END IF;
END $$;
