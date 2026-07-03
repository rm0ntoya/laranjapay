import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { users, contas, verificationCodes, mobileRefreshTokens } from '@/db/schema';
import { DomainError } from '@/lib/errors';
import { requestEmailCode, requestPasswordReset } from '@/services/verification';
import { mobileLogin, verifyMobileAccessToken } from '@/services/mobile-auth';
import { hashPassword } from '@/services/auth';
import {
  registerMobile, verifyEmailMobile, resendCodeMobile,
  forgotPasswordMobile, resetPasswordMobile,
} from './mobile-auth-flows';

function validCpf() {
  // CPF válido gerado manualmente (dígitos verificadores corretos) — mesmo usado em outros testes do domínio.
  return '52998224725';
}

describe('mobile-auth-flows', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
  });
  beforeEach(async () => { await truncateAll(); });

  describe('registerMobile', () => {
    it('cria user + conta, com kycStatus pending (default) e username auto-gerado', async () => {
      const result = await registerMobile(testDb, {
        email: 'nova.conta@test.com',
        password: 'Senha-Forte!123',
        fullName: 'Nova Conta',
        cpf: validCpf(),
      });

      const [u] = await testDb.select().from(users).where(eq(users.id, result.userId));
      expect(u).toBeDefined();
      expect(u.email).toBe('nova.conta@test.com');
      expect(u.kycStatus).toBe('pending');
      expect(u.emailVerified).toBe(false);
      expect(u.username).toBeTruthy();

      const [c] = await testDb.select().from(contas).where(eq(contas.userId, result.userId));
      expect(c).toBeDefined();

      // código de verificação de email já foi emitido (best-effort no registro).
      const codes = await testDb.select().from(verificationCodes).where(eq(verificationCodes.userId, result.userId));
      expect(codes.length).toBe(1);
      expect(codes[0].kind).toBe('email_verify');
    });

    it('409 EMAIL_IN_USE quando o email já existe', async () => {
      await registerMobile(testDb, { email: 'dup@test.com', password: 'Senha-Forte!123', cpf: validCpf() });
      await expect(registerMobile(testDb, {
        email: 'dup@test.com', password: 'Senha-Forte!123', cpf: '11144477735',
      })).rejects.toMatchObject({ code: 'EMAIL_IN_USE' });
    });

    it('409 CPF_IN_USE quando o CPF já existe', async () => {
      const cpf = validCpf();
      await registerMobile(testDb, { email: 'first@test.com', password: 'Senha-Forte!123', cpf });
      await expect(registerMobile(testDb, {
        email: 'second@test.com', password: 'Senha-Forte!123', cpf,
      })).rejects.toMatchObject({ code: 'CPF_IN_USE' });
    });

    it('422 WEAK_PASSWORD quando a senha tem menos de 8 caracteres (mesma regra do web)', async () => {
      await expect(registerMobile(testDb, {
        email: 'fraca@test.com', password: '123', cpf: validCpf(),
      })).rejects.toMatchObject({ code: 'WEAK_PASSWORD' });

      const rows = await testDb.select().from(users).where(eq(users.email, 'fraca@test.com'));
      expect(rows.length).toBe(0); // não criou a conta
    });

    it('gera usernames diferentes e únicos pra emails com o mesmo local-part', async () => {
      const r1 = await registerMobile(testDb, { email: 'igual@dominio1.com', password: 'Senha-Forte!123', cpf: validCpf() });
      const r2 = await registerMobile(testDb, { email: 'igual@dominio2.com', password: 'Senha-Forte!123', cpf: '11144477735' });
      const [u1] = await testDb.select().from(users).where(eq(users.id, r1.userId));
      const [u2] = await testDb.select().from(users).where(eq(users.id, r2.userId));
      expect(u1.username).not.toBe(u2.username);
    });
  });

  describe('verifyEmailMobile', () => {
    it('marca emailVerified=true com o código correto', async () => {
      const { userId } = await registerMobile(testDb, { email: 'verify@test.com', password: 'Senha-Forte!123', cpf: validCpf() });
      const [row] = await testDb.select().from(verificationCodes).where(eq(verificationCodes.userId, userId));
      // O código real (não o hash) foi enviado por email; pra testar sem mockar SMTP, emitimos
      // um novo código diretamente via requestEmailCode (mesma função usada por registerMobile).
      const { code } = await requestEmailCode(testDb, userId);
      expect(row).toBeDefined(); // o código do registro existe (best-effort), mesmo sem sabermos o valor

      await verifyEmailMobile(testDb, { email: 'verify@test.com', code });
      const [u] = await testDb.select().from(users).where(eq(users.id, userId));
      expect(u.emailVerified).toBe(true);
    });

    it('401 INVALID_CODE com código errado', async () => {
      await registerMobile(testDb, { email: 'wrongcode@test.com', password: 'Senha-Forte!123', cpf: validCpf() });
      await expect(verifyEmailMobile(testDb, { email: 'wrongcode@test.com', code: '000000' }))
        .rejects.toMatchObject({ code: 'INVALID_CODE' });
    });

    it('401 INVALID_CODE (não vaza) pra email que não existe', async () => {
      await expect(verifyEmailMobile(testDb, { email: 'naoexiste@test.com', code: '123456' }))
        .rejects.toMatchObject({ code: 'INVALID_CODE' });
    });
  });

  describe('resendCodeMobile', () => {
    it('sempre resolve (nunca lança), mesmo pra email inexistente', async () => {
      await expect(resendCodeMobile(testDb, { email: 'naoexiste@test.com' })).resolves.toBeUndefined();
    });

    it('emite um novo código quando a conta existe', async () => {
      const { userId } = await registerMobile(testDb, { email: 'resend@test.com', password: 'Senha-Forte!123', cpf: validCpf() });
      const before = await testDb.select().from(verificationCodes).where(eq(verificationCodes.userId, userId));
      await resendCodeMobile(testDb, { email: 'resend@test.com' });
      const after = await testDb.select().from(verificationCodes).where(eq(verificationCodes.userId, userId));
      expect(after.length).toBe(before.length + 1);
    });
  });

  describe('forgotPasswordMobile', () => {
    it('sempre resolve (nunca lança), mesmo pra email inexistente — não vaza existência de conta', async () => {
      await expect(forgotPasswordMobile(testDb, { email: 'naoexiste@test.com' })).resolves.toBeUndefined();
      const rows = await testDb.select().from(verificationCodes);
      expect(rows.length).toBe(0); // nada foi emitido pra email inexistente
    });

    it('emite código de password_reset quando a conta existe', async () => {
      const { userId } = await registerMobile(testDb, { email: 'forgot@test.com', password: 'Senha-Forte!123', cpf: validCpf() });
      await forgotPasswordMobile(testDb, { email: 'forgot@test.com' });
      const rows = await testDb.select().from(verificationCodes)
        .where(eq(verificationCodes.userId, userId));
      expect(rows.some((r) => r.kind === 'password_reset')).toBe(true);
    });
  });

  describe('resetPasswordMobile', () => {
    it('troca a senha e revoga os refresh tokens mobile do usuário', async () => {
      const { userId } = await registerMobile(testDb, { email: 'reset@test.com', password: 'Senha-Antiga!123', cpf: validCpf() });
      // corrige o hash pra senha conhecida (registerMobile já usa hashPassword internamente, aqui só garantimos determinismo)
      await testDb.update(users).set({ passwordHash: await hashPassword('Senha-Antiga!123') }).where(eq(users.id, userId));

      const login = await mobileLogin(testDb, { email: 'reset@test.com', password: 'Senha-Antiga!123' });
      expect(await verifyMobileAccessToken(login.accessToken)).not.toBeNull();
      const [tokenBefore] = await testDb.select().from(mobileRefreshTokens).where(eq(mobileRefreshTokens.userId, userId));
      expect(tokenBefore.revokedAt).toBeNull();

      const { code } = await requestPasswordReset(testDb, 'reset@test.com');
      expect(code).toBeTruthy();
      await resetPasswordMobile(testDb, { email: 'reset@test.com', code: code!, newPassword: 'Senha-Nova!456' });

      const [u] = await testDb.select().from(users).where(eq(users.id, userId));
      const { verifyPassword } = await import('@/services/auth');
      expect(await verifyPassword(u.passwordHash, 'Senha-Nova!456')).toBe(true);
      expect(await verifyPassword(u.passwordHash, 'Senha-Antiga!123')).toBe(false);

      const [tokenAfter] = await testDb.select().from(mobileRefreshTokens).where(eq(mobileRefreshTokens.userId, userId));
      expect(tokenAfter.revokedAt).not.toBeNull();
    });

    it('401 INVALID_CODE com código errado', async () => {
      await registerMobile(testDb, { email: 'wrongreset@test.com', password: 'Senha-Forte!123', cpf: validCpf() });
      await requestPasswordReset(testDb, 'wrongreset@test.com');
      await expect(resetPasswordMobile(testDb, { email: 'wrongreset@test.com', code: '000000', newPassword: 'Nova-Senha!789' }))
        .rejects.toMatchObject({ code: 'INVALID_CODE' });
    });

    it('401 INVALID_CODE (não vaza) pra email que não existe', async () => {
      await expect(resetPasswordMobile(testDb, { email: 'naoexiste@test.com', code: '123456', newPassword: 'Nova-Senha!789' }))
        .rejects.toMatchObject({ code: 'INVALID_CODE' });
    });
  });

  describe('rate limit dos endpoints de código (5 req/15min por email)', () => {
    it('429 RATE_LIMITED em verifyEmailMobile após 5 chamadas', async () => {
      await registerMobile(testDb, { email: 'ratelimit@test.com', password: 'Senha-Forte!123', cpf: validCpf() });
      for (let i = 0; i < 5; i++) {
        await expect(verifyEmailMobile(testDb, { email: 'ratelimit@test.com', code: '000000' }))
          .rejects.toMatchObject({ code: 'INVALID_CODE' });
      }
      await expect(verifyEmailMobile(testDb, { email: 'ratelimit@test.com', code: '000000' }))
        .rejects.toMatchObject({ code: 'RATE_LIMITED' });
    });

    it('resendCodeMobile silenciosamente para de emitir código após o limite (mas continua 200/void)', async () => {
      const { userId } = await registerMobile(testDb, { email: 'ratelimit2@test.com', password: 'Senha-Forte!123', cpf: validCpf() });
      // registerMobile emite 1 código diretamente (fora do contador de verification_attempts);
      // as 5 chamadas de resendCodeMobile abaixo são o que preenche o rate limit (5/15min).
      for (let i = 0; i < 5; i++) await resendCodeMobile(testDb, { email: 'ratelimit2@test.com' });
      const before = await testDb.select().from(verificationCodes).where(eq(verificationCodes.userId, userId));
      await expect(resendCodeMobile(testDb, { email: 'ratelimit2@test.com' })).resolves.toBeUndefined(); // 6a chamada: estourou
      const after = await testDb.select().from(verificationCodes).where(eq(verificationCodes.userId, userId));
      expect(after.length).toBe(before.length); // nenhum código novo emitido
    });
  });
});
