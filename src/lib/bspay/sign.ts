import { createHmac, timingSafeEqual, randomUUID } from 'crypto';

export function newNonce(): string {
  return randomUUID();
}

export function signCashoutRequest(timestamp: number, nonce: string, rawBody: string, signingKey: string): string {
  return createHmac('sha256', signingKey).update(`${timestamp}.${nonce}.${rawBody}`).digest('hex');
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  let provided: Buffer;
  let expectedBuf: Buffer;
  try {
    provided = Buffer.from(signatureHeader, 'hex');
    expectedBuf = Buffer.from(expected, 'hex');
  } catch {
    return false;
  }
  if (provided.length !== expectedBuf.length) return false;
  return timingSafeEqual(provided, expectedBuf);
}
