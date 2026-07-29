import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { adminAudit } from './access';
import { listarAuditoria } from './audit';

describe('listarAuditoria', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lista ações mais recentes primeiro, com email do ator', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    await adminAudit(testDb, { actorUserId: admin.id, action: 'admin.user.suspend', resource: 'user-123', ip: '1.1.1.1', userAgent: 'test', result: 'success' });
    await adminAudit(testDb, { actorUserId: admin.id, action: 'admin.announcement.create', resource: 'anuncio-1', ip: '1.1.1.1', userAgent: 'test', result: 'success' });

    const { items, total } = await listarAuditoria(testDb, { limit: 10, offset: 0 });
    expect(total).toBe(2);
    expect(items[0].action).toBe('admin.announcement.create');
    expect(items[0].actorEmail).toBe(admin.email);
  });

  it('filtra por action (busca parcial)', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    await adminAudit(testDb, { actorUserId: admin.id, action: 'admin.user.suspend', resource: 'x', ip: '1.1.1.1', userAgent: 't', result: 'success' });
    await adminAudit(testDb, { actorUserId: admin.id, action: 'admin.announcement.create', resource: 'y', ip: '1.1.1.1', userAgent: 't', result: 'success' });

    const { items, total } = await listarAuditoria(testDb, { action: 'user', limit: 10, offset: 0 });
    expect(total).toBe(1);
    expect(items[0].action).toBe('admin.user.suspend');
  });

  it('filtra por actorUserId', async () => {
    const { user: admin1 } = await createUser({ role: 'admin' });
    const { user: admin2 } = await createUser({ role: 'admin' });
    await adminAudit(testDb, { actorUserId: admin1.id, action: 'a', resource: 'x', ip: '1.1.1.1', userAgent: 't', result: 'success' });
    await adminAudit(testDb, { actorUserId: admin2.id, action: 'b', resource: 'y', ip: '1.1.1.1', userAgent: 't', result: 'success' });

    const { total } = await listarAuditoria(testDb, { actorUserId: admin1.id, limit: 10, offset: 0 });
    expect(total).toBe(1);
  });

  it('pagina com limit/offset', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    for (let i = 0; i < 5; i++) {
      await adminAudit(testDb, { actorUserId: admin.id, action: `acao-${i}`, resource: 'x', ip: '1.1.1.1', userAgent: 't', result: 'success' });
    }
    const pagina1 = await listarAuditoria(testDb, { limit: 2, offset: 0 });
    const pagina2 = await listarAuditoria(testDb, { limit: 2, offset: 2 });
    expect(pagina1.items.length).toBe(2);
    expect(pagina2.items.length).toBe(2);
    expect(pagina1.items[0].id).not.toBe(pagina2.items[0].id);
  });
});
