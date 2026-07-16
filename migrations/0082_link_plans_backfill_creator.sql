-- migrations/0082_link_plans_backfill_creator.sql
-- Backfill dos links checkout_template='creator': cada item de creator_packs_json vira
-- 1 linha em link_plans (price_mode='fixed', valor exato do pack — fecha a brecha de
-- "preço fixo disfarçado de faixa aberta" descrita na spec). has_delivery era link-level;
-- aplicado igualmente a todos os packs desse link (limitação aceita no backfill — o dono
-- pode diferenciar por plano manualmente depois, na tela de edição nova).
DO $$
DECLARE
  link_row RECORD;
  pack JSONB;
  idx INTEGER;
BEGIN
  FOR link_row IN
    SELECT id, creator_packs_json, has_delivery, delivery_content, delivery_email_subject, delivery_email_body
    FROM payment_links
    WHERE checkout_template = 'creator' AND creator_packs_json IS NOT NULL
  LOOP
    idx := 0;
    FOR pack IN SELECT * FROM jsonb_array_elements(link_row.creator_packs_json::jsonb)
    LOOP
      INSERT INTO link_plans (
        link_id, name, price_mode, amount_cents, is_default, sort_order,
        delivery_type, delivery_content, delivery_email_subject, delivery_email_body
      ) VALUES (
        link_row.id,
        pack->>'label',
        'fixed',
        (pack->>'priceCents')::bigint,
        false,
        idx,
        (CASE WHEN link_row.has_delivery THEN 'email_content' ELSE 'none' END)::plan_delivery_type,
        link_row.delivery_content,
        link_row.delivery_email_subject,
        link_row.delivery_email_body
      );
      idx := idx + 1;
    END LOOP;
  END LOOP;
END $$;
