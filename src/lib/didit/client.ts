import { createHmac, timingSafeEqual } from 'node:crypto';

export interface VerifyArgs {
  rawBody: string;
  signature: string;
  timestamp: number;
  secret: string;
  toleranceSeconds?: number;
}

export function verifyWebhookSignature(args: VerifyArgs): boolean {
  const tolerance = args.toleranceSeconds ?? 300;
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(args.timestamp) || Math.abs(now - args.timestamp) > tolerance) return false;
  const expected = createHmac('sha256', args.secret).update(args.rawBody, 'utf8').digest('hex');
  const a = Buffer.from(expected, 'hex');
  let b: Buffer;
  try {
    b = Buffer.from(args.signature, 'hex');
  } catch {
    return false;
  }
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
