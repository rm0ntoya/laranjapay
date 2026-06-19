import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { p as pgTable, t as timestamp, j as boolean, h as text, u as uuid, n as index } from "../_libs/drizzle-orm.mjs";
const loginEvents = pgTable("login_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id),
  identifier: text("identifier"),
  ip: text("ip"),
  userAgent: text("user_agent"),
  success: boolean("success").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byUser: index("login_events_user_idx").on(t.userId, t.createdAt),
  byCreated: index("login_events_created_idx").on(t.createdAt)
}));
export {
  loginEvents as l
};
