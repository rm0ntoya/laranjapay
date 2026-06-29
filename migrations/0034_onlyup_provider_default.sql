-- Atualizar default do campo provider de 'ggpix' para 'onlyup'
ALTER TABLE "cobrancas" ALTER COLUMN "provider" SET DEFAULT 'onlyup';
--> statement-breakpoint
ALTER TABLE "transacoes" ALTER COLUMN "provider" SET DEFAULT 'onlyup';
