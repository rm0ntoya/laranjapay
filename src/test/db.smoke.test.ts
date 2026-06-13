import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll } from './db';
import { createUser } from './factories';

describe('db harness', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });
  it('creates a user and conta', async () => {
    const { user, conta } = await createUser({ saldo: 1000 });
    expect(user.id).toBeTruthy();
    expect(conta.saldoDisponivelCents).toBe(1000);
  });
});
