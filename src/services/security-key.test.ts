import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { setSecurityKey, verifySecurityKey, MAX_KEY_ATTEMPTS } from '@/src/services/security-key';
import { SecurityKeyLockedError } from '@/src/lib/errors';

describe('security key', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sets and verifies a 6-digit key', async () => {
    const { user } = await createUser();
    await setSecurityKey(testDb, user.id, '246810');
    expect(await verifySecurityKey(testDb, user.id, '246810')).toBe(true);
  });

  it('rejects wrong key and counts attempts', async () => {
    const { user } = await createUser();
    await setSecurityKey(testDb, user.id, '246810');
    expect(await verifySecurityKey(testDb, user.id, '000000')).toBe(false);
  });

  it('rejects non 6-digit keys and trivial sequences on set', async () => {
    const { user } = await createUser();
    await expect(setSecurityKey(testDb, user.id, '123')).rejects.toThrow();
    await expect(setSecurityKey(testDb, user.id, '123456')).rejects.toThrow();
    await expect(setSecurityKey(testDb, user.id, '000000')).rejects.toThrow();
  });

  it('locks out after MAX attempts', async () => {
    const { user } = await createUser();
    await setSecurityKey(testDb, user.id, '246810');
    for (let i = 0; i < MAX_KEY_ATTEMPTS; i++) await verifySecurityKey(testDb, user.id, '999999');
    await expect(verifySecurityKey(testDb, user.id, '246810')).rejects.toBeInstanceOf(SecurityKeyLockedError);
  });

  it('resets attempts after a successful verify', async () => {
    const { user } = await createUser();
    await setSecurityKey(testDb, user.id, '246810');
    await verifySecurityKey(testDb, user.id, '999999');
    expect(await verifySecurityKey(testDb, user.id, '246810')).toBe(true);
    // após sucesso, contador zera: erro seguinte não está bloqueado
    expect(await verifySecurityKey(testDb, user.id, '999999')).toBe(false);
  });
});
