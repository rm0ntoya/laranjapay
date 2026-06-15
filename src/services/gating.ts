import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users } from '@/db/schema';
import { NotVerifiedError } from '@/lib/errors';

export async function assertKycApproved(db: DB, userId: string): Promise<void> {
  const [u] = await db.select({ k: users.kycStatus }).from(users).where(eq(users.id, userId));
  if (!u || u.k !== 'approved') throw new NotVerifiedError();
}
