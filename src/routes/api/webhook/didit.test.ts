import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { createHmac, randomUUID } from 'crypto';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { kycSessions, users } from '@/db/schema';

vi.mock('@/services/provider-credentials', () => ({
  getCredential: vi.fn(),
}));

import { Route } from './didit';
import { getCredential } from '@/services/provider-credentials';

const SECRET = process.env.DIDIT_WEBHOOK_SECRET!;

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function sign(rawBody: string, timestamp: number) {
  return createHmac('sha256', SECRET).update(rawBody).digest('hex');
}

function webhookRequest(body: unknown, opts: { signature?: string | null; timestamp?: number } = {}) {
  const rawBody = JSON.stringify(body);
  const timestamp = opts.timestamp ?? Math.floor(Date.now() / 1000);
  const signature = opts.signature === undefined ? sign(rawBody, timestamp) : opts.signature;
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-timestamp': String(timestamp),
  };
  if (signature !== null) headers['x-signature'] = signature;
  return new Request('http://localhost/api/webhook/didit', { method: 'POST', headers, body: rawBody });
}

describe('POST /api/webhook/didit', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    vi.mocked(getCredential).mockResolvedValue(SECRET);
  });

  it('returns 401 for an invalid signature', async () => {
    const res = await POST({ request: webhookRequest({}, { signature: 'deadbeef' }) });
    expect(res.status).toBe(401);
  });

  it('returns 401 when no signature header is sent', async () => {
    const res = await POST({ request: webhookRequest({}, { signature: null }) });
    expect(res.status).toBe(401);
  });

  it('updates kyc status to approved on a valid Approved event', async () => {
    const { user } = await createUser({ kycStatus: 'in_review' });
    await testDb.insert(kycSessions).values({
      userId: user.id,
      diditSessionId: 'session-1',
      diditStatus: 'In Review',
      url: 'https://verify.didit.me/session-1',
    });

    const body = {
      webhook_type: 'status.updated',
      session_kind: 'individual',
      event_id: randomUUID(),
      vendor_data: user.id,
      session_id: 'session-1',
      status: 'Approved',
      decision: { id_verifications: [{ ok: true }], aml_screenings: [] },
    };

    const res = await POST({ request: webhookRequest(body) });
    expect(res.status).toBe(200);

    const [updatedUser] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(updatedUser.kycStatus).toBe('approved');

    const [session] = await testDb.select().from(kycSessions).where(eq(kycSessions.userId, user.id));
    expect(session.diditStatus).toBe('Approved');
  });

  it('is idempotent for the same event_id', async () => {
    const { user } = await createUser({ kycStatus: 'in_review' });
    await testDb.insert(kycSessions).values({
      userId: user.id,
      diditSessionId: 'session-2',
      diditStatus: 'In Review',
      url: 'https://verify.didit.me/session-2',
    });

    const body = {
      webhook_type: 'status.updated',
      session_kind: 'individual',
      event_id: randomUUID(),
      vendor_data: user.id,
      session_id: 'session-2',
      status: 'Approved',
      decision: null,
    };

    const res1 = await POST({ request: webhookRequest(body) });
    const res2 = await POST({ request: webhookRequest(body) });
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const [updatedUser] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(updatedUser.kycStatus).toBe('approved');
  });

  it('ignores business session webhooks', async () => {
    const { user } = await createUser({ kycStatus: 'in_review' });

    const body = {
      webhook_type: 'status.updated',
      session_kind: 'business',
      event_id: randomUUID(),
      vendor_data: user.id,
      session_id: 'session-3',
      status: 'Approved',
    };

    const res = await POST({ request: webhookRequest(body) });
    expect(res.status).toBe(200);

    const [updatedUser] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(updatedUser.kycStatus).toBe('in_review');
  });

  it('rejects with 401 (fail-closed) when getCredential returns undefined, even with a locally-valid signature', async () => {
    vi.mocked(getCredential).mockResolvedValue(undefined);
    const res = await POST({ request: webhookRequest({}) });
    expect(res.status).toBe(401);
  });
});
