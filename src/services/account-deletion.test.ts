import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users, contas, mobileRefreshTokens, transacoes, userWhatsappNumbers } from '@/db/schema';
import { hashPassword } from '@/services/auth';
import { iniciarConexaoWhatsapp } from '@/services/user-whatsapp';
import { deleteAccount } from './account-deletion';

function mockFetchOnce(status: number, body: unknown) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  });
}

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
  afterEach(() => { vi.unstubAllGlobals(); });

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

  it('saldo > 0: lança BALANCE_NOT_ZERO e NÃO altera nada (conta permanece intacta, incluindo refresh tokens)', async () => {
    const { user, conta } = await createUserWithRealPassword({ saldo: 5000 });
    const [tokenRow] = await testDb.insert(mobileRefreshTokens).values({
      userId: user.id,
      tokenHash: 'b'.repeat(64),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60),
    }).returning();

    await expect(deleteAccount(testDb, user.id, PASSWORD)).rejects.toMatchObject({
      code: 'BALANCE_NOT_ZERO',
    });

    const [unchangedUser] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(unchangedUser.status).toBe('active');
    expect(unchangedUser.email).toBe(user.email);
    expect(unchangedUser.fullName).toBe(user.fullName);

    const [unchangedConta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(unchangedConta.saldoDisponivelCents).toBe(conta.saldoDisponivelCents);

    // Prova que o gate de saldo bloqueia ANTES de qualquer revogação de token — não só antes do
    // UPDATE de users. Sem isso, o teste de 409 nunca cria um refresh token, então nada garante
    // que revokeAllRefreshTokens não roda antes do gate (ou fora da mesma transação).
    const [unchangedToken] = await testDb.select().from(mobileRefreshTokens).where(eq(mobileRefreshTokens.id, tokenRow.id));
    expect(unchangedToken.revokedAt).toBeNull();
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

  it('usuário com WhatsApp conectado: desconecta a sessão como parte da deleção', async () => {
    const { user } = await createUserWithRealPassword({ saldo: 0 });
    vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));
    await iniciarConexaoWhatsapp(testDb, user.id);

    const mockDelete = mockFetchOnce(200, { ok: true });
    vi.stubGlobal('fetch', mockDelete);

    await deleteAccount(testDb, user.id, PASSWORD);

    expect(mockDelete).toHaveBeenCalledTimes(1);
    const [url, opts] = mockDelete.mock.calls[0];
    expect(url).toBe(`https://ec2.example.com/sessions/u-${user.id}`);
    expect(opts.method).toBe('DELETE');

    const [row] = await testDb.select().from(userWhatsappNumbers).where(eq(userWhatsappNumbers.userId, user.id));
    expect(row.status).toBe('disconnected');

    const [updated] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(updated.status).toBe('suspended');
  });

  it('desconectarWhatsapp falha (EC2 fora do ar): deleção ainda assim é bem-sucedida (best-effort)', async () => {
    const { user } = await createUserWithRealPassword({ saldo: 0 });
    vi.stubGlobal('fetch', mockFetchOnce(200, { ok: true }));
    await iniciarConexaoWhatsapp(testDb, user.id);

    // Simula o EC2 fora do ar na chamada de DELETE que desconectarWhatsapp faz durante a deleção.
    vi.stubGlobal('fetch', mockFetchOnce(500, { error: 'boom' }));

    await expect(deleteAccount(testDb, user.id, PASSWORD)).resolves.toBeUndefined();

    const [updated] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(updated.status).toBe('suspended');
    expect(updated.email).toBe(`deleted+${user.id}@laranja.site`);

    // A sessão continua 'pending' local (o UPDATE pra 'disconnected' em desconectarWhatsapp nunca
    // roda, pois a chamada de rede lançou antes) — prova que o erro foi engolido, não ignorado
    // silenciosamente antes mesmo de tentar.
    const [row] = await testDb.select().from(userWhatsappNumbers).where(eq(userWhatsappNumbers.userId, user.id));
    expect(row.status).toBe('pending');
  });
});
