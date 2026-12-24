import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { tryClaimUserDictQuota, getUserDictQuotaUsedToday, DICT_USER_DAILY_LIMIT } from '@/services/dict-user-quota';

describe('tryClaimUserDictQuota', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('permite a primeira consulta do dia e conta 1', async () => {
    const ok = await tryClaimUserDictQuota(testDb, 'user-1');
    expect(ok).toBe(true);
    expect(await getUserDictQuotaUsedToday(testDb, 'user-1')).toBe(1);
  });

  it('conta múltiplas chamadas do mesmo usuário no mesmo dia', async () => {
    for (let i = 0; i < 5; i++) await tryClaimUserDictQuota(testDb, 'user-2');
    expect(await getUserDictQuotaUsedToday(testDb, 'user-2')).toBe(5);
  });

  it('bloqueia depois do limite diário', async () => {
    for (let i = 0; i < DICT_USER_DAILY_LIMIT; i++) {
      expect(await tryClaimUserDictQuota(testDb, 'user-3')).toBe(true);
    }
    expect(await tryClaimUserDictQuota(testDb, 'user-3')).toBe(false);
    expect(await getUserDictQuotaUsedToday(testDb, 'user-3')).toBe(DICT_USER_DAILY_LIMIT);
  });

  it('usuários diferentes têm contadores independentes', async () => {
    for (let i = 0; i < DICT_USER_DAILY_LIMIT; i++) await tryClaimUserDictQuota(testDb, 'user-a');
    expect(await tryClaimUserDictQuota(testDb, 'user-a')).toBe(false);
    expect(await tryClaimUserDictQuota(testDb, 'user-b')).toBe(true);
  });
});
