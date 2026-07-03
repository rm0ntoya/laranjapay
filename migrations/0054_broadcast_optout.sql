-- Opt-out de comunicados em massa (Plano 2b, Task 5 — LGPD). Duas colunas
-- independentes em `users`: opt-out de WhatsApp e de email podem ser controlados
-- separadamente no banco (ex.: um usuário clica no link de descadastro de um email
-- específico, o que só deve desativar o canal email), mas o toggle único no perfil
-- (app.config.seguranca.tsx) grava os dois juntos. Default `false` preserva o
-- comportamento atual dos broadcasts já em prod (Task 3/4): ninguém fica
-- retroativamente descadastrado por esta migration.
ALTER TABLE "users" ADD COLUMN "opted_out_whatsapp" boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "opted_out_email" boolean NOT NULL DEFAULT false;
