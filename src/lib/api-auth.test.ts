import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { parseBasicAuth, requireScope, isIpAllowed, verifyBearerToken } from './api-auth';
import { generateSecret, generateClientId, hashToken, verifyHmacSignature, signWebhookPayload, encryptSigningKey, decryptSigningKey } from './api-signature';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';

describe('parseBasicAuth', () => {
  it('parses valid basic auth', () => {
    const creds = Buffer.from('myClientId:mySecret').toString('base64');
    const result = parseBasicAuth(`Basic ${creds}`);
    expect(result).toEqual({ clientId: 'myClientId', clientSecret: 'mySecret' });
  });

  it('returns null for missing header', () => {
    expect(parseBasicAuth(null)).toBeNull();
  });

  it('returns null for Bearer header', () => {
    expect(parseBasicAuth('Bearer token')).toBeNull();
  });

  it('handles secret with colon character', () => {
    const creds = Buffer.from('id:secret:with:colons').toString('base64');
    const result = parseBasicAuth(`Basic ${creds}`);
    expect(result).toEqual({ clientId: 'id', clientSecret: 'secret:with:colons' });
  });
});

describe('requireScope', () => {
  const fakeApp = { scopes: ['cashin', 'balance'] } as any;
  it('returns true for included scope', () => {
    expect(requireScope(fakeApp, 'cashin')).toBe(true);
  });
  it('returns false for missing scope', () => {
    expect(requireScope(fakeApp, 'cashout')).toBe(false);
  });
});

describe('isIpAllowed', () => {
  it('allows all IPs when whitelist empty', () => {
    const app = { ipWhitelist: [] } as any;
    expect(isIpAllowed(app, '1.2.3.4')).toBe(true);
  });
  it('blocks IP not in whitelist', () => {
    const app = { ipWhitelist: ['10.0.0.1'] } as any;
    expect(isIpAllowed(app, '1.2.3.4')).toBe(false);
  });
  it('allows IP in whitelist', () => {
    const app = { ipWhitelist: ['1.2.3.4', '5.6.7.8'] } as any;
    expect(isIpAllowed(app, '1.2.3.4')).toBe(true);
  });
});

describe('verifyHmacSignature', () => {
  it('verifies correct signature', () => {
    const key = generateSecret();
    const ts = '1234567890';
    const nonce = 'abc';
    const body = '{"amount":50}';
    // Sign the same way as the HMAC: key over "ts.nonce.body"
    const sig = signWebhookPayload(`${ts}.${nonce}.${body}`, key);
    expect(verifyHmacSignature(ts, nonce, body, key, sig)).toBe(true);
  });

  it('rejects wrong signature', () => {
    expect(verifyHmacSignature('1', 'n', '{}', 'key', 'badhex00'.repeat(8))).toBe(false);
  });

  it('returns false for null signature', () => {
    expect(verifyHmacSignature('1', 'n', '{}', 'key', null)).toBe(false);
  });
});

describe('hashToken', () => {
  it('is deterministic', () => {
    const t = generateSecret();
    expect(hashToken(t)).toBe(hashToken(t));
  });
  it('differs from original', () => {
    const t = generateSecret();
    expect(hashToken(t)).not.toBe(t);
  });
  it('has length 64 (sha256 hex)', () => {
    expect(hashToken('anything')).toHaveLength(64);
  });
});

describe('encryptSigningKey / decryptSigningKey', () => {
  it('round-trips correctly', async () => {
    const key = generateSecret(); // 32-byte hex = 64 chars, valid AES-256 key
    const plain = generateSecret(); // arbitrary signing key
    const encrypted = await encryptSigningKey(plain, key);
    const decrypted = await decryptSigningKey(encrypted, key);
    expect(decrypted).toBe(plain);
  });

  it('returns null for wrong key', async () => {
    const key1 = generateSecret();
    const key2 = generateSecret();
    const encrypted = await encryptSigningKey('secret', key1);
    const result = await decryptSigningKey(encrypted, key2);
    expect(result).toBeNull();
  });

  it('encrypted differs from plain', async () => {
    const key = generateSecret();
    const plain = 'mysigningkey';
    const encrypted = await encryptSigningKey(plain, key);
    expect(encrypted).not.toBe(plain);
  });
});

describe('verifyBearerToken (híbrido: token opaco de API app OU JWT mobile)', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = 'a'.repeat(64);
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
  });
  beforeEach(async () => { await truncateAll(); });

  // Task 3 exigia explicitamente: estender verifyBearerToken não pode quebrar o fluxo de
  // token opaco de API app já em produção. Este teste é a garantia de regressão.
  it('token de API app existente continua funcionando IDÊNTICO após a extensão pro JWT mobile', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, {
      userId: user.id,
      name: 'Regression App',
      scopes: ['balance.read'],
    });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);

    const authed = await verifyBearerToken(testDb, `Bearer ${accessToken}`);
    expect(authed).not.toBeNull();
    expect(authed!.kind).toBe('api_app');
    if (authed!.kind === 'api_app') {
      expect(authed!.app.id).toBe(app.id);
      expect(authed!.app.userId).toBe(user.id);
      expect(authed!.tokenId).toEqual(expect.any(String));
    }
  });

  it('aceita um JWT mobile válido e mapeia pra { kind: "mobile", userId, scopes: "ALL" }', async () => {
    const { user } = await createUser({});
    const jwt = await signMobileAccessToken(user.id);

    const authed = await verifyBearerToken(testDb, `Bearer ${jwt}`);
    expect(authed).toEqual({ kind: 'mobile', userId: user.id, scopes: 'ALL' });
  });

  it('JWT mobile expirado cai pro fluxo opaco e falha lá (retorna null, não quebra)', async () => {
    const { SignJWT } = await import('jose');
    const secret = new TextEncoder().encode(process.env.MOBILE_JWT_SECRET);
    const expired = await new SignJWT({ typ: 'mobile' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('00000000-0000-0000-0000-000000000000')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 1800)
      .sign(secret);

    const authed = await verifyBearerToken(testDb, `Bearer ${expired}`);
    expect(authed).toBeNull();
  });

  it('retorna null para token opaco desconhecido', async () => {
    const authed = await verifyBearerToken(testDb, `Bearer ${generateSecret()}`);
    expect(authed).toBeNull();
  });

  it('retorna null sem header authorization', async () => {
    expect(await verifyBearerToken(testDb, null)).toBeNull();
  });

  it('retorna null para app desativado mesmo com token opaco válido', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'Disabled App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);
    const { toggleApp } = await import('@/services/api-apps');
    await toggleApp(testDb, app.id, user.id); // desativa

    expect(await verifyBearerToken(testDb, `Bearer ${accessToken}`)).toBeNull();
  });
});
