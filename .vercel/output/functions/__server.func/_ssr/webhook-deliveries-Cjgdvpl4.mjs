import { a as apiApps } from "./api-request-logs-D-xNcQIL.mjs";
import { p as pgTable, t as timestamp, h as text, k as integer, r as jsonb, u as uuid, n as index } from "../_libs/drizzle-orm.mjs";
const webhookDeliveries = pgTable("webhook_deliveries", {
  id: uuid("id").defaultRandom().primaryKey(),
  appId: uuid("app_id").notNull().references(() => apiApps.id),
  event: text("event").notNull(),
  payload: jsonb("payload").notNull(),
  targetUrl: text("target_url").notNull(),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }),
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byNext: index("webhook_deliveries_next_idx").on(t.nextAttemptAt),
  byApp: index("webhook_deliveries_app_idx").on(t.appId)
}));
export {
  webhookDeliveries as w
};
