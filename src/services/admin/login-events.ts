import { and, desc, eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { loginEvents } from '@/db/schema';

export interface RecordLoginInput {
  userId?: string | null;
  identifier?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  success: boolean;
}

export async function recordLoginEvent(db: DB, input: RecordLoginInput): Promise<void> {
  await db.insert(loginEvents).values({
    userId: input.userId ?? null,
    identifier: input.identifier ?? null,
    ip: input.ip ?? null,
    userAgent: input.userAgent ?? null,
    success: input.success,
  });
}

export interface LoginEventView {
  ip: string | null; userAgent: string | null; success: boolean; createdAt: Date;
}

export async function listarLogins(db: DB, userId: string, limit = 50): Promise<LoginEventView[]> {
  const rows = await db.select({
    ip: loginEvents.ip, userAgent: loginEvents.userAgent, success: loginEvents.success, createdAt: loginEvents.createdAt,
  }).from(loginEvents).where(eq(loginEvents.userId, userId)).orderBy(desc(loginEvents.createdAt)).limit(limit);
  return rows;
}

export interface Dispositivo {
  userAgent: string; acessos: number; primeiroAcesso: Date; ultimoAcesso: Date; ips: string[];
}

export async function listarDispositivos(db: DB, userId: string): Promise<Dispositivo[]> {
  const rows = await db.select({
    userAgent: loginEvents.userAgent,
    acessos: sql<number>`count(*)`,
    primeiroAcesso: sql<Date>`min(${loginEvents.createdAt})`,
    ultimoAcesso: sql<Date>`max(${loginEvents.createdAt})`,
    ips: sql<string[]>`array_agg(distinct ${loginEvents.ip})`,
  }).from(loginEvents)
    .where(and(eq(loginEvents.userId, userId), eq(loginEvents.success, true)))
    .groupBy(loginEvents.userAgent);
  return rows.map((r) => ({
    userAgent: r.userAgent ?? 'desconhecido',
    acessos: Number(r.acessos),
    primeiroAcesso: r.primeiroAcesso,
    ultimoAcesso: r.ultimoAcesso,
    ips: (r.ips ?? []).filter((x): x is string => !!x),
  }));
}
