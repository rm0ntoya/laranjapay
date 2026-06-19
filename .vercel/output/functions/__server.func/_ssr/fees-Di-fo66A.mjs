import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { p as pgTable, t as timestamp, k as integer, h as text, u as uuid } from "../_libs/drizzle-orm.mjs";
const feeConfig = pgTable("fee_config", {
  id: text("id").primaryKey().default("global"),
  cashInPercentBps: integer("cash_in_percent_bps").notNull(),
  cashInFixedCents: integer("cash_in_fixed_cents").notNull(),
  cashOutPercentBps: integer("cash_out_percent_bps").notNull(),
  cashOutFixedCents: integer("cash_out_fixed_cents").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});
const userFees = pgTable("user_fees", {
  userId: uuid("user_id").notNull().references(() => users.id).primaryKey(),
  cashInPercentBps: integer("cash_in_percent_bps"),
  cashInFixedCents: integer("cash_in_fixed_cents"),
  cashOutPercentBps: integer("cash_out_percent_bps"),
  cashOutFixedCents: integer("cash_out_fixed_cents"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});
export {
  feeConfig as f,
  userFees as u
};
