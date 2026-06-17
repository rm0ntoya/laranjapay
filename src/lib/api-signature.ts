import { createHash, createHmac, timingSafeEqual, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

export function generateSecret(): string {
  return randomBytes(32).toString('hex');
}

export function generateClientId(): string {
  return randomBytes(16).toString('hex');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function verifyHmacSignature(
  timestamp: string,
  nonce: string,
  rawBody: string,
  signingKey: string,
  provided: string | null,
): boolean {
  if (!provided) return false;
  const expected = createHmac('sha256', signingKey)
    .update(`${timestamp}.${nonce}.${rawBody}`)
    .digest('hex');
  try {
    const expectedBuf = Buffer.from(expected, 'hex');
    const providedBuf = Buffer.from(provided, 'hex');
    if (providedBuf.length !== expectedBuf.length) return false;
    return timingSafeEqual(expectedBuf, providedBuf);
  } catch {
    return false;
  }
}

export function signWebhookPayload(rawBody: string, signingKey: string): string {
  return createHmac('sha256', signingKey).update(rawBody).digest('hex');
}

// AES-256-GCM encryption for signing_key storage (signing_key must be usable as HMAC key, so we can't hash it)
export async function encryptSigningKey(plain: string, encryptionKeyHex: string): Promise<string> {
  const key = Buffer.from(encryptionKeyHex, 'hex');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  // format: iv(12 bytes) | tag(16 bytes) | ciphertext — all hex
  return Buffer.concat([iv, tag, encrypted]).toString('hex');
}

export async function decryptSigningKey(stored: string, encryptionKeyHex: string): Promise<string | null> {
  try {
    const key = Buffer.from(encryptionKeyHex, 'hex');
    const buf = Buffer.from(stored, 'hex');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const ciphertext = buf.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
