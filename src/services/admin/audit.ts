import { and, desc, eq, ilike, count } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users, auditLog } from '@/db/schema';

export interface ListarAuditoriaArgs {
  actorUserId?: string;
  action?: string;
  limit: number;
  offset: number;
}

export interface AuditLogItem {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  action: string;
  resource: string | null;
  ip: string | null;
  userAgent: string | null;
  result: string;
  createdAt: Date;
}

/** Lista o log de ações administrativas, mais recente primeiro, com filtros opcionais. */
export async function listarAuditoria(db: DB, args: ListarAuditoriaArgs): Promise<{ items: AuditLogItem[]; total: number }> {
  const conds = [];
  if (args.actorUserId) conds.push(eq(auditLog.actorUserId, args.actorUserId));
  if (args.action) conds.push(ilike(auditLog.action, `%${args.action}%`));
  const where = conds.length ? and(...conds) : undefined;

  const items = await db.select({
    id: auditLog.id,
    actorUserId: auditLog.actorUserId,
    actorEmail: users.email,
    action: auditLog.action,
    resource: auditLog.resource,
    ip: auditLog.ip,
    userAgent: auditLog.userAgent,
    result: auditLog.result,
    createdAt: auditLog.createdAt,
  })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorUserId))
    .where(where)
    .orderBy(desc(auditLog.createdAt))
    .limit(args.limit).offset(args.offset);

  const [{ total }] = await db.select({ total: count() }).from(auditLog).where(where);
  return { items, total: Number(total) };
}
