import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { p as pgTable, t as timestamp, h as text, r as jsonb, u as uuid } from "../_libs/drizzle-orm.mjs";
const kycSessions = pgTable("kyc_sessions", {
  userId: uuid("user_id").notNull().references(() => users.id).primaryKey(),
  diditSessionId: text("didit_session_id").notNull(),
  diditStatus: text("didit_status").notNull(),
  decisionSummary: jsonb("decision_summary"),
  url: text("url"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});
export {
  kycSessions as k
};
