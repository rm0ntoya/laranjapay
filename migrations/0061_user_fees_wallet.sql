ALTER TABLE "user_fees" ADD COLUMN IF NOT EXISTS "wallet" text NOT NULL DEFAULT 'onlyup';
ALTER TABLE "user_fees" DROP CONSTRAINT IF EXISTS "user_fees_pkey";
ALTER TABLE "user_fees" ADD PRIMARY KEY ("user_id", "wallet");
ALTER TABLE "user_fees" ALTER COLUMN "wallet" DROP DEFAULT;
