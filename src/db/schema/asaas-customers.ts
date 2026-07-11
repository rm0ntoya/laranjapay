import { boolean, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { users } from './users';

/**
 * Cache local de customers Asaas por pagador (spec §4.3). Evita recriar/duplicar
 * customer na Asaas a cada cobrança: chave (owner_user_id, cpf_cnpj, sandbox).
 * cpf_cnpj SEMPRE normalizado (só dígitos) antes de ler/gravar.
 * `sandbox` separa os ambientes: um cus_ criado no sandbox não existe em produção
 * (e vice-versa) — cache sem essa coluna envenenava cobranças após trocar o toggle.
 */
export const asaasCustomers = pgTable(
  'asaas_customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUserId: uuid('owner_user_id').notNull().references(() => users.id),
    cpfCnpj: text('cpf_cnpj').notNull(),
    asaasCustomerId: text('asaas_customer_id').notNull(),
    sandbox: boolean('sandbox').notNull().default(false),
    name: text('name').notNull(),
    email: text('email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    uniq: uniqueIndex('asaas_customers_owner_cpf_env_uq').on(t.ownerUserId, t.cpfCnpj, t.sandbox),
  }),
);

export type AsaasCustomerRow = typeof asaasCustomers.$inferSelect;
