ALTER TABLE contas ADD COLUMN IF NOT EXISTS saldo_asaas_cents bigint NOT NULL DEFAULT 0;

ALTER TABLE contas DROP CONSTRAINT IF EXISTS saldo_wallets_sum_total;

ALTER TABLE contas ADD CONSTRAINT saldo_wallets_sum_total
  CHECK (saldo_onlyup_cents + saldo_ggpix_cents + saldo_asaas_cents = saldo_disponivel_cents);

ALTER TABLE contas ADD CONSTRAINT saldo_asaas_non_negative CHECK (saldo_asaas_cents >= 0);
