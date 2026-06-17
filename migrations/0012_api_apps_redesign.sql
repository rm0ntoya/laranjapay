-- migrations/0012_api_apps_redesign.sql
ALTER TABLE "api_apps" ADD COLUMN IF NOT EXISTS "use_case" text;
ALTER TABLE "api_apps" ADD COLUMN IF NOT EXISTS "description" text;

UPDATE "api_apps"
SET scopes = (
  SELECT array_agg(
    CASE elem
      WHEN 'cashin'       THEN 'pix.receive'
      WHEN 'cashout'      THEN 'pix.send'
      WHEN 'balance'      THEN 'balance.read'
      WHEN 'transactions' THEN 'transactions.read'
      WHEN 'profile'      THEN 'profile.read'
      ELSE elem
    END
  )
  FROM unnest(scopes) AS elem
);
