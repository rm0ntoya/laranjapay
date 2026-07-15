CREATE TABLE IF NOT EXISTS card_settings (
  id text PRIMARY KEY DEFAULT 'global',
  margin_percent_bps integer NOT NULL DEFAULT 0,
  margin_fixed_cents integer NOT NULL DEFAULT 0,
  hold_days integer NOT NULL DEFAULT 2,
  min_amount_cents integer NOT NULL DEFAULT 500,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO card_settings (id) VALUES ('global') ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS card_fee_tiers (
  id text PRIMARY KEY,
  min_installments integer NOT NULL,
  max_installments integer NOT NULL,
  cost_percent_bps integer NOT NULL,
  cost_fixed_cents integer NOT NULL,
  charged_percent_bps integer NOT NULL,
  charged_fixed_cents integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Seed com os custos reais da Asaas; charged = cost (margem 0 default), admin ajusta.
INSERT INTO card_fee_tiers (id, min_installments, max_installments, cost_percent_bps, cost_fixed_cents, charged_percent_bps, charged_fixed_cents) VALUES
  ('a_vista', 1, 1, 299, 49, 299, 49),
  ('p2_6',    2, 6, 349, 49, 349, 49),
  ('p7_12',   7, 12, 399, 49, 399, 49),
  ('p13_21',  13, 21, 429, 49, 429, 49)
ON CONFLICT (id) DO NOTHING;
