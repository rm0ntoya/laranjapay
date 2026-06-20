import { describe, it, expect } from 'vitest';
import { getErrorCodes } from './errors';

describe('errors', () => {
  it('inclui todos os códigos reais com status correto', () => {
    const codes = getErrorCodes();
    const byCode = Object.fromEntries(codes.map((c) => [c.code, c]));

    // Validação explícita de todos os 19 status HTTP
    const EXPECTED_STATUS: Record<string, number> = {
      UNAUTHORIZED: 401,
      FORBIDDEN: 403,
      MISSING_REQUIRED_FIELD: 400,
      INVALID_AMOUNT: 422,
      INVALID_CURRENCY: 422,
      MISSING_SIGNATURE: 401,
      INVALID_TIMESTAMP: 401,
      REPLAY_DETECTED: 401,
      INVALID_SIGNATURE: 401,
      CONFIGURATION_ERROR: 500,
      DUPLICATE_EXTERNAL_ID: 409,
      NOT_FOUND: 404,
      INSUFFICIENT_FUNDS: 422,
      DAILY_LIMIT_EXCEEDED: 409,
      INVALID_PIX_KEY: 422,
      NOT_VERIFIED: 403,
      PAYMENT_PROVIDER_ERROR: 502,
      PAYMENT_REJECTED: 422,
      RATE_LIMITED: 429,
    };

    for (const [code, expectedStatus] of Object.entries(EXPECTED_STATUS)) {
      expect(byCode[code].status).toBe(expectedStatus);
    }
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
