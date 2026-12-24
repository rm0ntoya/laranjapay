-- Histórico de execução dos crons.
--
-- Existe porque entre a migração pro Vercel e 2026-08-04 NENHUM cron rodou em produção e
-- ninguém percebeu por meses: cartão não virava linha no extrato, webhooks não eram
-- entregues, comissões não liberavam. O sintoma aparecia longe da causa. Sem registro de
-- execução, "o job parou" é indistinguível de "não havia o que fazer".
--
-- Uma linha por execução (sucesso ou falha). A tela de admin lê a última de cada job e
-- compara com o intervalo esperado para dizer se está atrasado.
CREATE TABLE IF NOT EXISTS cron_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  duration_ms integer,
  ok boolean NOT NULL DEFAULT false,
  -- Resumo do retorno do job (ex.: {"liberadas":3}) — o que permite ver que rodou E o que fez.
  resultado jsonb,
  erro text
);

-- A consulta quente é "última execução de cada job".
CREATE INDEX IF NOT EXISTS cron_runs_job_started_idx ON cron_runs (job, started_at DESC);
-- Usado pela limpeza de retenção.
CREATE INDEX IF NOT EXISTS cron_runs_started_idx ON cron_runs (started_at);
