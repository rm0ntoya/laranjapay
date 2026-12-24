-- Estorno pode deixar QUALQUER carteira negativa, não só a asaas.
--
-- A migration 0074 removeu as travas de não-negatividade de `saldo_disponivel_cents` e
-- `saldo_asaas_cents` para o chargeback de cartão poder debitar mesmo depois do saque. O
-- estorno manual (services/admin/estorno-manual.ts) aplica a mesma regra a transações de
-- qualquer carteira: se o comprador desfez o pagamento no banco, o dinheiro sai do vendedor
-- mesmo que ele já tenha sacado. Com as travas abaixo, um estorno de Pix onlyup/ggpix/efi
-- falharia com violação de CHECK em vez de registrar a dívida.
--
-- A trava de SOMA (saldo_wallets_sum_total) continua valendo: ela é o invariante que importa
-- de verdade, e o débito mexe nas duas pontas ao mesmo tempo.
ALTER TABLE contas DROP CONSTRAINT IF EXISTS saldo_onlyup_non_negative;
ALTER TABLE contas DROP CONSTRAINT IF EXISTS saldo_ggpix_non_negative;
ALTER TABLE contas DROP CONSTRAINT IF EXISTS saldo_efi_non_negative;
