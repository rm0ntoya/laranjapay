import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { users } from '@/db/schema';
import { AUTO_LOGOUT_PADRAO, getAutoLogoutPref, setAutoLogoutPref } from './auto-logout';

async function criarUser(): Promise<string> {
  const [u] = await testDb
    .insert(users)
    .values({
      email: `al-${Math.random().toString(36).slice(2)}@teste.com`,
      cpf: String(Math.floor(Math.random() * 1e11)).padStart(11, '0'),
      passwordHash: 'hash',
    })
    .returning({ id: users.id });
  return u.id;
}

describe('auto-logout', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('conta nova nasce com o comportamento antigo: 5 min, ligado', async () => {
    const pref = await getAutoLogoutPref(testDb, await criarUser());
    expect(pref).toEqual({ enabled: true, minutes: 5 });
    expect(pref).toEqual(AUTO_LOGOUT_PADRAO);
  });

  it('usuário inexistente devolve o padrão em vez de estourar', async () => {
    expect(await getAutoLogoutPref(testDb, '00000000-0000-0000-0000-000000000000'))
      .toEqual(AUTO_LOGOUT_PADRAO);
  });

  it('persiste a preferência', async () => {
    const userId = await criarUser();
    await setAutoLogoutPref(testDb, userId, { enabled: true, minutes: 240 });
    expect(await getAutoLogoutPref(testDb, userId)).toEqual({ enabled: true, minutes: 240 });

    await setAutoLogoutPref(testDb, userId, { enabled: false, minutes: 240 });
    expect(await getAutoLogoutPref(testDb, userId)).toEqual({ enabled: false, minutes: 240 });
  });

  it('rejeita minutos fora do range e não grava nada', async () => {
    const userId = await criarUser();
    for (const minutes of [4, 43201, 0, -10, 12.5]) {
      await expect(setAutoLogoutPref(testDb, userId, { enabled: true, minutes }))
        .rejects.toThrow(/tempo de inatividade/);
    }
    const [linha] = await testDb
      .select({ m: users.autoLogoutMinutes })
      .from(users)
      .where(eq(users.id, userId));
    expect(linha.m).toBe(5);
  });

  it('aceita exatamente os limites', async () => {
    const userId = await criarUser();
    await setAutoLogoutPref(testDb, userId, { enabled: true, minutes: 5 });
    expect((await getAutoLogoutPref(testDb, userId)).minutes).toBe(5);
    await setAutoLogoutPref(testDb, userId, { enabled: true, minutes: 43200 });
    expect((await getAutoLogoutPref(testDb, userId)).minutes).toBe(43200);
  });
});
