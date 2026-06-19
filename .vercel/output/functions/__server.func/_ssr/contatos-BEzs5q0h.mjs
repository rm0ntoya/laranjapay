import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { p as pgTable, t as timestamp, h as text, u as uuid, w as unique } from "../_libs/drizzle-orm.mjs";
const contatos = pgTable("contatos", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id),
  nome: text("nome").notNull(),
  pixKey: text("pix_key").notNull(),
  pixKeyType: text("pix_key_type").notNull(),
  // 'cpf' | 'cnpj' | 'email' | 'phone' | 'random'
  banco: text("banco"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  userPixKeyUnique: unique("contatos_user_pix_key_unique").on(t.userId, t.pixKey)
}));
export {
  contatos as c
};
