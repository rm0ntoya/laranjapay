import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { verifyWebhookSignature, createDiditClient } from './client';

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

describe('createDiditClient.createSession', () => {
  it('posts to {baseUrl}/session/ with x-api-key header and workflow_id/vendor_data in body', async () => {
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;
    const fetchImpl = async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(JSON.stringify({ session_id: 'sess-123', url: 'https://verify.didit.me/sess-123', status: 'Not Started' }), { status: 200 });
    };
    const client = createDiditClient({ baseUrl: 'https://verification.didit.me/v3', apiKey: 'key-abc', workflowId: 'wf-1', fetchImpl: fetchImpl as unknown as typeof fetch });
    const result = await client.createSession({ vendorData: 'user-1', callback: 'https://app.example/onboarding/retorno' });

    expect(capturedUrl).toBe('https://verification.didit.me/v3/session/');
    expect((capturedInit?.headers as Record<string, string>)['x-api-key']).toBe('key-abc');
    const body = JSON.parse(capturedInit?.body as string);
    expect(body.workflow_id).toBe('wf-1');
    expect(body.vendor_data).toBe('user-1');
    expect(result).toEqual({ sessionId: 'sess-123', url: 'https://verify.didit.me/sess-123', status: 'Not Started' });
  });

  it('throws on non-2xx response', async () => {
    const fetchImpl = async () => new Response('error', { status: 500 });
    const client = createDiditClient({ baseUrl: 'https://verification.didit.me/v3', apiKey: 'key-abc', workflowId: 'wf-1', fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.createSession({ vendorData: 'user-1', callback: 'https://app.example/onboarding/retorno' })).rejects.toThrow();
  });
});
