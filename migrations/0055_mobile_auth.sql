-- Auth mobile (Plano 3, Task 4 — base do app, Plano 4 depende disso). Duas tabelas novas:
-- mobile_refresh_tokens: refresh token OPACO (hash sha256, nunca texto puro), rotacionado a
-- cada /auth/refresh (token antigo marcado revoked_at, novo emitido) — mesmo padrão de
-- api_tokens (hashToken em src/lib/api-signature.ts). O access token (JWT curto, 15min,
-- claims { sub, typ: 'mobile', exp }) NÃO é persistido — verificação é stateless via
-- MOBILE_JWT_SECRET.
-- login_attempts: rate limit simples do /auth/login — só tentativas FALHAS são inseridas aqui;
-- login válido não conta. Janela de 5 tentativas/15min por email (ver assertLoginRateLimit em
-- src/services/mobile-auth.ts).
CREATE TABLE IF NOT EXISTS "mobile_refresh_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "token_hash" text NOT NULL UNIQUE,        -- sha256 do token; nunca guardar plano
  "expires_at" timestamp with time zone NOT NULL,
  "revoked_at" timestamp with time zone,
  "device_info" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "mobile_refresh_tokens_user_idx" ON "mobile_refresh_tokens" ("user_id");

CREATE TABLE IF NOT EXISTS "login_attempts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "login_attempts_email_created_idx" ON "login_attempts" ("email", "created_at");
