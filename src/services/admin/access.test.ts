import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { auditLog } from '@/db/schema';
import { getAdminRole, assertAdmin, adminAudit, registrarAuditLog } from './access';
import { ForbiddenError } from '@/lib/errors';

describe('admin/access', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('getAdminRole retorna o role do usuário', async () => {
    const { user } = await createUser({ role: 'admin' });
    expect(await getAdminRole(testDb, user.id)).toBe('admin');
  });

  it('assertAdmin passa para admin e lança ForbiddenError para user comum', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: comum } = await createUser({ role: 'user' });
    await expect(assertAdmin(testDb, admin.id)).resolves.toBeUndefined();
    await expect(assertAdmin(testDb, comum.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('adminAudit grava uma linha em auditLog', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    await adminAudit(testDb, {
      actorUserId: admin.id, action: 'admin.metrics.view', resource: 'metrics',
      ip: '1.2.3.4', userAgent: 'jest', result: 'success',
    });
    const rows = await testDb.select().from(auditLog).where(eq(auditLog.actorUserId, admin.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].action).toBe('admin.metrics.view');
    expect(rows[0].ip).toBe('1.2.3.4');
  });

  it('registrarAuditLog grava old/new value e motivo, lidos de volta do DB', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    await registrarAuditLog(testDb, {
      adminUserId: admin.id,
      action: 'affiliate.commission.override',
      entityType: 'affiliate_commission',
      entityId: 'comm-123',
      oldValue: { percent: 10 },
      newValue: { percent: 15 },
      reason: 'ajuste manual aprovado pelo financeiro',
    });
    const rows = await testDb.select().from(auditLog).where(eq(auditLog.actorUserId, admin.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].action).toBe('affiliate.commission.override');
    expect(rows[0].entityType).toBe('affiliate_commission');
    expect(rows[0].entityId).toBe('comm-123');
    expect(rows[0].oldValue).toEqual({ percent: 10 });
    expect(rows[0].newValue).toEqual({ percent: 15 });
    expect(rows[0].reason).toBe('ajuste manual aprovado pelo financeiro');
    expect(rows[0].result).toBe('success');
  });
});
