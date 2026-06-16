/**
 * Recuperação idempotente da migration 0007 em produção.
 *
 * Contexto: o schema do 0007 (enums/tabelas/coluna do sistema de link de pagamento)
 * já existe no banco de produção (provavelmente aplicado via `drizzle-kit push`),
 * mas o journal `drizzle.__drizzle_migrations` não registra o 0007. Por isso
 * `npm run db:migrate` tenta recriar e colide ("type discount_type already exists").
 *
 * Este script: (1) cria qualquer objeto faltante com guards IF NOT EXISTS / DO-block
 * (nunca dropa, zero risco de dado); (2) registra o 0007 no journal. Depois disso o
 * `npm run db:migrate` passa a tratar o 0007 como aplicado.
 *
 * Uso: DATABASE_URL="postgres://..." npx tsx scripts/recover-0007.ts
 */
import 'dotenv/config';
import postgres from 'postgres';

const HASH_0007 = '82b136f80d4d313eece7090e5e871b5c6fb56c0ed9c62214d777d2bf9f30d648';
const WHEN_0007 = 1781613340027;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL ausente');
    process.exit(1);
  }
  const sql = postgres(url, { max: 1 });

  await sql.begin(async (tx) => {
    // 1) Enums (CREATE TYPE não tem IF NOT EXISTS -> DO block)
    for (const [name, vals] of [
      ['discount_type', `'percent', 'fixed'`],
      ['fee_mode', `'absorb', 'pass'`],
      ['link_payment_status', `'pending', 'paid', 'expired'`],
      ['link_status', `'active', 'paused'`],
      ['price_mode', `'fixed', 'open', 'product'`],
    ] as const) {
      await tx.unsafe(
        `DO $$ BEGIN CREATE TYPE "public"."${name}" AS ENUM(${vals}); EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      );
    }

    // 2) Tabelas (IF NOT EXISTS)
    await tx.unsafe(`CREATE TABLE IF NOT EXISTS "link_assets" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid NOT NULL,
      "mime" text NOT NULL,
      "size_bytes" integer NOT NULL,
      "data" "bytea" NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL
    );`);
    await tx.unsafe(`CREATE TABLE IF NOT EXISTS "products" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid NOT NULL,
      "name" text NOT NULL,
      "description" text,
      "price_cents" bigint NOT NULL,
      "image_asset_id" uuid,
      "active" boolean DEFAULT true NOT NULL,
      "archived_at" timestamp with time zone,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL
    );`);
    // garante a coluna "active" caso products já exista de versão antiga sem ela
    await tx.unsafe(`ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "active" boolean DEFAULT true NOT NULL;`);
    await tx.unsafe(`CREATE TABLE IF NOT EXISTS "coupons" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid NOT NULL,
      "payment_link_id" uuid,
      "code" text NOT NULL,
      "discount_type" "discount_type" NOT NULL,
      "discount_value" integer NOT NULL,
      "max_redemptions" integer,
      "redeemed_count" integer DEFAULT 0 NOT NULL,
      "expires_at" timestamp with time zone,
      "active" boolean DEFAULT true NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      CONSTRAINT "coupons_user_code_unique" UNIQUE("user_id","code")
    );`);
    await tx.unsafe(`CREATE TABLE IF NOT EXISTS "link_payments" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "payment_link_id" uuid NOT NULL,
      "cobranca_id" uuid NOT NULL,
      "coupon_id" uuid,
      "payer_name" text,
      "gross_amount_cents" bigint NOT NULL,
      "discount_cents" bigint DEFAULT 0 NOT NULL,
      "status" "link_payment_status" DEFAULT 'pending' NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      CONSTRAINT "link_payments_cobranca_id_unique" UNIQUE("cobranca_id")
    );`);
    await tx.unsafe(`CREATE TABLE IF NOT EXISTS "payment_links" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid NOT NULL,
      "slug" text NOT NULL,
      "title" text NOT NULL,
      "description" text,
      "price_mode" "price_mode" NOT NULL,
      "product_id" uuid,
      "amount_cents" bigint,
      "min_amount_cents" bigint,
      "max_amount_cents" bigint,
      "fee_mode" "fee_mode" DEFAULT 'absorb' NOT NULL,
      "banner_asset_id" uuid,
      "primary_color" text DEFAULT '#10b981' NOT NULL,
      "accent_color" text DEFAULT '#0ea5e9' NOT NULL,
      "collect_payer_name" boolean DEFAULT true NOT NULL,
      "expires_at" timestamp with time zone,
      "max_uses" integer,
      "used_count" integer DEFAULT 0 NOT NULL,
      "status" "link_status" DEFAULT 'active' NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
      CONSTRAINT "payment_links_slug_unique" UNIQUE("slug")
    );`);

    // 3) Coluna em cobrancas
    await tx.unsafe(`ALTER TABLE "cobrancas" ADD COLUMN IF NOT EXISTS "payment_link_id" uuid;`);

    // 4) Foreign keys (ADD CONSTRAINT não tem IF NOT EXISTS -> DO block)
    const fks: [string, string][] = [
      ['link_assets', `ADD CONSTRAINT "link_assets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")`],
      ['products', `ADD CONSTRAINT "products_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")`],
      ['products', `ADD CONSTRAINT "products_image_asset_id_link_assets_id_fk" FOREIGN KEY ("image_asset_id") REFERENCES "public"."link_assets"("id")`],
      ['coupons', `ADD CONSTRAINT "coupons_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")`],
      ['coupons', `ADD CONSTRAINT "coupons_payment_link_id_payment_links_id_fk" FOREIGN KEY ("payment_link_id") REFERENCES "public"."payment_links"("id")`],
      ['link_payments', `ADD CONSTRAINT "link_payments_payment_link_id_payment_links_id_fk" FOREIGN KEY ("payment_link_id") REFERENCES "public"."payment_links"("id")`],
      ['link_payments', `ADD CONSTRAINT "link_payments_cobranca_id_cobrancas_id_fk" FOREIGN KEY ("cobranca_id") REFERENCES "public"."cobrancas"("id")`],
      ['link_payments', `ADD CONSTRAINT "link_payments_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id")`],
      ['payment_links', `ADD CONSTRAINT "payment_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id")`],
      ['payment_links', `ADD CONSTRAINT "payment_links_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id")`],
      ['payment_links', `ADD CONSTRAINT "payment_links_banner_asset_id_link_assets_id_fk" FOREIGN KEY ("banner_asset_id") REFERENCES "public"."link_assets"("id")`],
    ];
    for (const [table, clause] of fks) {
      await tx.unsafe(
        `DO $$ BEGIN ALTER TABLE "${table}" ${clause} ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN null; END $$;`,
      );
    }

    // 5) Índices (IF NOT EXISTS)
    await tx.unsafe(`CREATE INDEX IF NOT EXISTS "products_user_idx" ON "products" USING btree ("user_id","created_at");`);
    await tx.unsafe(`CREATE INDEX IF NOT EXISTS "coupons_link_idx" ON "coupons" USING btree ("payment_link_id");`);
    await tx.unsafe(`CREATE INDEX IF NOT EXISTS "link_payments_link_idx" ON "link_payments" USING btree ("payment_link_id","created_at");`);
    await tx.unsafe(`CREATE INDEX IF NOT EXISTS "payment_links_user_idx" ON "payment_links" USING btree ("user_id","created_at");`);

    // 6) Marca o 0007 como aplicado no journal do drizzle (se ainda não estiver)
    await tx.unsafe(
      `INSERT INTO drizzle."__drizzle_migrations" (hash, created_at)
       SELECT '${HASH_0007}', ${WHEN_0007}
       WHERE NOT EXISTS (SELECT 1 FROM drizzle."__drizzle_migrations" WHERE hash = '${HASH_0007}');`,
    );
  });

  // Verificação final
  const tabs = await sql`
    SELECT tablename FROM pg_tables
    WHERE schemaname='public'
      AND tablename IN ('payment_links','products','coupons','link_payments','link_assets')
    ORDER BY tablename`;
  const journaled = await sql`SELECT 1 FROM drizzle."__drizzle_migrations" WHERE hash = ${HASH_0007}`;
  console.log('tabelas de link presentes:', tabs.map((t) => t.tablename).join(', '));
  console.log('0007 no journal:', journaled.length > 0 ? 'sim' : 'NAO');

  await sql.end();
  console.log('recover-0007 OK');
}

main().catch((err) => {
  console.error('recover-0007 falhou:', err);
  process.exit(1);
});
