-- Override de lembretes por cobrança: opt-out individual. Quando false, findDueReminders
-- nunca considera esta cobrança pro cron de lembretes, mesmo com config de lembrete
-- habilitada pro usuário dono da cobrança.
ALTER TABLE "cobrancas" ADD COLUMN IF NOT EXISTS "reminders_enabled" boolean NOT NULL DEFAULT true;
