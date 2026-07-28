import { pgTable, uuid, text, integer, timestamp, pgEnum, index, unique } from 'drizzle-orm/pg-core';
import { users } from './users';
import { linkPayments } from './payment-links';

/** manual = criada pelo dono no painel; sale = provisionada por um pagamento de link. */
export const lovableAccountSource = pgEnum('lovable_account_source', ['manual', 'sale']);

/** failed = o pagamento entrou mas a Lambda não respondeu; a linha fica no painel
 *  com botão de reenviar. deleted = apagada na Lambda, mantida aqui como histórico
 *  da venda (o extrato financeiro referencia o pagamento). */
export const lovableAccountStatus = pgEnum('lovable_account_status', ['active', 'failed', 'deleted']);

/** Posse das contas do lovable-auth. A Lambda não sabe quem é dono de quê: esta
 *  tabela é a ÚNICA fonte de autorização. Toda operação filtra por user_id antes
 *  de chamar a API admin. */
export const lovableAccounts = pgTable('lovable_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  /** id do usuário no banco do lovable-auth. Null enquanto status='failed'. */
  lovableUserId: uuid('lovable_user_id'),
  email: text('email').notNull(),
  name: text('name'),
  /** espelho do access_expires_at remoto, atualizado a cada listagem. Null = vitalício. */
  accessExpiresAt: timestamp('access_expires_at', { withTimezone: true }),
  /** dias contratados/vendidos. Null = vitalício. */
  accessDays: integer('access_days'),
  source: lovableAccountSource('source').notNull().default('manual'),
  status: lovableAccountStatus('status').notNull().default('active'),
  failureReason: text('failure_reason'),
  linkPaymentId: uuid('link_payment_id').references(() => linkPayments.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('lovable_accounts_user_idx').on(t.userId, t.createdAt),
  /** Idempotência do provisionamento: webhook reentregue não cria segunda conta. */
  uniqPayment: unique('lovable_accounts_link_payment_unique').on(t.linkPaymentId),
}));

export type LovableAccount = typeof lovableAccounts.$inferSelect;
