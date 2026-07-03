import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users } from '@/db/schema';
import { NotVerifiedError } from '@/lib/errors';
import { isKycEnabled } from '@/services/platform-settings';

export async function assertKycApproved(db: DB, userId: string): Promise<void> {
  // KYC desativado globalmente (admin.configuracoes) libera qualquer usuário,
  // independente do status individual — mesma regra de getVerificationStatusFn.
  if (!(await isKycEnabled(db))) return;
  const [u] = await db.select({ k: users.kycStatus }).from(users).where(eq(users.id, userId));
  if (!u || u.k !== 'approved') throw new NotVerifiedError();
}
