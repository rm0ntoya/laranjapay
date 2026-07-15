-- "Tentar novamente" no admin: persiste o destino do cash-out na própria transação
-- (linhas antigas ficam null = sem retry) + vínculo retry_of pra auditoria e trava
-- anti-duplicata (um failed só pode ter UMA retentativa não-falha).

ALTER TABLE transacoes ADD COLUMN IF NOT EXISTS pix_key text;
ALTER TABLE transacoes ADD COLUMN IF NOT EXISTS pix_key_type text;
ALTER TABLE transacoes ADD COLUMN IF NOT EXISTS recipient_document text;
ALTER TABLE transacoes ADD COLUMN IF NOT EXISTS retry_of uuid;

CREATE INDEX IF NOT EXISTS transacoes_retry_of_idx ON transacoes (retry_of) WHERE retry_of IS NOT NULL;
