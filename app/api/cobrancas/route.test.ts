import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';

vi.mock('@/src/lib/bspay/instance', () => ({
  bspay: {
    async createQrCode(input: { amountCents: number; externalId: string }) {
      return { bspayRef: `mock-qr-${input.externalId}`, qrCode: `QR(${input.amountCents})`, copyPaste: `000201...${input.externalId}` };
    },
    async makePayment() {
      throw new Error('not used in this test');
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

import { ensureMigrated, truncateAll } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { POST } from './route';

describe('POST /api/cobrancas', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  it('returns 401 when not authenticated', async () => {
    const req = new Request('http://localhost/api/cobrancas', { method: 'POST', body: JSON.stringify({ valorCents: 1000 }) });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('creates a cobrança and returns the qr code', async () => {
    const { user } = await createUser({ saldo: 0 });
    sessionStore.userId = user.id;

    const req = new Request('http://localhost/api/cobrancas', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ valorCents: 10000, descricao: 'Pedido #1' }),
    });
    const res = await POST(req);
    expect(res.status).toBe(201);

    const body = await res.json();
    expect(body.valorBaseCents).toBe(10000);
    expect(body.taxaCents).toBe(250);
    expect(body.liquidoCents).toBe(9750);
    expect(body.status).toBe('pending');
    expect(body.qrCode).toBe('000201...' + body.id);
  });

  it('returns 400 for invalid valorCents', async () => {
    const { user } = await createUser({ saldo: 0 });
    sessionStore.userId = user.id;

    const req = new Request('http://localhost/api/cobrancas', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ valorCents: 0 }),
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });
});
