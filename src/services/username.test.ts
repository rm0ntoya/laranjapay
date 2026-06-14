import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { users } from '@/src/db/schema';
import { usernameDisponivel, buscarPorUsername, alterarUsername } from './username';
import { DomainError } from '@/src/lib/errors';

async function setUsername(id: string, username: string, nome = 'Fulano') {
  await testDb.update(users).set({ username, fullName: nome }).where(eq(users.id, id));
}

describe('usernameDisponivel', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });
  it('false p/ reservado e p/ já usado, true p/ livre', async () => {
    const { user } = await createUser();
    await setUsername(user.id, 'ocupado');
    expect(await usernameDisponivel(testDb, 'ultrapay')).toBe(false);
    expect(await usernameDisponivel(testDb, 'ocupado')).toBe(false);
    expect(await usernameDisponivel(testDb, 'livre_99')).toBe(true);
  });
});

describe('buscarPorUsername', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });
  it('acha approved e não vaza email/cpf', async () => {
    const { user } = await createUser({ kycStatus: 'approved' });
    await setUsername(user.id, 'achavel', 'Maria Souza');
    const r = await buscarPorUsername(testDb, '@Achavel');
    expect(r).toMatchObject({ id: user.id, username: 'achavel', nome: 'Maria Souza' });
    expect((r as unknown as Record<string, unknown>).email).toBeUndefined();
  });
  it('retorna null p/ não-aprovado ou inexistente', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await setUsername(user.id, 'pendente');
    expect(await buscarPorUsername(testDb, 'pendente')).toBeNull();
    expect(await buscarPorUsername(testDb, 'naoexiste')).toBeNull();
  });
});

describe('alterarUsername', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });
  it('troca uma vez e bloqueia a segunda', async () => {
    const { user } = await createUser();
    await setUsername(user.id, 'velho');
    await testDb.update(users).set({ usernameChanged: false }).where(eq(users.id, user.id));
    await alterarUsername(testDb, user.id, '@novo');
    const [r] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(r.username).toBe('novo');
    expect(r.usernameChanged).toBe(true);
    await expect(alterarUsername(testDb, user.id, 'outro')).rejects.toThrow(DomainError);
  });
  it('rejeita username já em uso', async () => {
    const { user: a } = await createUser();
    const { user: b } = await createUser();
    await setUsername(a.id, 'tomado');
    await setUsername(b.id, 'meu');
    await testDb.update(users).set({ usernameChanged: false }).where(eq(users.id, b.id));
    await expect(alterarUsername(testDb, b.id, 'tomado')).rejects.toThrow(DomainError);
  });
});
