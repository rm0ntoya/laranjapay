ALTER TABLE "contas" ADD COLUMN "saldo_onlyup_cents" bigint DEFAULT 0 NOT NULL;
ALTER TABLE "contas" ADD COLUMN "saldo_ggpix_cents" bigint DEFAULT 0 NOT NULL;

-- Backfill: reparte o saldo total existente entre as carteiras, proporcional ao que cada
-- provider efetivamente movimentou (cash_in líquido - cash_out), clampado em >= 0. Sem
-- movimentação por provider (ou saldo zerado), tudo cai em onlyup (carteira padrão).
WITH mov AS (
  SELECT
    c.id AS conta_id,
    GREATEST(COALESCE(SUM(t.liquido_cents) FILTER (WHERE t.provider = 'onlyup'), 0), 0) AS onlyup_raw,
    GREATEST(COALESCE(SUM(t.liquido_cents) FILTER (WHERE t.provider = 'ggpix'), 0), 0) AS ggpix_raw
  FROM contas c
  LEFT JOIN transacoes t
    ON t.user_id = c.user_id AND t.estado IN ('confirmed', 'completed')
  GROUP BY c.id
)
UPDATE contas c
SET
  saldo_onlyup_cents = CASE
    WHEN mov.onlyup_raw + mov.ggpix_raw = 0 THEN c.saldo_disponivel_cents
    ELSE FLOOR(c.saldo_disponivel_cents * mov.onlyup_raw::numeric / (mov.onlyup_raw + mov.ggpix_raw))
  END,
  saldo_ggpix_cents = CASE
    WHEN mov.onlyup_raw + mov.ggpix_raw = 0 THEN 0
    ELSE c.saldo_disponivel_cents - FLOOR(c.saldo_disponivel_cents * mov.onlyup_raw::numeric / (mov.onlyup_raw + mov.ggpix_raw))
  END
FROM mov
WHERE mov.conta_id = c.id;

ALTER TABLE "contas" ADD CONSTRAINT "saldo_onlyup_non_negative" CHECK ("saldo_onlyup_cents" >= 0);
ALTER TABLE "contas" ADD CONSTRAINT "saldo_ggpix_non_negative" CHECK ("saldo_ggpix_cents" >= 0);

-- saldo_wallets_sum_total (onlyup + ggpix = total) fica pra migration 0043, rodada só DEPOIS
-- do deploy do novo código. Rodar junto com este arquivo quebraria o código ANTIGO ainda em
-- produção (ele só atualiza saldo_disponivel_cents, não as colunas por carteira) durante a
-- janela entre esta migration e o deploy terminar.
