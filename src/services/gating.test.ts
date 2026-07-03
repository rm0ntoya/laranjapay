import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { assertKycApproved } from './gating';
import { setKycEnabled } from './platform-settings';
import { NotVerifiedError } from '@/lib/errors';

describe('assertKycApproved', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
  });

  it('resolves for pending/rejected quando KYC está desativado globalmente (admin.configuracoes)', async () => {
    await setKycEnabled(testDb, false);
    const { user: pending } = await createUser({ kycStatus: 'pending' });
    const { user: rejected } = await createUser({ kycStatus: 'rejected' });
    await expect(assertKycApproved(testDb, pending.id)).resolves.toBeUndefined();
    await expect(assertKycApproved(testDb, rejected.id)).resolves.toBeUndefined();
  });

  it('ainda exige aprovação quando KYC está ativado globalmente', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ kycStatus: 'pending' });
    await expect(assertKycApproved(testDb, user.id)).rejects.toBeInstanceOf(NotVerifiedError);
  });

  it('resolves for an approved user (KYC ativado)', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ kycStatus: 'approved' });
    await expect(assertKycApproved(testDb, user.id)).resolves.toBeUndefined();
  });

  it('throws NotVerifiedError for pending (KYC ativado)', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ kycStatus: 'pending' });
    await expect(assertKycApproved(testDb, user.id)).rejects.toBeInstanceOf(NotVerifiedError);
  });

  it('throws NotVerifiedError for in_review (KYC ativado)', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ kycStatus: 'in_review' });
    await expect(assertKycApproved(testDb, user.id)).rejects.toBeInstanceOf(NotVerifiedError);
  });

  it('throws NotVerifiedError for rejected (KYC ativado)', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ kycStatus: 'rejected' });
    await expect(assertKycApproved(testDb, user.id)).rejects.toBeInstanceOf(NotVerifiedError);
  });
});
