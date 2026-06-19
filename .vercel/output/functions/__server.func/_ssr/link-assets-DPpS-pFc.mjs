import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { p as pgTable, t as timestamp, k as integer, h as text, u as uuid, x as customType } from "../_libs/drizzle-orm.mjs";
const bytea = customType({
  dataType() {
    return "bytea";
  }
});
const linkAssets = pgTable("link_assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  mime: text("mime").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  data: bytea("data").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
export {
  linkAssets as l
};
