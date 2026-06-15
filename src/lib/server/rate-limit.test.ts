import { describe, it, expect, beforeEach } from 'vitest';
import { checkRateLimit, __resetRateLimits, clientIpFrom } from '@/lib/server/rate-limit';

beforeEach(() => __resetRateLimits());

describe('rate limit', () => {
  it('allows up to the limit then blocks', () => {
    for (let i = 0; i < 3; i++) expect(checkRateLimit('k', { limit: 3, windowMs: 1000 })).toBe(true);
    expect(checkRateLimit('k', { limit: 3, windowMs: 1000 })).toBe(false);
  });

  it('separate keys are independent', () => {
    expect(checkRateLimit('a', { limit: 1, windowMs: 1000 })).toBe(true);
    expect(checkRateLimit('b', { limit: 1, windowMs: 1000 })).toBe(true);
    expect(checkRateLimit('a', { limit: 1, windowMs: 1000 })).toBe(false);
  });

  it('clientIpFrom reads x-forwarded-for', () => {
    expect(clientIpFrom({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8' })).toBe('1.2.3.4');
  });
});
