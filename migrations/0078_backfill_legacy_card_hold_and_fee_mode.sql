-- Backfill pós-migration 0077 (card_hold_and_no_interest), one-shot e idempotente por
-- construção (cada UPDATE só afeta linhas que ainda satisfazem o WHERE — depois de rodar
-- uma vez, essas linhas deixam de bater na condição e re-rodar a migration é inócuo).

-- Issue 2: linhas `card_cobrancas` de ANTES desta feature (status='received', já creditadas
-- ao vendedor pela lógica antiga de crédito imediato) têm released_at/available_at NULL
-- porque essas colunas não existiam quando foram criadas. Sem esse backfill,
-- getSaldoPendenteCartao (card-balance-release.ts) as contaria como "Saldo Pendente" pra
-- sempre (dinheiro já disponível E contado de novo como pendente) e o cron nunca as tocaria
-- (available_at IS NULL nunca satisfaz `available_at <= now()`). Marcamos released_at =
-- received_at pra refletir que já foram liberadas (foram, sob a lógica antiga).
UPDATE card_cobrancas SET released_at = received_at
WHERE status = 'received' AND released_at IS NULL AND available_at IS NULL;

-- Issue 3: a migration 0077 setou max_installments_no_interest = 1 (novo default) pra TODOS
-- os links existentes, inclusive os que já tinham fee_mode='absorb' (vendedor sempre absorve
-- a taxa, independente do parcelamento, no comportamento antigo). Com a lógica de checkout
-- desta feature (Task B2), que deriva absorb/pass de installmentCount <= maxInstallmentsNoInterest
-- e ignora fee_mode, isso mudaria silenciosamente o comportamento pra esses links: passariam
-- a repassar a taxa ao comprador em qualquer parcelamento >= 2x. Preserva o comportamento
-- anterior desses links pré-existentes elevando o limite pra max_installments (absorve em
-- todo parcelamento que já ofereciam). Links NOVOS continuam com o default 1 (intenção
-- original do plano: vendedor opta por repassar taxa em parcelamentos maiores).
UPDATE payment_links SET max_installments_no_interest = max_installments
WHERE accepts_card = true AND fee_mode = 'absorb' AND max_installments_no_interest = 1;
