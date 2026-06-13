import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { kycSessions, users } from '@/src/db/schema';
import { startKyc, processKycWebhook } from './kyc';
import type { DiditClient } from '@/src/lib/didit/client';

const fakeDidit: DiditClient = {
  async createSession() {
    return { sessionId: 'sess-xyz', url: 'https://verify.didit.me/abc', status: 'Not Started' };
  },
};

describe('startKyc', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('creates a Didit session and persists a kyc_session, returning the url', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    const result = await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });
    expect(result.url).toBe('https://verify.didit.me/abc');
    const [row] = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(row.diditSessionId).toBe('sess-xyz');
    expect(row.url).toBe('https://verify.didit.me/abc');
  });

  it('upserts on retry, keeping a single row', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });
    await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });
    const rows = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(rows).toHaveLength(1);
  });

  it('is a no-op for an already-approved user', async () => {
    const { user } = await createUser({ kycStatus: 'approved' });
    const result = await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });
    expect(result.alreadyApproved).toBe(true);
    expect(result.url).toBeNull();
    const rows = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(rows).toHaveLength(0);
  });
});

describe('processKycWebhook', () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it('approves the user and updates kyc_session decision summary', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });

    const result = await processKycWebhook(testDb, {
      eventId: 'evt-1',
      vendorData: user.id,
      status: 'Approved',
      sessionId: 'sess-xyz',
      decision: { ok: true },
    });
    expect(result.processed).toBe(true);

    const [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.kycStatus).toBe('approved');

    const [session] = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(session.decisionSummary).toEqual({ ok: true });
    expect(session.diditStatus).toBe('Approved');
  });

  it('maps Declined to rejected', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });

    await processKycWebhook(testDb, {
      eventId: 'evt-2',
      vendorData: user.id,
      status: 'Declined',
      sessionId: 'sess-xyz',
    });

    const [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.kycStatus).toBe('rejected');
  });

  it('dedupes repeated eventId', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });

    const first = await processKycWebhook(testDb, {
      eventId: 'evt-3',
      vendorData: user.id,
      status: 'Approved',
      sessionId: 'sess-xyz',
    });
    const second = await processKycWebhook(testDb, {
      eventId: 'evt-3',
      vendorData: user.id,
      status: 'Approved',
      sessionId: 'sess-xyz',
    });
    expect(first.processed).toBe(true);
    expect(second.processed).toBe(false);
  });
});
