-- client_id do GA4 capturado no cadastro. Permite atribuir a primeira venda
-- (que nasce no webhook, sem navegador) à visita original da landing.
ALTER TABLE users ADD COLUMN IF NOT EXISTS ga_client_id text;
