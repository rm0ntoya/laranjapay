// src/db/schema/flow-executions.ts
import { pgTable, uuid, text, jsonb, timestamp, index, pgEnum } from 'drizzle-orm/pg-core';
import { users } from './users';
import { telegramBots } from './telegram-bots';
import { flows } from './flows';
import { flowVersions } from './flow-versions';
import { telegramContacts } from './telegram-contacts';

export const executionStatus = pgEnum('flow_execution_status', ['running', 'waiting', 'completed', 'failed']);
export const waitingFor = pgEnum('flow_waiting_for', ['message', 'button', 'payment', 'timeout']);

export const flowExecutions = pgTable('flow_executions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  botId: uuid('bot_id').notNull().references(() => telegramBots.id),
  flowId: uuid('flow_id').notNull().references(() => flows.id),
  flowVersionId: uuid('flow_version_id').notNull().references(() => flowVersions.id),
  contactId: uuid('contact_id').notNull().references(() => telegramContacts.id),
  status: executionStatus('status').notNull().default('running'),
  currentNodeId: text('current_node_id'),
  variablesJson: jsonb('variables_json').$type<Record<string, unknown>>().notNull().default({}),
  waitingFor: waitingFor('waiting_for'),
  waitingUntil: timestamp('waiting_until', { withTimezone: true }),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  // 1 execução viva por contato (parcial via app: filtra status no serviço)
  byContact: index('flow_executions_contact_idx').on(t.contactId, t.status),
  byWaiting: index('flow_executions_waiting_idx').on(t.status, t.waitingUntil),
}));

export type FlowExecution = typeof flowExecutions.$inferSelect;
