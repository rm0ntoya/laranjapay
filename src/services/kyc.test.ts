import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { kycSessions, users } from '@/db/schema';
import { startKyc, processKycWebhook } from './kyc';
import { listarNotificacoes } from '@/services/notificacoes';
import { setKycEnabled } from '@/services/platform-settings';
import type { DiditClient } from '@/lib/didit/client';

const fakeDidit: DiditClient = {
  async createSession() {
    return { sessionId: 'sess-xyz', url: 'https://verify.didit.me/abc', status: 'Not Started' };
  },
};

describe('startKyc', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('creates a Didit session and persists a kyc_session, returning the url (KYC ativado)', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ kycStatus: 'pending' });
    const result = await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });
    expect(result.url).toBe('https://verify.didit.me/abc');
    const [row] = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(row.diditSessionId).toBe('sess-xyz');
    expect(row.url).toBe('https://verify.didit.me/abc');
  });

  it('upserts on retry, keeping a single row (KYC ativado)', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });
    await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });
    const rows = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(rows).toHaveLength(1);
  });

  it('is a no-op for an already-approved user', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ kycStatus: 'approved' });
    const result = await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });
    expect(result.alreadyApproved).toBe(true);
    expect(result.url).toBeNull();
    const rows = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(rows).toHaveLength(0);
  });

  it('é no-op e NÃO chama o Didit quando KYC está desativado globalmente — bug real corrigido: cadastro pedia docs mesmo com o toggle desligado', async () => {
    await setKycEnabled(testDb, false);
    let diditCalled = false;
    const trackedDidit: DiditClient = {
      async createSession() {
        diditCalled = true;
        return { sessionId: 'sess-xyz', url: 'https://verify.didit.me/abc', status: 'Not Started' };
      },
    };
    const { user } = await createUser({ kycStatus: 'pending' });
    const result = await startKyc(testDb, trackedDidit, { userId: user.id, appUrl: 'https://app.example' });
    expect(diditCalled).toBe(false);
    expect(result.alreadyApproved).toBe(true);
    expect(result.url).toBeNull();
    const rows = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(rows).toHaveLength(0);
  });
});

describe('processKycWebhook', () => {
  beforeEach(async () => {
    await truncateAll();
    // Estes testes usam startKyc() só pra criar a kyc_session de setup —
    // precisa do toggle ligado, senão startKyc vira no-op (ver describe acima).
    await setKycEnabled(testDb, true);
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

  it('creates a "kyc_aprovado" notification when KYC is approved', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });

    await processKycWebhook(testDb, {
      eventId: 'evt-notif-1',
      vendorData: user.id,
      status: 'Approved',
      sessionId: 'sess-xyz',
      decision: { ok: true },
    });

    const notifs = await listarNotificacoes(testDb, user.id);
    expect(notifs.some((n) => n.tipo === 'kyc_aprovado')).toBe(true);
  });

  it('creates a "kyc_rejeitado" notification when KYC is rejected', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });

    await processKycWebhook(testDb, {
      eventId: 'evt-notif-2',
      vendorData: user.id,
      status: 'Declined',
      sessionId: 'sess-xyz',
    });

    const notifs = await listarNotificacoes(testDb, user.id);
    expect(notifs.some((n) => n.tipo === 'kyc_rejeitado')).toBe(true);
  });

  it('does not create a notification for intermediate KYC statuses', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await startKyc(testDb, fakeDidit, { userId: user.id, appUrl: 'https://app.example' });

    await processKycWebhook(testDb, {
      eventId: 'evt-notif-3',
      vendorData: user.id,
      status: 'In Review',
      sessionId: 'sess-xyz',
    });

    const notifs = await listarNotificacoes(testDb, user.id);
    expect(notifs).toHaveLength(0);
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
