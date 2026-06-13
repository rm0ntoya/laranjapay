import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

vi.mock('@/src/lib/bspay/instance', () => ({
  bspay: {
    async createQrCode(input: { amountCents: number; externalId: string }) {
      return { bspayRef: `mock-qr-${input.externalId}`, qrCode: `QR(${input.amountCents})`, copyPaste: `000201...${input.externalId}` };
    },
    async makePayment() { throw new Error('not used'); },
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
import { criarCobranca } from '@/src/services/cobranca';
import { bspay } from '@/src/lib/bspay/instance';
import { GET } from './route';
import { POST as retry } from './retry/route';

describe('GET /api/cobrancas/[id]', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const res = await GET(new Request('http://localhost/api/cobrancas/x'), { params: Promise.resolve({ id: 'x' }) });
    expect(res.status).toBe(401);
  });

  it('returns 404 for a cobrança belonging to another user', async () => {
    const { user: owner } = await createUser({ saldo: 0 });
    const { user: other } = await createUser({ saldo: 0 });
    const cob = await criarCobranca(testDb, bspay, { userId: owner.id, valorCents: 5000, postbackUrl: 'http://x/webhook' });

    sessionStore.userId = other.id;
    const res = await GET(new Request('http://localhost/api/cobrancas/' + cob.id), { params: Promise.resolve({ id: cob.id }) });
    expect(res.status).toBe(404);
  });

  it('returns the cobrança status for its owner', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 5000, postbackUrl: 'http://x/webhook' });

    sessionStore.userId = user.id;
    const res = await GET(new Request('http://localhost/api/cobrancas/' + cob.id), { params: Promise.resolve({ id: cob.id }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(cob.id);
    expect(body.status).toBe('pending');
    expect(body.qrCode).toBe(cob.qrCode);
  });
});

describe('POST /api/cobrancas/[id]/retry', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('regenerates the qr code for a pending cobrança', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 5000, postbackUrl: 'http://x/webhook' });

    sessionStore.userId = user.id;
    const res = await retry(new Request('http://localhost/api/cobrancas/' + cob.id + '/retry', { method: 'POST' }), { params: Promise.resolve({ id: cob.id }) });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.qrCode).toBe(cob.qrCode); // mock é determinístico para o mesmo externalId
  });

  it('returns 404 for a non-existent cobrança', async () => {
    const { user } = await createUser({ saldo: 0 });
    sessionStore.userId = user.id;
    const res = await retry(new Request('http://localhost/api/cobrancas/does-not-exist/retry', { method: 'POST' }), { params: Promise.resolve({ id: '00000000-0000-0000-0000-000000000000' }) });
    expect(res.status).toBe(404);
  });
});
