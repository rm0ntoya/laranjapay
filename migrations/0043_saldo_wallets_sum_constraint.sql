-- Rodar SOMENTE depois que o deploy do código que grava saldo_onlyup_cents/saldo_ggpix_cents
-- em conjunto com saldo_disponivel_cents já estiver em produção (services/ledger.ts). Antes
-- disso essa constraint quebraria qualquer cash-in/cash-out feito pelo código antigo.
ALTER TABLE "contas" ADD CONSTRAINT "saldo_wallets_sum_total" CHECK ("saldo_onlyup_cents" + "saldo_ggpix_cents" = "saldo_disponivel_cents");
