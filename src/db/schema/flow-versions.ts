import { pgTable, uuid, integer, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { flows } from './flows';
import type { FlowNode, FlowEdge } from '@/domain/flow/node-schema';

export const flowVersions = pgTable('flow_versions', {
  id: uuid('id').defaultRandom().primaryKey(),
  flowId: uuid('flow_id').notNull().references(() => flows.id),
  versionNumber: integer('version_number').notNull(),
  status: text('status').notNull().default('draft'),   // draft | published
  nodesJson: jsonb('nodes_json').$type<FlowNode[]>().notNull().default([]),
  edgesJson: jsonb('edges_json').$type<FlowEdge[]>().notNull().default([]),
  createdBy: uuid('created_by'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byFlow: index('flow_versions_flow_idx').on(t.flowId, t.versionNumber),
}));

export type FlowVersion = typeof flowVersions.$inferSelect;
