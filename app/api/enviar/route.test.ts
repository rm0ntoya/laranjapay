import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

vi.mock('@/src/lib/bspay/instance', () => ({
  bspay: {
    async createQrCode() { throw new Error('not used in this test'); },
    async makePayment(input: { amountCents: number; externalId: string }) {
      return { bspayRef: `mock-pay-${input.externalId}`, status: 'accepted' as const };
    },
  },
}));

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { setSecurityKey } from '@/src/services/security-key';
import { POST } from './route';

const BODY = { pixKey: 'maria@example.com', pixKeyType: 'email', recipientName: 'Maria Teste' };

function req(body: unknown) {
  return new Request('http://localhost/api/enviar', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
}

describe('POST /api/enviar', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await POST(req({ amountCents: 1000, securityKey: '246810', idempotencyKey: 'a', ...BODY }));
    expect(res.status).toBe(401);
  });

  it('completes a transfer and returns 201', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    sessionStore.userId = user.id;

    const res = await POST(req({ amountCents: 50000, securityKey: '246810', idempotencyKey: 'tx-1', ...BODY }));
    expect(res.status).toBe(201);
    const j = await res.json();
    expect(j.status).toBe('completed');
    expect(j.feeCents).toBe(1050);
    expect(j.totalDebitCents).toBe(51050);
    expect(j.bspayRef).toMatch(/^mock-pay-/);
  });

  it('returns 422 for insufficient funds', async () => {
    const { user } = await createUser({ saldo: 1000 });
    await setSecurityKey(testDb, user.id, '246810');
    sessionStore.userId = user.id;

    const res = await POST(req({ amountCents: 50000, securityKey: '246810', idempotencyKey: 'tx-2', ...BODY }));
    expect(res.status).toBe(422);
  });

  it('returns 401 for wrong security key', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    sessionStore.userId = user.id;

    const res = await POST(req({ amountCents: 50000, securityKey: '000001', idempotencyKey: 'tx-3', ...BODY }));
    expect(res.status).toBe(401);
  });

  it('returns 400 for a malformed payload', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await setSecurityKey(testDb, user.id, '246810');
    sessionStore.userId = user.id;

    const res = await POST(req({ amountCents: 'not-a-number', securityKey: '246810', idempotencyKey: 'tx-4', ...BODY }));
    expect(res.status).toBe(400);
  });

  it('returns 422 when the security key is not yet configured', async () => {
    const { user } = await createUser({ saldo: 100000 });
    sessionStore.userId = user.id;

    const res = await POST(req({ amountCents: 50000, securityKey: '246810', idempotencyKey: 'tx-5', ...BODY }));
    expect(res.status).toBe(422);
  });
});
