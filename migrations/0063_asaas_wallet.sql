ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS wallet_onlyup_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS wallet_ggpix_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS wallet_asaas_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS asaas_cliente_fixo_enabled boolean NOT NULL DEFAULT true;

ALTER TABLE users ADD COLUMN IF NOT EXISTS asaas_customer_id text;

CREATE TABLE IF NOT EXISTS asaas_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users(id),
  cpf_cnpj text NOT NULL,
  asaas_customer_id text NOT NULL,
  name text NOT NULL,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS asaas_customers_owner_cpf_uq
  ON asaas_customers (owner_user_id, cpf_cnpj);
