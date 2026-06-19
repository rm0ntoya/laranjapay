import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { p as pgTable, t as timestamp, h as text, u as uuid } from "../_libs/drizzle-orm.mjs";
const tickets = pgTable("tickets", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  assunto: text("assunto").notNull(),
  descricao: text("descricao").notNull(),
  status: text("status").notNull().default("aberto"),
  // 'aberto' | 'em_andamento' | 'resolvido'
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
export {
  tickets as t
};
