import { testDb } from './db';
import { users, contas, cryptoWallets } from '@/db/schema';

let n = 0;
export async function createUser(overrides: Partial<{
  kycStatus: typeof users.$inferInsert['kycStatus'];
  status: 'active' | 'suspended';
  role: 'user' | 'admin';
  saldo: number;
  dailyLimit: number;
}> = {}) {
  n += 1;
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
    saldoDisponivelCents: overrides.saldo ?? 0,
    dailyLimitCents: overrides.dailyLimit ?? 500000,
  }).returning();
  return { user: u, conta: c };
}

export async function createCryptoWallet(userId: string, overrides: Partial<{
  asset: string; network: string; saldo: bigint; pending: bigint; depositAddress: string;
}> = {}) {
  const [w] = await testDb.insert(cryptoWallets).values({
    userId,
    asset: overrides.asset ?? 'USDT',
    network: overrides.network ?? 'tron',
    saldoBaseUnits: overrides.saldo ?? 0n,
    saldoPendingBaseUnits: overrides.pending ?? 0n,
    depositAddress: overrides.depositAddress ?? null,
  }).returning();
  return w;
}
