import { pgTable, uuid, text, integer, timestamp, boolean, jsonb, index } from 'drizzle-orm/pg-core';

/** Histórico de execução dos crons (migration 0098). Ver o comentário da migration: existe
 *  porque um cron parado é invisível — o sintoma aparece longe da causa, semanas depois. */
export const cronRuns = pgTable('cron_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  job: text('job').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  durationMs: integer('duration_ms'),
  ok: boolean('ok').notNull().default(false),
  /** Resumo do retorno do job — mostra que rodou E o que fez. */
  resultado: jsonb('resultado'),
  erro: text('erro'),
}, (t) => [
  index('cron_runs_job_started_idx').on(t.job, t.startedAt.desc()),
  index('cron_runs_started_idx').on(t.startedAt),
]);

export type CronRun = typeof cronRuns.$inferSelect;
