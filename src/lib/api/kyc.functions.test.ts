import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { kycSessions, users } from '@/db/schema';
import { startKyc } from '@/services/kyc';
import { assertKycApproved } from '@/services/gating';
import { setKycEnabled } from '@/services/platform-settings';
import type { DiditClient } from '@/lib/didit/client';

const fakeDidit: DiditClient = {
  async createSession() {
    return { sessionId: 'sess-xyz', url: 'https://verify.didit.me/abc', status: 'Not Started' };
  },
};

describe('kyc.functions (service-level behavior backing startKycFn / kycStatusFn)', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    // Todos os testes deste arquivo assumem o comportamento "KYC exigido" —
    // ver src/services/gating.test.ts e kyc.test.ts pro caso de KYC desativado.
    await setKycEnabled(testDb, true);
  });

  describe('startKycFn behavior', () => {
    it('returns a verification url and persists a kyc session for a pending user', async () => {
      const { user } = await createUser({ kycStatus: 'pending' });

      const result = await startKyc(testDb, fakeDidit, {
        userId: user.id,
        email: 'user@example.com',
        appUrl: 'https://app.example',
      });

      expect(result.url).toBe('https://verify.didit.me/abc');
      expect(result.alreadyApproved).toBeUndefined();

      const [row] = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
      expect(row.diditSessionId).toBe('sess-xyz');
      expect(row.url).toBe('https://verify.didit.me/abc');
    });

    it('is a no-op (returns alreadyApproved) for an already-approved user', async () => {
      const { user } = await createUser({ kycStatus: 'approved' });

      const result = await startKyc(testDb, fakeDidit, {
        userId: user.id,
        email: 'user@example.com',
        appUrl: 'https://app.example',
      });

      expect(result.alreadyApproved).toBe(true);
      expect(result.url).toBeNull();
    });
  });

  describe('kycStatusFn behavior', () => {
    it('reports pending (assertKycApproved throws) for a user without approved KYC', async () => {
      const { user } = await createUser({ kycStatus: 'pending' });

      await expect(assertKycApproved(testDb, user.id)).rejects.toThrow();
    });

    it('reports approved (assertKycApproved resolves) for a user with approved KYC', async () => {
      const { user } = await createUser({ kycStatus: 'approved' });

      await expect(assertKycApproved(testDb, user.id)).resolves.toBeUndefined();
    });

    it('reports pending for a rejected user', async () => {
      const { user } = await createUser({ kycStatus: 'rejected' });

      await expect(assertKycApproved(testDb, user.id)).rejects.toThrow();
    });
  });

  describe('users table query used by startKycFn for email lookup', () => {
    it('finds the user email by id', async () => {
      const { user } = await createUser({ kycStatus: 'pending' });

      const [row] = await testDb.select({ email: users.email }).from(users).where(eq(users.id, user.id));
      expect(row?.email).toBe(user.email);
    });
  });
});
