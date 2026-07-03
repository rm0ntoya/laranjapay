-- Registro de push tokens do app mobile (Expo). Um usuário pode ter vários tokens
-- (múltiplos aparelhos); "expo_token" é único porque o mesmo token nunca deveria
-- pertencer a duas linhas simultaneamente (reinstalar o app / logar em outro user
-- reusa a mesma linha via upsert em registerPushToken, ver src/services/push.ts).
CREATE TABLE IF NOT EXISTS "user_push_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "expo_token" text NOT NULL UNIQUE,
  "device_info" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "user_push_tokens_user_id_idx" ON "user_push_tokens" ("user_id");
