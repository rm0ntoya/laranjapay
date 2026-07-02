-- Índice parcial pra acelerar o filtro `status='pending'` do cron de lembretes
-- (findDueReminders, Task 5): sem ele, o scan varre a tabela cobrancas inteira a
-- cada tick de 5min. Parcial (WHERE status='pending') porque cobrancas pagas/
-- expiradas nunca entram nessa query e não precisam estar no índice.
CREATE INDEX IF NOT EXISTS "cobrancas_pending_reminder_idx" ON "cobrancas" ("status", "expires_at") WHERE status = 'pending';
