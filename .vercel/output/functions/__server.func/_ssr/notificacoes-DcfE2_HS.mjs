import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { p as pgTable, t as timestamp, j as boolean, h as text, u as uuid, n as index } from "../_libs/drizzle-orm.mjs";
const notificacoes = pgTable("notificacoes", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  tipo: text("tipo").notNull(),
  titulo: text("titulo").notNull(),
  mensagem: text("mensagem").notNull(),
  lida: boolean("lida").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  byUser: index("notificacoes_user_idx").on(t.userId, t.createdAt)
}));
export {
  notificacoes as n
};
