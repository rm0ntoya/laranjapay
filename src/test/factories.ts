import { testDb } from './db';
import { users, contas } from '@/db/schema';

let n = 0;
export async function createUser(overrides: Partial<{
  kycStatus: typeof users.$inferInsert['kycStatus'];
  status: 'active' | 'suspended';
  role: 'user' | 'admin';
  saldo: number;
  /** Saldo específico da carteira onlyup — default: todo o `saldo` (carteira padrão). */
  saldoOnlyup: number;
  /** Saldo específico da carteira ggpix — default: 0. onlyup+ggpix deve somar `saldo`. */
  saldoGgpix: number;
  dailyLimit: number;
}> = {}) {
  n += 1;
  const saldo = overrides.saldo ?? 0;
  const saldoGgpix = overrides.saldoGgpix ?? 0;
  const saldoOnlyup = overrides.saldoOnlyup ?? (saldo - saldoGgpix);
  const [u] = await testDb.insert(users).values({
    email: `user${n}@test.com`,
    cpf: String(10000000000 + n),
    passwordHash: 'x',
    kycStatus: overrides.kycStatus ?? 'approved',
    status: overrides.status ?? 'active',
    role: overrides.role ?? 'user',
  }).returning();
  const [c] = await testDb.insert(contas).values({
    userId: u.id,
    saldoDisponivelCents: saldo,
    saldoOnlyupCents: saldoOnlyup,
    saldoGgpixCents: saldoGgpix,
    dailyLimitCents: overrides.dailyLimit ?? 500000,
  }).returning();
  return { user: u, conta: c };
}
