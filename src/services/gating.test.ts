import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { assertKycApproved } from './gating';
import { NotVerifiedError } from '@/src/lib/errors';

describe('assertKycApproved', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
  });

  it('resolves for an approved user', async () => {
    const { user } = await createUser({ kycStatus: 'approved' });
    await expect(assertKycApproved(testDb, user.id)).resolves.toBeUndefined();
  });

  it('throws NotVerifiedError for pending', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await expect(assertKycApproved(testDb, user.id)).rejects.toBeInstanceOf(NotVerifiedError);
  });

  it('throws NotVerifiedError for in_review', async () => {
    const { user } = await createUser({ kycStatus: 'in_review' });
    await expect(assertKycApproved(testDb, user.id)).rejects.toBeInstanceOf(NotVerifiedError);
  });

  it('throws NotVerifiedError for rejected', async () => {
    const { user } = await createUser({ kycStatus: 'rejected' });
    await expect(assertKycApproved(testDb, user.id)).rejects.toBeInstanceOf(NotVerifiedError);
  });
});
