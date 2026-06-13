import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { verifyWebhookSignature } from './client';

const SECRET = 'test-webhook-secret';

function sign(body: string, secret = SECRET): string {
  return createHmac('sha256', secret).update(body, 'utf8').digest('hex');
}

describe('verifyWebhookSignature', () => {
  it('accepts a valid signature within timestamp tolerance', () => {
    const body = JSON.stringify({ hello: 'world' });
    const now = Math.floor(Date.now() / 1000);
    const sig = sign(body);
    expect(verifyWebhookSignature({ rawBody: body, signature: sig, timestamp: now, secret: SECRET })).toBe(true);
  });

  it('rejects a tampered body', () => {
    const body = JSON.stringify({ hello: 'world' });
    const now = Math.floor(Date.now() / 1000);
    const sig = sign(body);
    expect(verifyWebhookSignature({ rawBody: JSON.stringify({ hello: 'tampered' }), signature: sig, timestamp: now, secret: SECRET })).toBe(false);
  });

  it('rejects a stale timestamp (>300s old)', () => {
    const body = JSON.stringify({ hello: 'world' });
    const old = Math.floor(Date.now() / 1000) - 301;
    const sig = sign(body);
    expect(verifyWebhookSignature({ rawBody: body, signature: sig, timestamp: old, secret: SECRET })).toBe(false);
  });

  it('rejects a signature signed with the wrong secret', () => {
    const body = JSON.stringify({ hello: 'world' });
    const now = Math.floor(Date.now() / 1000);
    const sig = sign(body, 'wrong-secret');
    expect(verifyWebhookSignature({ rawBody: body, signature: sig, timestamp: now, secret: SECRET })).toBe(false);
  });
});
