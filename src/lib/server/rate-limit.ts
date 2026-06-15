/**
 * Simple in-memory fixed-window rate limiter.
 *
 * TODO(prod): this state is per-instance/in-memory and will not be shared
 * across multiple server instances. Replace with a shared store
 * (e.g. Redis/Upstash) before scaling horizontally.
 */

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

/** Returns true if allowed, false if rate-limited. Keyed by an arbitrary string (e.g. `login:<ip>`). */
export function checkRateLimit(key: string, opts: RateLimitOptions): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now >= b.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    return true;
  }
  if (b.count >= opts.limit) return false;
  b.count++;
  return true;
}

/** Test helper to reset state. */
export function __resetRateLimits() {
  buckets.clear();
}

/** Extracts the client IP from request headers, preferring x-forwarded-for (first hop), then x-real-ip. */
export function clientIpFrom(headers: Headers | Record<string, string | undefined>): string {
  const get = (k: string) => (headers instanceof Headers ? headers.get(k) : headers[k]);
  const xff = get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return get('x-real-ip') ?? 'unknown';
}
