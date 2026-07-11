-- Cache de customer Asaas por AMBIENTE (sandbox/produção). Sem isso, um cus_ criado
-- no sandbox ficava cacheado e era enviado pra API de produção após trocar o toggle
-- → Asaas rejeita com invalid_customer em toda cobrança (PIX e boleto).

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS asaas_customer_id_sandbox text;

ALTER TABLE asaas_customers
  ADD COLUMN IF NOT EXISTS sandbox boolean NOT NULL DEFAULT false;

DROP INDEX IF EXISTS asaas_customers_owner_cpf_uq;

CREATE UNIQUE INDEX IF NOT EXISTS asaas_customers_owner_cpf_env_uq
  ON asaas_customers (owner_user_id, cpf_cnpj, sandbox);

-- Higiene: linhas pré-migration podem pertencer ao outro ambiente (não dá pra saber
-- em qual foram criadas). Cache é rebuildável — a próxima cobrança recria o customer
-- no ambiente certo (Cliente Fixo reencontra o dele via externalReference).
DELETE FROM asaas_customers;

UPDATE users SET asaas_customer_id = NULL;
