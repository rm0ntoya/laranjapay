import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { platformSettings } from '@/db/schema';

/** Sem linha 'global' ainda = comportamento padrão (KYC desligado). */
export async function isKycEnabled(db: DB): Promise<boolean> {
  const [r] = await db.select({ kycEnabled: platformSettings.kycEnabled }).from(platformSettings).where(eq(platformSettings.id, 'global'));
  return r?.kycEnabled ?? false;
}

export async function setKycEnabled(db: DB, enabled: boolean): Promise<void> {
  const values = { id: 'global' as const, kycEnabled: enabled, updatedAt: new Date() };
  await db.insert(platformSettings).values(values).onConflictDoUpdate({ target: platformSettings.id, set: values });
}
