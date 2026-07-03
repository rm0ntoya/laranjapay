import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { securityKeys } from '@/db/schema';
import { setSecurityKey, verifySecurityKey } from '@/services/security-key';
import { assertKycApproved } from '@/services/gating';
import { setKycEnabled } from '@/services/platform-settings';

describe('seguranca.functions (service-level behavior backing statusSegurancaFn / definirPinFn)', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  describe('pinOk (security key existence)', () => {
    it('reports no security key before one is set', async () => {
      const { user } = await createUser();

      const [row] = await testDb.select().from(securityKeys).where(eq(securityKeys.userId, user.id));
      expect(row).toBeUndefined();
    });

    it('verifies correct and incorrect PIN after setting it, and never stores the plaintext PIN', async () => {
      const { user } = await createUser();
      const pin = '246810';

      await setSecurityKey(testDb, user.id, pin);

      expect(await verifySecurityKey(testDb, user.id, pin)).toBe(true);
      expect(await verifySecurityKey(testDb, user.id, '135790')).toBe(false);

      const [row] = await testDb.select().from(securityKeys).where(eq(securityKeys.userId, user.id));
      expect(row).toBeDefined();
      expect(row!.keyHash).not.toBe(pin);
      expect(row!.keyHash).not.toBe('123456');
    });
  });

  describe('docOk (KYC status)', () => {
    it('is false (assertKycApproved throws) for a pending user', async () => {
      await setKycEnabled(testDb, true);
      const { user } = await createUser({ kycStatus: 'pending' });

      await expect(assertKycApproved(testDb, user.id)).rejects.toThrow();
    });

    it('is true (assertKycApproved resolves) for an approved user', async () => {
      const { user } = await createUser({ kycStatus: 'approved' });

      await expect(assertKycApproved(testDb, user.id)).resolves.toBeUndefined();
    });
  });
});
