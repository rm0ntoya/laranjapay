import { u as users } from "./api-request-logs-D-xNcQIL.mjs";
import { p as pgTable, t as timestamp, o as bigint, u as uuid, q as check, s as sql } from "../_libs/drizzle-orm.mjs";
const contas = pgTable("contas", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id).unique(),
  // saldo em centavos. bigint em modo number (valores cabem em MAX_SAFE_INTEGER).
  saldoDisponivelCents: bigint("saldo_disponivel_cents", { mode: "number" }).notNull().default(0),
  saldoALiberarCents: bigint("saldo_a_liberar_cents", { mode: "number" }).notNull().default(0),
  dailyLimitCents: bigint("daily_limit_cents", { mode: "number" }).notNull().default(5e5),
  // R$5000 default
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
}, (t) => ({
  saldoNonNegative: check("saldo_disponivel_non_negative", sql`${t.saldoDisponivelCents} >= 0`),
  aLiberarNonNegative: check("saldo_a_liberar_non_negative", sql`${t.saldoALiberarCents} >= 0`)
}));
export {
  contas as c
};
