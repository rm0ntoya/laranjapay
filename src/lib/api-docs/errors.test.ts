import { describe, it, expect } from 'vitest';
import { getErrorCodes } from './errors';

describe('errors', () => {
  it('inclui todos os códigos reais com status correto', () => {
    const codes = getErrorCodes();
    const byCode = Object.fromEntries(codes.map((c) => [c.code, c]));
    expect(byCode.UNAUTHORIZED.status).toBe(401);
    expect(byCode.FORBIDDEN.status).toBe(403);
    expect(byCode.INVALID_AMOUNT.status).toBe(422);
    expect(byCode.REPLAY_DETECTED.status).toBe(401);
    expect(byCode.DUPLICATE_EXTERNAL_ID.status).toBe(409);
    expect(byCode.RATE_LIMITED.status).toBe(429);
    expect(byCode.PAYMENT_PROVIDER_ERROR.status).toBe(502);
  });

  it('tem pelo menos 18 códigos documentados', () => {
    expect(getErrorCodes().length).toBeGreaterThanOrEqual(18);
  });

  it('cada código tem description e occursOn não vazios', () => {
    for (const c of getErrorCodes()) {
      expect(c.description.length).toBeGreaterThan(0);
      expect(c.occursOn.length).toBeGreaterThan(0);
    }
  });
});
