import { describe, it, expect, describe as d2, it as i2, expect as e2, beforeAll, beforeEach } from 'vitest';
import { hashPassword, verifyPassword, signup, login, changePassword } from '@/src/services/auth';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { ConflictError, DomainError } from '@/src/lib/errors';
import { contas, users } from '@/src/db/schema';
import { eq } from 'drizzle-orm';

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
    const u = await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123' });
    e2(u.kycStatus).toBe('pending');
    const [c] = await testDb.select().from(contas).where(eq(contas.userId, u.id));
    e2(c.saldoDisponivelCents).toBe(0);
  });

  i2('rejects invalid CPF', async () => {
    await e2(signup(testDb, { email: 'x@y.com', cpf: '111.111.111-11', password: 'Forte!123' }))
      .rejects.toBeInstanceOf(DomainError);
  });

  i2('rejects duplicate email or cpf', async () => {
    await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123' });
    await e2(signup(testDb, { email: 'a@b.com', cpf: '390.533.447-05', password: 'Forte!123' }))
      .rejects.toBeInstanceOf(ConflictError);
  });
});

d2('login', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  i2('returns the user on correct credentials', async () => {
    await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123' });
    const u = await login(testDb, 'a@b.com', 'Forte!123');
    e2(u?.email).toBe('a@b.com');
  });
  i2('returns null on wrong password or unknown email', async () => {
    await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123' });
    e2(await login(testDb, 'a@b.com', 'errada')).toBeNull();
    e2(await login(testDb, 'nao@existe.com', 'qualquer')).toBeNull();
  });
});

describe('changePassword', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('updates the password hash when the current password is correct', async () => {
    const u = await signup(testDb, { email: 'cp1@b.com', cpf: '529.982.247-25', password: 'SenhaAtual1!' });
    await changePassword(testDb, u.id, 'SenhaAtual1!', 'SenhaNova2!');

    const [row] = await testDb.select().from(users).where(eq(users.id, u.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaNova2!')).toBe(true);
    expect(await verifyPassword(row.passwordHash, 'SenhaAtual1!')).toBe(false);
  });

  it('rejects with DomainError when the current password is wrong', async () => {
    const u = await signup(testDb, { email: 'cp2@b.com', cpf: '390.533.447-05', password: 'SenhaAtual1!' });

    await expect(changePassword(testDb, u.id, 'errada', 'SenhaNova2!'))
      .rejects.toBeInstanceOf(DomainError);

    const [row] = await testDb.select().from(users).where(eq(users.id, u.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaAtual1!')).toBe(true);
  });

  it('rejects with DomainError when the new password is too short', async () => {
    const u = await signup(testDb, { email: 'cp3@b.com', cpf: '111.444.777-35', password: 'SenhaAtual1!' });

    await expect(changePassword(testDb, u.id, 'SenhaAtual1!', 'short'))
      .rejects.toBeInstanceOf(DomainError);

    const [row] = await testDb.select().from(users).where(eq(users.id, u.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaAtual1!')).toBe(true);
  });

  it('rejects with DomainError when the new password equals the current one', async () => {
    const u = await signup(testDb, { email: 'cp4@b.com', cpf: '676.766.040-01', password: 'SenhaAtual1!' });

    await expect(changePassword(testDb, u.id, 'SenhaAtual1!', 'SenhaAtual1!'))
      .rejects.toBeInstanceOf(DomainError);
  });

  it('rejects with DomainError when the user does not exist', async () => {
    await expect(changePassword(testDb, '00000000-0000-0000-0000-000000000000', 'qualquer', 'SenhaNova2!'))
      .rejects.toBeInstanceOf(DomainError);
  });
});
