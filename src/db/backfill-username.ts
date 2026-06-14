import { isNull, eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { users } from '@/src/db/schema';

function baseFromEmail(email: string): string {
  let base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  if (base.length < 3) base = (base + 'user').slice(0, 20);
  return base.slice(0, 20);
}

/** Atribui username a todos os usuários que ainda não têm. Idempotente. */
export async function backfillUsernames(db: DB): Promise<{ updated: number }> {
  const semUsername = await db.select({ id: users.id, email: users.email }).from(users).where(isNull(users.username));
  const taken = new Set(
    (await db.select({ u: users.username }).from(users)).map((r) => r.u).filter((u): u is string => !!u),
  );
  let updated = 0;
  for (const row of semUsername) {
    const base = baseFromEmail(row.email);
    let candidate = base;
    let n = 2;
    while (taken.has(candidate)) { candidate = `${base.slice(0, 18)}_${n}`; n += 1; }
    taken.add(candidate);
    await db.update(users).set({ username: candidate }).where(eq(users.id, row.id));
    updated += 1;
  }
  return { updated };
}
