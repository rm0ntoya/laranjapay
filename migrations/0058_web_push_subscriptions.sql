-- Assinatura de Web Push (protocolo padrão do browser, RFC 8030) por usuário — um
-- usuário pode ter N assinaturas (uma por aparelho/instalação de PWA). `endpoint` é
-- único porque `saveSubscription` faz upsert por ele (reinstalar o PWA ou reconceder
-- permissão no mesmo aparelho reaproveita a linha, nunca duplica). `p256dh`/`auth` são
-- as chaves de criptografia da assinatura, exigidas pelo protocolo Web Push.
CREATE TABLE IF NOT EXISTS "web_push_subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "endpoint" text NOT NULL UNIQUE,
  "p256dh" text NOT NULL,
  "auth" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "web_push_subscriptions_user_id_idx" ON "web_push_subscriptions" ("user_id");
