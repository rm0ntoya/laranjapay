import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users, auditLog } from '@/db/schema';
import { ForbiddenError } from '@/lib/errors';

export type AnyDb = DB | Parameters<Parameters<DB['transaction']>[0]>[0];

export async function getAdminRole(db: DB, userId: string): Promise<'user' | 'admin' | null> {
  const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return u?.role ?? null;
}

export async function assertAdmin(db: DB, userId: string): Promise<void> {
  if ((await getAdminRole(db, userId)) !== 'admin') throw new ForbiddenError();
}

export interface AdminAuditInput {
  actorUserId: string;
  action: string;
  resource?: string;
  ip?: string;
  userAgent?: string;
  result: 'success' | 'failure';
}

export async function adminAudit(db: DB, input: AdminAuditInput): Promise<void> {
  await db.insert(auditLog).values({
    actorUserId: input.actorUserId,
    action: input.action,
    resource: input.resource ?? null,
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    result: input.result,
  });
}

export interface RegistrarAuditLogInput {
  adminUserId: string;
  action: string;
  entityType?: string;
  entityId?: string;
  oldValue?: unknown;
  newValue?: unknown;
  reason?: string;
}

export async function registrarAuditLog(db: AnyDb, input: RegistrarAuditLogInput): Promise<void> {
  await db.insert(auditLog).values({
    actorUserId: input.adminUserId,
    action: input.action,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    oldValue: input.oldValue ?? null,
    newValue: input.newValue ?? null,
    reason: input.reason ?? null,
    result: 'success',
  });
}
