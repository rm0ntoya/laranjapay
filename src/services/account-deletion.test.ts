import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users, contas, mobileRefreshTokens, transacoes } from '@/db/schema';
import { hashPassword } from '@/services/auth';
import { deleteAccount } from './account-deletion';

const PASSWORD = 'Senha-Forte!123';

/** createUser (factories) grava passwordHash: 'x' (não verifica) — pros testes daqui precisamos
 *  de um hash argon2 de verdade, mesmo padrão de createLoginUser em mobile-auth.test.ts. */
async function createUserWithRealPassword(overrides: Parameters<typeof createUser>[0] = {}) {
  const { user, conta } = await createUser(overrides);
  const passwordHash = await hashPassword(PASSWORD);
  const [updated] = await testDb.update(users).set({ passwordHash }).where(eq(users.id, user.id)).returning();
  return { user: updated, conta };
}

describe('deleteAccount', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.WHATSAPP_SERVICE_URL = 'https://ec2.example.com';
    process.env.WHATSAPP_SERVICE_API_KEY = 'test-key';
  });
  beforeEach(async () => { await truncateAll(); });

  it('saldo zero: anonimiza email/nome, suspende status e revoga refresh tokens', async () => {
    const { user } = await createUserWithRealPassword({ saldo: 0 });
    await testDb.insert(mobileRefreshTokens).values({
      userId: user.id,
      tokenHash: 'a'.repeat(64),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60),
    });

    await deleteAccount(testDb, user.id, PASSWORD);

    const [updated] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(updated.status).toBe('suspended');
    expect(updated.email).toBe(`deleted+${user.id}@laranja.site`);
    expect(updated.fullName).toBe('Conta excluída');

    const [token] = await testDb.select().from(mobileRefreshTokens).where(eq(mobileRefreshTokens.userId, user.id));
    expect(token.revokedAt).not.toBeNull();
  });

  it('senha incorreta: lança INVALID_CREDENTIALS e não altera a conta', async () => {
    const { user } = await createUserWithRealPassword({ saldo: 0 });

    await expect(deleteAccount(testDb, user.id, 'senha-errada')).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });

    const [unchanged] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(unchanged.status).toBe('active');
    expect(unchanged.email).toBe(user.email);
  });

  it('saldo > 0: lança BALANCE_NOT_ZERO e NÃO altera nada (conta permanece intacta)', async () => {
    const { user, conta } = await createUserWithRealPassword({ saldo: 5000 });

    await expect(deleteAccount(testDb, user.id, PASSWORD)).rejects.toMatchObject({
      code: 'BALANCE_NOT_ZERO',
    });

    const [unchangedUser] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(unchangedUser.status).toBe('active');
    expect(unchangedUser.email).toBe(user.email);
    expect(unchangedUser.fullName).toBe(user.fullName);

    const [unchangedConta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(unchangedConta.saldoDisponivelCents).toBe(conta.saldoDisponivelCents);
  });

  it('NUNCA apaga transacoes — histórico financeiro sobrevive à deleção da conta', async () => {
    const { user } = await createUserWithRealPassword({ saldo: 0 });
    await testDb.insert(transacoes).values({
      userId: user.id,
      direcao: 'cash_in',
      estado: 'completed',
      valorBaseCents: 10000,
      taxaCents: 100,
      liquidoCents: 9900,
      idempotencyKey: `test-tx-${user.id}`,
    });

    await deleteAccount(testDb, user.id, PASSWORD);

    const rows = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].valorBaseCents).toBe(10000);
  });

  it('usuário sem conta associada não quebra o gate de saldo (trata como saldo zero)', async () => {
    // Não é um caso esperado em produção (signup() sempre cria contas junto), mas o gate não deve
    // lançar um erro não tratado se, por algum motivo, a linha de conta não existir.
    const { user } = await createUserWithRealPassword({ saldo: 0 });
    await testDb.delete(contas).where(eq(contas.userId, user.id));

    await expect(deleteAccount(testDb, user.id, PASSWORD)).resolves.toBeUndefined();
  });

  it('usuário inexistente: lança NOT_FOUND', async () => {
    await expect(deleteAccount(testDb, '00000000-0000-0000-0000-000000000000', PASSWORD)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});
