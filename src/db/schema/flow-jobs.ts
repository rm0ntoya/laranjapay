// src/db/schema/flow-jobs.ts
import { pgTable, uuid, text, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { flowExecutions } from './flow-executions';

export const jobStatus = pgEnum('flow_job_status', ['pending', 'done', 'cancelled']);

export const flowJobs = pgTable('flow_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  executionId: uuid('execution_id').notNull().references(() => flowExecutions.id),
  kind: text('kind').notNull(),              // 'timeout' (MVP1: timeout de wait_payment)
  runAt: timestamp('run_at', { withTimezone: true }).notNull(),
  status: jobStatus('status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  due: index('flow_jobs_due_idx').on(t.status, t.runAt),
}));

export type FlowJob = typeof flowJobs.$inferSelect;
