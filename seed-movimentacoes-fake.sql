-- Seed de movimentações falsas — conta do usuário "rmontoya".
-- 1) Remove TODAS as transações/ledger_entries atuais dessa conta (apaga o extrato).
-- 2) Recria do zero: vários depósitos (cash_in) de "PLATAFORMA DE JOGOS LTDA" entre R$2.000 e R$8.000,
--    e várias saídas (cash_out) só para "RUAN PABLO" — a última saída é R$12.766,88.
-- Execute tudo de uma vez (transação única, rollback se algo falhar).

BEGIN;

DO $$
DECLARE
  v_user_id    uuid;
  v_conta_id   uuid;
  v_tx_id      uuid;
  v_time       timestamptz := now() - interval '20 days';
  v_balance    bigint := 0;
  v_amt        bigint;
  v_final_amt  bigint := 1276688; -- R$12.766,88
  i            int;
BEGIN
  SELECT id INTO v_user_id FROM users WHERE username = 'rmontoya';
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'usuário com username=rmontoya não encontrado';
  END IF;

  SELECT id INTO v_conta_id FROM contas WHERE user_id = v_user_id;
  IF v_conta_id IS NULL THEN
    RAISE EXCEPTION 'conta não encontrada para user_id=%', v_user_id;
  END IF;

  -- 1) limpa extrato atual dessa conta (remove primeiro o que referencia transacoes)
  DELETE FROM ledger_entries WHERE conta_id = v_conta_id;
  DELETE FROM webhook_eventos WHERE transacao_id IN (SELECT id FROM transacoes WHERE user_id = v_user_id);
  UPDATE cobrancas SET transacao_id = NULL WHERE transacao_id IN (SELECT id FROM transacoes WHERE user_id = v_user_id);
  DELETE FROM transacoes WHERE user_id = v_user_id;
  UPDATE contas SET saldo_disponivel_cents = 0, saldo_a_liberar_cents = 0, updated_at = now() WHERE id = v_conta_id;

  -- 2) vários depósitos aleatórios entre R$2.000 e R$8.000 (cash_in) — "PLATAFORMA DE JOGOS LTDA"
  FOR i IN 1..6 LOOP
    v_amt := floor(random() * (800000 - 200000 + 1) + 200000)::bigint; -- 200000..800000 centavos
    v_time := v_time + (floor(random() * 3) + 1) * interval '1 day';

    INSERT INTO transacoes (user_id, direcao, estado, valor_base_cents, taxa_cents, custo_bspay_cents, liquido_cents, contraparte, idempotency_key, created_at)
    VALUES (v_user_id, 'cash_in', 'completed', v_amt, 0, 0, v_amt, 'PLATAFORMA DE JOGOS LTDA', 'seed-fake-in-' || i, v_time)
    RETURNING id INTO v_tx_id;

    INSERT INTO ledger_entries (conta_id, transacao_id, categoria, valor_cents, created_at)
    VALUES (v_conta_id, v_tx_id, 'bruto', v_amt, v_time);

    v_balance := v_balance + v_amt;
  END LOOP;

  -- 3) várias saídas aleatórias (cash_out) — todas para "RUAN PABLO", valores baixos, em dias ANTERIORES.
  --    nunca hoje (só a saída final é hoje) — cada uma fica pelo menos 1 dia antes de "now()".
  FOR i IN 1..4 LOOP
    v_time := v_time + (floor(random() * 2) + 1) * interval '1 day';
    v_time := least(v_time, now() - interval '1 day' - (4 - i) * interval '1 day');

    v_amt := floor(random() * 100000 + 20000)::bigint; -- 200..1200 reais (valores baixos)
    IF v_amt > (v_balance - v_final_amt - 100000) THEN
      v_amt := greatest((v_balance - v_final_amt - 100000), 20000);
    END IF;
    IF v_amt < 20000 THEN
      CONTINUE; -- pula essa saída se não houver saldo confortável, segue pra próxima iteração
    END IF;

    INSERT INTO transacoes (user_id, direcao, estado, valor_base_cents, taxa_cents, custo_bspay_cents, liquido_cents, contraparte, idempotency_key, created_at)
    VALUES (v_user_id, 'cash_out', 'completed', v_amt, 0, 0, -v_amt, 'RUAN PABLO', 'seed-fake-out-' || i, v_time)
    RETURNING id INTO v_tx_id;

    INSERT INTO ledger_entries (conta_id, transacao_id, categoria, valor_cents, created_at)
    VALUES (v_conta_id, v_tx_id, 'bruto', -v_amt, v_time);

    v_balance := v_balance - v_amt;
  END LOOP;

  -- 4) ÚLTIMA movimentação: saída de R$12.766,88 Pix p/ RUAN PABLO
  v_time := now();
  INSERT INTO transacoes (user_id, direcao, estado, valor_base_cents, taxa_cents, custo_bspay_cents, liquido_cents, contraparte, idempotency_key, created_at)
  VALUES (v_user_id, 'cash_out', 'completed', v_final_amt, 0, 0, -v_final_amt, 'RUAN PABLO', 'seed-fake-out-final', v_time)
  RETURNING id INTO v_tx_id;

  INSERT INTO ledger_entries (conta_id, transacao_id, categoria, valor_cents, created_at)
  VALUES (v_conta_id, v_tx_id, 'bruto', -v_final_amt, v_time);

  v_balance := v_balance - v_final_amt;

  -- 5) sincroniza saldo da conta com o total das movimentações criadas
  UPDATE contas SET saldo_disponivel_cents = v_balance, updated_at = v_time WHERE id = v_conta_id;

  RAISE NOTICE 'saldo final da conta %: % centavos (R$ %)', v_conta_id, v_balance, (v_balance/100.0);
END $$;

COMMIT;

-- Confere resultado:
-- SELECT u.username, c.saldo_disponivel_cents/100.0 AS saldo_reais
-- FROM contas c JOIN users u ON u.id = c.user_id WHERE u.username = 'rmontoya';
-- SELECT direcao, contraparte, valor_base_cents/100.0 AS valor, created_at
-- FROM transacoes t JOIN users u ON u.id = t.user_id WHERE u.username = 'rmontoya' ORDER BY created_at;
