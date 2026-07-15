-- Chargeback/estorno de cartão é dívida do vendedor: o estorno debita o saldo mesmo que
-- ele já tenha sacado (saldo fica NEGATIVO — spec cartão, Task 4). Os CHECKs de
-- não-negatividade de saldo_disponivel/saldo_asaas impediam isso. A proteção contra
-- overdraft de SAQUE não depende deles: debitCashOut (ledger.ts) usa UPDATE condicional
-- `saldo_da_carteira >= total`, então uma carteira nunca saca mais do que tem.
-- onlyup/ggpix seguem non-negative (nenhum fluxo os negativa) e a soma por carteira
-- continua consistente (chargeback decrementa disponível E asaas pelo mesmo valor).
ALTER TABLE contas DROP CONSTRAINT IF EXISTS saldo_disponivel_non_negative;
ALTER TABLE contas DROP CONSTRAINT IF EXISTS saldo_asaas_non_negative;
