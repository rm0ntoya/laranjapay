CREATE TABLE IF NOT EXISTS "vendedores_destaque" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "nome_exibicao" text NOT NULL,
  "username_exibicao" text NOT NULL,
  "avatar_asset_id" uuid,
  "valor_base_cents" bigint NOT NULL,
  "media_diaria_cents" bigint NOT NULL DEFAULT 0,
  "last_updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
