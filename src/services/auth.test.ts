import { describe, it, expect, describe as d2, it as i2, expect as e2, beforeAll, beforeEach, vi } from 'vitest';
import { hashPassword, verifyPassword, signup, login, changePassword } from '@/services/auth';
import { criarAfiliado, resolverAtribuicao } from '@/services/affiliate';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { ConflictError, DomainError } from '@/lib/errors';
import { contas, users, affiliateConversions } from '@/db/schema';
import { eq } from 'drizzle-orm';

vi.mock('@/lib/email/send', () => ({
  sendWelcomeEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('password hashing', () => {
  it('hashes and verifies a correct password', async () => {
    const hash = await hashPassword('s3nh4-Forte!');
    expect(hash).not.toContain('s3nh4'); // não armazena texto puro
    expect(await verifyPassword(hash, 's3nh4-Forte!')).toBe(true);
  });
  it('rejects a wrong password', async () => {
    const hash = await hashPassword('s3nh4-Forte!');
    expect(await verifyPassword(hash, 'errada')).toBe(false);
  });
});

d2('signup', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  i2('creates user (kyc=pending) and a zero-balance conta', async () => {
    const u = await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123', username: 'kyc_user' });
    e2(u.kycStatus).toBe('pending');
    const [c] = await testDb.select().from(contas).where(eq(contas.userId, u.id));
    e2(c.saldoDisponivelCents).toBe(0);
  });

  i2('rejects invalid CPF', async () => {
    await e2(signup(testDb, { email: 'x@y.com', cpf: '111.111.111-11', password: 'Forte!123', username: 'invalid_cpf_user' }))
      .rejects.toBeInstanceOf(DomainError);
  });

  i2('rejects duplicate email or cpf', async () => {
    await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123', username: 'dup_user' });
    await e2(signup(testDb, { email: 'a@b.com', cpf: '390.533.447-05', password: 'Forte!123', username: 'dup_user2' }))
      .rejects.toBeInstanceOf(ConflictError);
  });

  i2('cria com username normalizado e bloqueia duplicado', async () => {
    const u = await signup(testDb, { email: 'a@x.com', cpf: '11144477735', password: 'senha123', username: '@NovoUser' });
    expect(u.username).toBe('novouser');
    await expect(
      signup(testDb, { email: 'b@x.com', cpf: '52998224725', password: 'senha123', username: 'novouser' }),
    ).rejects.toThrow();
  });

  i2('rejeita username inválido', async () => {
    await expect(
      signup(testDb, { email: 'c@x.com', cpf: '15350946056', password: 'senha123', username: 'ab' }),
    ).rejects.toThrow();
  });

  // Task 1.3: a resolução de atribuição roda na camada de server function (auth.functions.ts),
  // logo após `signup()`, não dentro do próprio `signup()`. Este teste simula exatamente essa
  // sequência (cria afiliado → signup → resolverAtribuicao com o referralCode do form) para
  // garantir que o cadastro vincula corretamente o afiliado quando um código é informado.
  i2('cadastro com referralCode vincula afiliado e cria conversão', async () => {
    const { user: affUser } = await (await import('@/test/factories')).createUser({});
    const aff = await criarAfiliado(testDb, { userId: affUser.id });

    const novo = await signup(testDb, { email: 'indicado@x.com', cpf: '390.533.447-05', password: 'Forte!123', username: 'indicado_user' });
    const resultado = await resolverAtribuicao(testDb, {
      newUserId: novo.id, newUserEmail: novo.email, newUserCpf: novo.cpf, manualCode: aff.code,
    });
    expect(resultado!.affiliateId).toBe(aff.id);

    const [row] = await testDb.select().from(users).where(eq(users.id, novo.id));
    expect(row.referredByAffiliateId).toBe(aff.id);

    const [conv] = await testDb.select().from(affiliateConversions).where(eq(affiliateConversions.referredUserId, novo.id));
    expect(conv.affiliateId).toBe(aff.id);
  });

  i2('dispara o welcome email best-effort após criar a conta', async () => {
    vi.clearAllMocks();
    const { sendWelcomeEmail } = await import('@/lib/email/send');
    await signup(testDb, {
      email: 'novo@teste.com', cpf: '111.444.777-35', password: 'Forte!123',
      username: 'novo_user', fullName: 'Novo Usuário',
    });
    expect(sendWelcomeEmail).toHaveBeenCalledWith('novo@teste.com', 'Novo Usuário');
  });

  i2('signup não lança mesmo se sendWelcomeEmail falhar', async () => {
    const { sendWelcomeEmail } = await import('@/lib/email/send');
    vi.mocked(sendWelcomeEmail).mockRejectedValueOnce(new Error('smtp down'));
    await expect(signup(testDb, {
      email: 'novo2@teste.com', cpf: '390.533.447-05', password: 'Forte!123',
      username: 'novo_user2', fullName: 'Novo Usuário 2',
    })).resolves.toBeDefined();
  });

  i2('signup provisiona customer Asaas best-effort (coluna preenchida com mock client)', async () => {
    const u = await signup(testDb, {
      email: 'asaas-signup@x.com', cpf: '52998224725', password: 'senha-forte-123',
      username: 'asaassignup', fullName: 'Novo Usuário',
    });
    const [row] = await testDb.select({ asaasCustomerId: users.asaasCustomerId }).from(users).where(eq(users.id, u.id));
    expect(row.asaasCustomerId).toMatch(/^cus_/);
  });
});

d2('login', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  i2('returns the user on correct credentials', async () => {
    await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123', username: 'login_user' });
    const u = await login(testDb, 'a@b.com', 'Forte!123');
    e2(u?.email).toBe('a@b.com');
  });
  i2('returns null on wrong password or unknown email', async () => {
    await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123', username: 'login_user2' });
    e2(await login(testDb, 'a@b.com', 'errada')).toBeNull();
    e2(await login(testDb, 'nao@existe.com', 'qualquer')).toBeNull();
  });

  i2('returns the user when logging in by username', async () => {
    await signup(testDb, { email: 'u@b.com', cpf: '390.533.447-05', password: 'Forte!123', username: 'login_by_user' });
    const u = await login(testDb, 'login_by_user', 'Forte!123');
    e2(u?.email).toBe('u@b.com');
  });

  i2('returns the user when logging in by @username', async () => {
    await signup(testDb, { email: 'v@b.com', cpf: '111.444.777-35', password: 'Forte!123', username: 'login_by_atuser' });
    const u = await login(testDb, '@login_by_atuser', 'Forte!123');
    e2(u?.email).toBe('v@b.com');
  });

  i2('returns null on wrong password when logging in by username', async () => {
    await signup(testDb, { email: 'w@b.com', cpf: '676.766.040-01', password: 'Forte!123', username: 'login_by_user2' });
    e2(await login(testDb, 'login_by_user2', 'errada')).toBeNull();
  });

  i2('returns null for unknown username', async () => {
    e2(await login(testDb, 'nao_existe_user', 'qualquer')).toBeNull();
  });

  it('login rejeita usuário suspenso mesmo com senha correta', async () => {
    const hash = await hashPassword('senha12345');
    const [u] = await testDb.insert(users).values({ email: 'sus@test.com', cpf: '98765432100', passwordHash: hash, status: 'suspended', kycStatus: 'approved' }).returning();
    await testDb.insert(contas).values({ userId: u.id });
    expect(await login(testDb, 'sus@test.com', 'senha12345')).toBeNull();
  });
});

describe('changePassword', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('updates the password hash when the current password is correct', async () => {
    const u = await signup(testDb, { email: 'cp1@b.com', cpf: '529.982.247-25', password: 'SenhaAtual1!', username: 'cp1_user' });
    await changePassword(testDb, u.id, 'SenhaAtual1!', 'SenhaNova2!');

    const [row] = await testDb.select().from(users).where(eq(users.id, u.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaNova2!')).toBe(true);
    expect(await verifyPassword(row.passwordHash, 'SenhaAtual1!')).toBe(false);
  });

  it('rejects with DomainError when the current password is wrong', async () => {
    const u = await signup(testDb, { email: 'cp2@b.com', cpf: '390.533.447-05', password: 'SenhaAtual1!', username: 'cp2_user' });

    await expect(changePassword(testDb, u.id, 'errada', 'SenhaNova2!'))
      .rejects.toBeInstanceOf(DomainError);

    const [row] = await testDb.select().from(users).where(eq(users.id, u.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaAtual1!')).toBe(true);
  });

  it('rejects with DomainError when the new password is too short', async () => {
    const u = await signup(testDb, { email: 'cp3@b.com', cpf: '111.444.777-35', password: 'SenhaAtual1!', username: 'cp3_user' });

    await expect(changePassword(testDb, u.id, 'SenhaAtual1!', 'short'))
      .rejects.toBeInstanceOf(DomainError);

    const [row] = await testDb.select().from(users).where(eq(users.id, u.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaAtual1!')).toBe(true);
  });

  it('rejects with DomainError when the new password equals the current one', async () => {
    const u = await signup(testDb, { email: 'cp4@b.com', cpf: '676.766.040-01', password: 'SenhaAtual1!', username: 'cp4_user' });

    await expect(changePassword(testDb, u.id, 'SenhaAtual1!', 'SenhaAtual1!'))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('rejects with DomainError when the user does not exist', async () => {
    await expect(changePassword(testDb, '00000000-0000-0000-0000-000000000000', 'qualquer', 'SenhaNova2!'))
      .rejects.toBeInstanceOf(DomainError);
  });
});
