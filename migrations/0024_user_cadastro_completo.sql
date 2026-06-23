-- Cadastro completo: perfil (whatsapp/ramo/site) + endereço (ViaCEP) no fluxo multi-step.
ALTER TABLE "users" ADD COLUMN "whatsapp" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "ramo_atuacao" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "site" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "cep" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "logradouro" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "numero" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "complemento" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "bairro" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "cidade" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "uf" text;
