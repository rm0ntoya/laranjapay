-- Rate limit dos endpoints de código do app mobile (Plano 4, Task 0.1: registro/verificação de
-- email/reset de senha). Tabela PRÓPRIA, separada de login_attempts (Plano 3 Task 4) de propósito:
-- login_attempts conta tentativas de LOGIN falhas; esta conta chamadas aos endpoints de código
-- (verify-email, resend-code, forgot-password, reset-password), 5/15min por email. Compartilhar
-- login_attempts (com uma coluna "kind", por exemplo) exigiria também alterar a query de
-- assertLoginRateLimit em src/services/mobile-auth.ts pra filtrar por kind — arriscar misturar os
-- dois contadores por engano. Tabela separada evita esse risco por completo, ao custo de uma
-- tabela a mais (mesmo padrão simples de login_attempts: id, email, created_at).
CREATE TABLE IF NOT EXISTS "verification_attempts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "verification_attempts_email_created_idx" ON "verification_attempts" ("email", "created_at");
