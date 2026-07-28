import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { sql } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { lovableAccounts, platformSettings, linkPlans } from '@/db/schema';

describe('schema lovable', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lovable_accounts existe e aceita insert mínimo', async () => {
    const [u] = await testDb.execute(sql`
      INSERT INTO users (email, password_hash, full_name, cpf)
      VALUES ('dono@x.com', 'x', 'Dono', '00000000001') RETURNING id
    `).then((r) => r as unknown as { id: string }[]);

    const [row] = await testDb.insert(lovableAccounts).values({
      userId: u.id, email: 'conta@lovable.com', accessDays: 30,
    }).returning();

    expect(row.source).toBe('manual');
    expect(row.status).toBe('active');
    expect(row.lovableUserId).toBeNull();
    expect(row.accessExpiresAt).toBeNull();
  });

  it('platform_settings tem os defaults de Lovable', async () => {
    const [row] = await testDb.insert(platformSettings).values({ id: 'global' }).returning();
    expect(row.lovableFeeBps).toBe(2000);
    expect(row.lovableExtensionUrl).toBe('');
  });

  it('link_plans aceita delivery_type lovable_account com dias de acesso', async () => {
    // o enum precisa aceitar o valor novo; a coluna precisa existir
    const cols = await testDb.execute(sql`
      SELECT column_name FROM information_schema.columns
       WHERE table_name = 'link_plans' AND column_name = 'lovable_access_days'
    `);
    expect((cols as unknown as unknown[]).length).toBe(1);
    expect(linkPlans.lovableAccessDays).toBeDefined();
  });
});
