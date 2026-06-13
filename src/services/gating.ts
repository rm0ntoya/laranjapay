import { eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { users } from '@/src/db/schema';
import { NotVerifiedError } from '@/src/lib/errors';

export async function assertKycApproved(db: DB, userId: string): Promise<void> {
  const [u] = await db.select({ k: users.kycStatus }).from(users).where(eq(users.id, userId));
  if (!u || u.k !== 'approved') throw new NotVerifiedError();
}
