import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { users } from '@/src/db/schema';
import { backfillUsernames } from './backfill-username';

describe('backfillUsernames', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('gera username a partir do email e resolve colisão', async () => {
    const { user: a } = await createUser();
    const { user: b } = await createUser();
    await testDb.update(users).set({ email: 'joao.silva@x.com', username: null }).where(eq(users.id, a.id));
    await testDb.update(users).set({ email: 'joao.silva@y.com', username: null }).where(eq(users.id, b.id));

    await backfillUsernames(testDb);

    const [ra] = await testDb.select().from(users).where(eq(users.id, a.id));
    const [rb] = await testDb.select().from(users).where(eq(users.id, b.id));
    expect(ra.username).toBe('joao_silva');
    expect(rb.username).toBe('joao_silva_2');
  });

  it('é idempotente: não mexe em quem já tem username', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ username: 'fixo' }).where(eq(users.id, user.id));
    await backfillUsernames(testDb);
    const [r] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(r.username).toBe('fixo');
  });
});
