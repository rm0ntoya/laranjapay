import { config } from 'dotenv';
import { describe, it, expect, beforeAll } from 'vitest';

config({ path: '.env.test' });

describe('db.server', () => {
  beforeAll(() => {
    process.env.DATABASE_URL ??= process.env.DATABASE_URL_TEST;
  });

  it('retorna um cliente drizzle conectável', async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const db = getDb();
    const r = await db.execute('select 1 as ok' as any);
    expect(r).toBeDefined();
  });
});
