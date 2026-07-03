import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import * as OTPAuth from 'otpauth';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users, mobileRefreshTokens, twoFactor } from '@/db/schema';
import { hashPassword } from '@/services/auth';
import { encryptSigningKey } from '@/lib/api-signature';
import { eq } from 'drizzle-orm';
import { DomainError } from '@/lib/errors';
import {
  mobileLogin,
  mobileRefresh,
  mobileLogout,
  signMobileAccessToken,
  verifyMobileAccessToken,
} from './mobile-auth';

const ENC_KEY = 'a'.repeat(64); // 32 bytes hex — mesmo padrão dos outros testes (APP_ENCRYPTION_KEY)

/** Cria um usuário de teste com senha real (createUser do factories usa passwordHash: 'x',
 *  que não verifica — precisamos de um hash argon2 de verdade pro login). */
async function createLoginUser(overrides: { status?: 'active' | 'suspended'; email?: string; password?: string } = {}) {
  const password = overrides.password ?? 'Senha-Forte!123';
  const { user } = await createUser({ status: overrides.status });
  const passwordHash = await hashPassword(password);
  const email = overrides.email ?? user.email;
  const [updated] = await testDb.update(users).set({ passwordHash, email }).where(eq(users.id, user.id)).returning();
  return { user: updated, password };
}

/** Habilita 2FA pro usuário e retorna um gerador de código TOTP válido. */
async function enableTotp(userId: string, email: string) {
  const secret = new OTPAuth.Secret({ size: 20 }).base32;
  const secretEnc = await encryptSigningKey(secret, ENC_KEY);
  await testDb.insert(twoFactor).values({ userId, secretEnc, enabled: true, verifiedAt: new Date(), updatedAt: new Date() });
  const totp = new OTPAuth.TOTP({ issuer: 'LaranjaPay', label: email, algorithm: 'SHA1', digits: 6, period: 30, secret: OTPAuth.Secret.fromBase32(secret) });
  return () => totp.generate();
}

describe('mobile-auth', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
  });
  beforeEach(async () => { await truncateAll(); });

  describe('mobileLogin', () => {
    it('loga com sucesso: retorna access token JWT, refresh token opaco e dados do user', async () => {
      const { user, password } = await createLoginUser();
      const result = await mobileLogin(testDb, { email: user.email, password });

      expect(result.user).toEqual({ id: user.id, email: user.email, fullName: user.fullName, username: user.username });
      expect(typeof result.accessToken).toBe('string');
      expect(result.accessToken.split('.')).toHaveLength(3); // formato JWT
      expect(typeof result.refreshToken).toBe('string');
      expect(result.refreshToken).not.toContain('.');

      const claims = await verifyMobileAccessToken(result.accessToken);
      expect(claims).toEqual({ sub: user.id, typ: 'mobile' });

      // refresh token foi persistido com hash (não em texto puro)
      const rows = await testDb.select().from(mobileRefreshTokens).where(eq(mobileRefreshTokens.userId, user.id));
      expect(rows).toHaveLength(1);
      expect(rows[0].tokenHash).not.toBe(result.refreshToken);
      expect(rows[0].revokedAt).toBeNull();
    });

    it('senha errada → INVALID_CREDENTIALS', async () => {
      const { user } = await createLoginUser();
      await expect(mobileLogin(testDb, { email: user.email, password: 'senha-errada' }))
        .rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    });

    it('email inexistente → INVALID_CREDENTIALS (não revela se o email existe)', async () => {
      await expect(mobileLogin(testDb, { email: 'nao-existe@test.com', password: 'qualquer' }))
        .rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    });

    it('conta suspensa → ACCOUNT_SUSPENDED (distinto de INVALID_CREDENTIALS)', async () => {
      const { user, password } = await createLoginUser({ status: 'suspended' });
      await expect(mobileLogin(testDb, { email: user.email, password }))
        .rejects.toMatchObject({ code: 'ACCOUNT_SUSPENDED' });
    });

    it('2FA ativo sem code → TOTP_REQUIRED', async () => {
      const { user, password } = await createLoginUser();
      await enableTotp(user.id, user.email);
      await expect(mobileLogin(testDb, { email: user.email, password }))
        .rejects.toMatchObject({ code: 'TOTP_REQUIRED' });
    });

    it('2FA ativo com code errado → TOTP_INVALID', async () => {
      const { user, password } = await createLoginUser();
      await enableTotp(user.id, user.email);
      await expect(mobileLogin(testDb, { email: user.email, password, twoFactorCode: '000000' }))
        .rejects.toMatchObject({ code: 'TOTP_INVALID' });
    });

    it('2FA ativo com code correto → login ok', async () => {
      const { user, password } = await createLoginUser();
      const genCode = await enableTotp(user.id, user.email);
      const result = await mobileLogin(testDb, { email: user.email, password, twoFactorCode: genCode() });
      expect(result.user.id).toBe(user.id);
    });

    it('rate limit: bloqueia após 5 tentativas falhas em 15min (mesmo email)', async () => {
      const { user, password } = await createLoginUser();
      for (let i = 0; i < 5; i++) {
        await expect(mobileLogin(testDb, { email: user.email, password: 'errada' }))
          .rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
      }
      // 6ª tentativa, mesmo com a senha CORRETA, é bloqueada pelo rate limit
      await expect(mobileLogin(testDb, { email: user.email, password }))
        .rejects.toMatchObject({ code: 'RATE_LIMITED' });
    });

    it('rate limit não conta tentativas com senha correta', async () => {
      const { user, password } = await createLoginUser();
      for (let i = 0; i < 10; i++) {
        const result = await mobileLogin(testDb, { email: user.email, password });
        expect(result.user.id).toBe(user.id);
      }
    });

    it('rate limit é por email — outro email não é afetado', async () => {
      const { user: u1 } = await createLoginUser({ email: 'vitima1@test.com' });
      const { user: u2, password: p2 } = await createLoginUser({ email: 'vitima2@test.com' });
      for (let i = 0; i < 5; i++) {
        await expect(mobileLogin(testDb, { email: u1.email, password: 'errada' }))
          .rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
      }
      const result = await mobileLogin(testDb, { email: u2.email, password: p2 });
      expect(result.user.id).toBe(u2.id);
    });
  });

  describe('mobileRefresh', () => {
    it('rotaciona: emite par novo e invalida o refresh token antigo', async () => {
      const { user, password } = await createLoginUser();
      const first = await mobileLogin(testDb, { email: user.email, password });

      const second = await mobileRefresh(testDb, first.refreshToken);
      expect(second.refreshToken).not.toBe(first.refreshToken);
      // Nota: não comparamos second.accessToken !== first.accessToken — claims idênticas (sub,
      // typ, iat, exp) emitidas dentro do mesmo segundo produzem o MESMO JWT (determinístico por
      // design do HS256); isso não é uma falha de rotação, só reflete que o access token não tem
      // nonce. A propriedade de segurança real (refresh token rotacionado/invalidado) é testada
      // abaixo e no teste seguinte.

      const claims = await verifyMobileAccessToken(second.accessToken);
      expect(claims?.sub).toBe(user.id);

      // token antigo não pode mais ser usado
      await expect(mobileRefresh(testDb, first.refreshToken)).rejects.toMatchObject({ code: 'REFRESH_INVALID' });

      // token novo funciona
      const third = await mobileRefresh(testDb, second.refreshToken);
      expect(third.refreshToken).not.toBe(second.refreshToken);
    });

    it('refresh token revogado (logout) falha', async () => {
      const { user, password } = await createLoginUser();
      const { refreshToken } = await mobileLogin(testDb, { email: user.email, password });
      await mobileLogout(testDb, refreshToken);
      await expect(mobileRefresh(testDb, refreshToken)).rejects.toMatchObject({ code: 'REFRESH_INVALID' });
    });

    it('refresh token inexistente/inválido falha', async () => {
      await expect(mobileRefresh(testDb, 'token-que-nunca-existiu')).rejects.toMatchObject({ code: 'REFRESH_INVALID' });
    });
  });

  describe('mobileLogout', () => {
    it('revoga o refresh token', async () => {
      const { user, password } = await createLoginUser();
      const { refreshToken } = await mobileLogin(testDb, { email: user.email, password });
      await mobileLogout(testDb, refreshToken);
      const [row] = await testDb.select().from(mobileRefreshTokens).where(eq(mobileRefreshTokens.userId, user.id));
      expect(row.revokedAt).not.toBeNull();
    });

    it('é idempotente (chamar de novo não lança erro)', async () => {
      const { user, password } = await createLoginUser();
      const { refreshToken } = await mobileLogin(testDb, { email: user.email, password });
      await mobileLogout(testDb, refreshToken);
      await expect(mobileLogout(testDb, refreshToken)).resolves.toBeUndefined();
    });
  });

  describe('signMobileAccessToken / verifyMobileAccessToken', () => {
    it('token expirado é rejeitado', async () => {
      // gera token com secret mas "viaja no tempo" — simulamos assinando um JWT já expirado
      const { SignJWT } = await import('jose');
      const secret = new TextEncoder().encode(process.env.MOBILE_JWT_SECRET);
      const expired = await new SignJWT({ typ: 'mobile' })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('00000000-0000-0000-0000-000000000000')
        .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
        .setExpirationTime(Math.floor(Date.now() / 1000) - 1800)
        .sign(secret);
      expect(await verifyMobileAccessToken(expired)).toBeNull();
    });

    it('token com typ diferente de mobile é rejeitado', async () => {
      const { SignJWT } = await import('jose');
      const secret = new TextEncoder().encode(process.env.MOBILE_JWT_SECRET);
      const wrongTyp = await new SignJWT({ typ: 'other' })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('00000000-0000-0000-0000-000000000000')
        .setIssuedAt()
        .setExpirationTime('15m')
        .sign(secret);
      expect(await verifyMobileAccessToken(wrongTyp)).toBeNull();
    });

    it('token assinado com secret errado é rejeitado', async () => {
      const { SignJWT } = await import('jose');
      const wrongSecret = new TextEncoder().encode('secret-completamente-diferente-do-configurado');
      const bad = await new SignJWT({ typ: 'mobile' })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject('00000000-0000-0000-0000-000000000000')
        .setIssuedAt()
        .setExpirationTime('15m')
        .sign(wrongSecret);
      expect(await verifyMobileAccessToken(bad)).toBeNull();
    });

    it('lixo aleatório (não-JWT) é rejeitado', async () => {
      expect(await verifyMobileAccessToken('nao-e-um-jwt')).toBeNull();
    });
  });
});
