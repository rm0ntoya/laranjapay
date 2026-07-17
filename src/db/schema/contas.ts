import { pgTable, uuid, bigint, timestamp, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const contas = pgTable('contas', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id).unique(),
  // saldo em centavos. bigint em modo number (valores cabem em MAX_SAFE_INTEGER).
  // saldoDisponivelCents = TOTAL (sempre = saldoOnlyupCents + saldoGgpixCents). Mantido pra
  // não quebrar leitores existentes (dashboard, admin, PDF, API v2). Fonte da verdade real
  // pra saque é o saldo POR CARTEIRA — cada wallet só pode sacar o que ela mesma recebeu.
  saldoDisponivelCents: bigint('saldo_disponivel_cents', { mode: 'number' }).notNull().default(0),
  saldoOnlyupCents: bigint('saldo_onlyup_cents', { mode: 'number' }).notNull().default(0),
  saldoGgpixCents: bigint('saldo_ggpix_cents', { mode: 'number' }).notNull().default(0),
  saldoAsaasCents: bigint('saldo_asaas_cents', { mode: 'number' }).notNull().default(0),
  saldoEfiCents: bigint('saldo_efi_cents', { mode: 'number' }).notNull().default(0),
  saldoALiberarCents: bigint('saldo_a_liberar_cents', { mode: 'number' }).notNull().default(0),
  dailyLimitCents: bigint('daily_limit_cents', { mode: 'number' }).notNull().default(500000), // R$5000 default
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  // saldo_disponivel e saldo_asaas PODEM ficar negativos (migration 0074): chargeback de
  // cartão é dívida do vendedor e debita mesmo pós-saque. Overdraft de saque continua
  // bloqueado no UPDATE condicional de debitCashOut (ledger.ts).
  saldoOnlyupNonNegative: check('saldo_onlyup_non_negative', sql`${t.saldoOnlyupCents} >= 0`),
  saldoGgpixNonNegative: check('saldo_ggpix_non_negative', sql`${t.saldoGgpixCents} >= 0`),
  // saldo_efi (Efí, chave Pix temporária) segue o mesmo invariante non-negative das demais.
  saldoEfiNonNegative: check('saldo_efi_non_negative', sql`${t.saldoEfiCents} >= 0`),
  saldoSumMatchesTotal: check('saldo_wallets_sum_total', sql`${t.saldoOnlyupCents} + ${t.saldoGgpixCents} + ${t.saldoAsaasCents} + ${t.saldoEfiCents} = ${t.saldoDisponivelCents}`),
  aLiberarNonNegative: check('saldo_a_liberar_non_negative', sql`${t.saldoALiberarCents} >= 0`),
}));

export type Conta = typeof contas.$inferSelect;
