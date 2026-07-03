import { describe, it, expect } from 'vitest';
import { getErrorCodes } from './errors';

describe('errors', () => {
  it('inclui todos os códigos reais com status correto', () => {
    const codes = getErrorCodes();
    const byCode = Object.fromEntries(codes.map((c) => [c.code, c]));

    // Validação explícita de todos os 24 status HTTP
    const EXPECTED_STATUS: Record<string, number> = {
      UNAUTHORIZED: 401,
      FORBIDDEN: 403,
      MISSING_REQUIRED_FIELD: 400,
      INVALID_AMOUNT: 422,
      INVALID_CURRENCY: 422,
      INVALID_WALLET: 422,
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
      INVALID_CREDENTIALS: 401,
      TWO_FACTOR_REQUIRED: 401,
      ACCOUNT_SUSPENDED: 423,
      REFRESH_INVALID: 401,
    };

    for (const [code, expectedStatus] of Object.entries(EXPECTED_STATUS)) {
      expect(byCode[code].status).toBe(expectedStatus);
    }
  });

  it('tem pelo menos 23 códigos documentados', () => {
    expect(getErrorCodes().length).toBeGreaterThanOrEqual(23);
  });

  it('RATE_LIMITED cobre tanto oauth_token quanto auth_login', () => {
    const codes = getErrorCodes();
    const rateLimited = codes.find((c) => c.code === 'RATE_LIMITED');
    expect(rateLimited!.occursOn).toContain('oauth_token');
    expect(rateLimited!.occursOn).toContain('auth_login');
  });

  it('PAYMENT_PROVIDER_ERROR não referencia mais o provedor antigo (BSPay)', () => {
    const codes = getErrorCodes();
    const err = codes.find((c) => c.code === 'PAYMENT_PROVIDER_ERROR');
    expect(err!.description).not.toContain('BSPay');
  });

  it('cada código tem description e occursOn não vazios', () => {
    for (const c of getErrorCodes()) {
      expect(c.description.length).toBeGreaterThan(0);
      expect(c.occursOn.length).toBeGreaterThan(0);
    }
  });
});
