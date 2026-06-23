// src/db/schema/flow-events.ts
import { pgTable, uuid, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { flowExecutions } from './flow-executions';

export const flowEvents = pgTable('flow_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  executionId: uuid('execution_id').notNull().references(() => flowExecutions.id),
  nodeId: text('node_id'),
  type: text('type').notNull(),        // flow.started | flow.node.entered | flow.waiting.started | flow.completed ...
  payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byExec: index('flow_events_exec_idx').on(t.executionId, t.createdAt),
}));

export type FlowEvent = typeof flowEvents.$inferSelect;
