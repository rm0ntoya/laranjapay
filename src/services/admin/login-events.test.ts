import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { recordLoginEvent, listarDispositivos, listarLogins } from './login-events';

describe('admin/login-events', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('recordLoginEvent grava e listarLogins retorna em ordem desc', async () => {
    const { user } = await createUser({});
    await recordLoginEvent(testDb, { userId: user.id, identifier: 'rm', ip: '1.1.1.1', userAgent: 'A', success: true });
    await recordLoginEvent(testDb, { userId: user.id, identifier: 'rm', ip: '2.2.2.2', userAgent: 'A', success: false });
    const logins = await listarLogins(testDb, user.id, 10);
    expect(logins).toHaveLength(2);
    expect(logins[0].success).toBe(false); // mais recente primeiro
  });

  it('listarDispositivos agrupa por userAgent (só sucessos) com ips e contagem', async () => {
    const { user } = await createUser({});
    await recordLoginEvent(testDb, { userId: user.id, identifier: 'rm', ip: '1.1.1.1', userAgent: 'Chrome', success: true });
    await recordLoginEvent(testDb, { userId: user.id, identifier: 'rm', ip: '1.1.1.2', userAgent: 'Chrome', success: true });
    await recordLoginEvent(testDb, { userId: user.id, identifier: 'rm', ip: '3.3.3.3', userAgent: 'Safari', success: true });
    await recordLoginEvent(testDb, { userId: user.id, identifier: 'rm', ip: '9.9.9.9', userAgent: 'Bot', success: false });
    const devs = await listarDispositivos(testDb, user.id);
    const chrome = devs.find((d) => d.userAgent === 'Chrome')!;
    expect(chrome.acessos).toBe(2);
    expect(chrome.ips.sort()).toEqual(['1.1.1.1', '1.1.1.2']);
    expect(devs.some((d) => d.userAgent === 'Bot')).toBe(false); // falha não vira dispositivo
  });
});
