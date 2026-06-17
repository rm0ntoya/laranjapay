# Dossiê de Usuários — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps usam checkbox (`- [ ]`).

**Goal:** Rastrear eventos de login e dar ao admin gestão de usuários + export de dossiê (PDF+JSON).

**Architecture:** Tabela `login_events` (append-only) preenchida no `loginFn`; services de usuários (lista/detalhe/ações/dossiê) gated por `adminMiddleware` e auditados; PDF gerado no cliente (jsPDF).

**Tech Stack:** TanStack Start, Drizzle+Postgres, jsPDF, recharts, Vitest. Branch `frontend-tanstack-migration`.

**Spec:** `docs/superpowers/specs/2026-06-16-admin-dossie-usuarios-design.md`

---

## Convenções (ler)
- Centavos sempre. Server fn admin: `.middleware([adminMiddleware])` (de `@/lib/api/admin.functions`), handler com `context.adminUserId/ip/userAgent`. Auditar com `adminAudit`.
- Testes: `testDb`, `ensureMigrated`, `truncateAll`, `createUser` (factory aceita `role`,`status`,`kycStatus`,`saldo`,`dailyLimit`). Rodar: `npx vitest run <arquivo>`.
- Após schema: `npx drizzle-kit generate`.

## File Structure
**Criar:** `src/db/schema/login-events.ts`; `src/services/admin/login-events.ts`(+test); `src/services/admin/usuarios.ts`(+test); `src/lib/api/admin-usuarios.functions.ts`; `src/lib/admin/dossie-pdf.ts`; `src/routes/admin.usuarios.tsx`; `src/routes/admin.usuarios.$userId.tsx`.
**Modificar:** `src/db/schema/index.ts`; `src/services/auth.ts` (bloquear suspenso); `src/lib/api/auth.functions.ts` (registrar login); `src/components/admin/AdminShell.tsx` (habilitar Usuários); `migrations/`.

---

## Task 1: Schema login_events + migration

**Files:** Create `src/db/schema/login-events.ts`; Modify `src/db/schema/index.ts`.

- [ ] **Step 1: Criar schema**

`src/db/schema/login-events.ts`:
```ts
import { pgTable, uuid, text, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';

export const loginEvents = pgTable('login_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id),
  identifier: text('identifier'),
  ip: text('ip'),
  userAgent: text('user_agent'),
  success: boolean('success').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('login_events_user_idx').on(t.userId, t.createdAt),
  byCreated: index('login_events_created_idx').on(t.createdAt),
}));

export type LoginEvent = typeof loginEvents.$inferSelect;
```

- [ ] **Step 2: Exportar no índice**

Em `src/db/schema/index.ts`, adicionar: `export * from './login-events';`

- [ ] **Step 3: Gerar migration**

Run: `npx drizzle-kit generate`
Expected: cria `CREATE TABLE "login_events"` + índices. Aditivo.

- [ ] **Step 4: Migration roda nos testes**

Run: `npx vitest run src/test/db.smoke.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/db/schema/login-events.ts src/db/schema/index.ts migrations/
git commit -m "feat(admin): schema login_events"
```

---

## Task 2: Service login-events (record + dispositivos + logins)

**Files:** Create `src/services/admin/login-events.ts` + `.test.ts`.

- [ ] **Step 1: Teste**

`src/services/admin/login-events.test.ts`:
```ts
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
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/admin/login-events.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

`src/services/admin/login-events.ts`:
```ts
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
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/admin/login-events.test.ts` → 2 PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/admin/login-events.ts src/services/admin/login-events.test.ts
git commit -m "feat(admin): service login-events (record, dispositivos, logins)"
```

---

## Task 3: Bloquear suspenso no login + registrar evento

**Files:** Modify `src/services/auth.ts`; Modify `src/lib/api/auth.functions.ts`; Modify `src/services/auth.test.ts`.

- [ ] **Step 1: Teste — suspenso não loga**

Em `src/services/auth.test.ts`, adicionar (ajuste imports conforme o arquivo):
```ts
it('login rejeita usuário suspenso mesmo com senha correta', async () => {
  const { login, hashPassword } = await import('@/services/auth');
  const { users, contas } = await import('@/db/schema');
  const hash = await hashPassword('senha12345');
  const [u] = await testDb.insert(users).values({ email: 'sus@test.com', cpf: '98765432100', passwordHash: hash, status: 'suspended', kycStatus: 'approved' }).returning();
  await testDb.insert(contas).values({ userId: u.id });
  expect(await login(testDb, 'sus@test.com', 'senha12345')).toBeNull();
});
```
(Se o arquivo já importa `testDb`/`login`/etc. no topo, use os existentes em vez do `await import`.)

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/auth.test.ts -t "suspenso"` → FAIL (hoje retorna o usuário).

- [ ] **Step 3: Bloquear suspenso em login()**

Em `src/services/auth.ts`, na função `login`, trocar o final:
```ts
  const ok = await verifyPassword(u.passwordHash, password);
  if (!ok) return null;
  if (u.status === 'suspended') return null; // conta suspensa: trata como credencial inválida
  return u;
```

- [ ] **Step 4: Registrar evento no loginFn**

Em `src/lib/api/auth.functions.ts`, no `loginFn`, capturar `user-agent` e registrar evento após o `login()`. Substituir o trecho final do handler por:
```ts
    const headers = getRequestHeaders();
    const ip = clientIpFrom(headers);
    const userAgent = String((headers as Record<string, string | undefined>)['user-agent'] ?? '');
    if (!checkRateLimit(`login:${ip}`, { limit: 10, windowMs: 60_000 })) {
      throw new DomainError("muitas tentativas, tente novamente em instantes", "RATE_LIMITED");
    }

    const { getDb } = await import("@/lib/server/db.server");
    const { login } = await import("@/services/auth");
    const { setSession } = await import("@/lib/session");
    const { recordLoginEvent } = await import("@/services/admin/login-events");
    const db = getDb();
    const u = await login(db, data.identifier, data.password);
    await recordLoginEvent(db, { userId: u?.id ?? null, identifier: data.identifier, ip, userAgent, success: !!u });
    if (!u) return { ok: false as const };
    await setSession(u.id);
    return { ok: true as const, userId: u.id };
```
NOTA: `getRequestHeaders` já é importado no `loginFn` (a chamada atual usa `clientIpFrom(getRequestHeaders())`). Reorganize para chamar `getRequestHeaders()` uma vez e reaproveitar. Não duplicar imports.

- [ ] **Step 5: Rodar testes**

Run: `npx vitest run src/services/auth.test.ts` → todos PASS.
Run: `npx tsc --noEmit 2>&1 | grep -E "auth.ts|auth.functions" | grep "error TS"` → vazio.

- [ ] **Step 6: Commit**

```bash
git add src/services/auth.ts src/services/auth.test.ts src/lib/api/auth.functions.ts
git commit -m "feat(admin): bloqueia login de suspenso + registra login_events"
```

---

## Task 4: Service usuarios — listar + detalhe

**Files:** Create `src/services/admin/usuarios.ts` + `.test.ts`.

- [ ] **Step 1: Teste**

`src/services/admin/usuarios.test.ts`:
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { listarUsuarios, detalheUsuario } from './usuarios';

describe('admin/usuarios listar+detalhe', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('listarUsuarios busca por email e pagina', async () => {
    const { user } = await createUser({ saldo: 5000 });
    await testDb.update(users).set({ email: 'alvo@test.com', fullName: 'Fulano', username: 'fulano' }).where(eq(users.id, user.id));
    await createUser({});
    const res = await listarUsuarios(testDb, { q: 'alvo@test.com', limit: 10, offset: 0 });
    expect(res.total).toBe(1);
    expect(res.items[0].email).toBe('alvo@test.com');
    expect(res.items[0].saldoDisponivelCents).toBe(5000);
  });

  it('detalheUsuario retorna cadastro + saldo', async () => {
    const { user } = await createUser({ saldo: 12345, dailyLimit: 700000 });
    const d = await detalheUsuario(testDb, user.id);
    expect(d).not.toBeNull();
    expect(d!.saldoDisponivelCents).toBe(12345);
    expect(d!.dailyLimitCents).toBe(700000);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** → FAIL.

- [ ] **Step 3: Implementar (listar+detalhe)**

`src/services/admin/usuarios.ts`:
```ts
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users, contas, kycSessions } from '@/db/schema';

export interface ListarUsuariosArgs {
  q?: string; status?: 'active' | 'suspended'; kyc?: 'pending' | 'in_review' | 'approved' | 'rejected';
  limit?: number; offset?: number;
}
export interface UsuarioListItem {
  id: string; fullName: string | null; email: string; username: string | null; cpf: string;
  status: string; kycStatus: string; saldoDisponivelCents: number; createdAt: Date;
}

export async function listarUsuarios(db: DB, args: ListarUsuariosArgs): Promise<{ items: UsuarioListItem[]; total: number }> {
  const limit = Math.min(Math.max(args.limit ?? 20, 1), 100);
  const offset = Math.max(args.offset ?? 0, 0);
  const conds = [];
  if (args.q) {
    const like = `%${args.q}%`;
    conds.push(or(ilike(users.email, like), ilike(users.username, like), ilike(users.fullName, like), eq(users.cpf, args.q.replace(/\D/g, ''))));
  }
  if (args.status) conds.push(eq(users.status, args.status));
  if (args.kyc) conds.push(eq(users.kycStatus, args.kyc));
  const where = conds.length ? and(...conds) : undefined;

  const items = await db.select({
    id: users.id, fullName: users.fullName, email: users.email, username: users.username, cpf: users.cpf,
    status: users.status, kycStatus: users.kycStatus, saldoDisponivelCents: contas.saldoDisponivelCents, createdAt: users.createdAt,
  }).from(users).leftJoin(contas, eq(contas.userId, users.id)).where(where)
    .orderBy(desc(users.createdAt)).limit(limit).offset(offset);

  const [{ total }] = await db.select({ total: sql<number>`count(*)` }).from(users).where(where);
  return { items: items.map((i) => ({ ...i, saldoDisponivelCents: Number(i.saldoDisponivelCents ?? 0) })), total: Number(total) };
}

export interface UsuarioDetalhe extends UsuarioListItem {
  saldoALiberarCents: number; dailyLimitCents: number;
  kyc: { status: string; updatedAt: Date | null } | null;
}

export async function detalheUsuario(db: DB, userId: string): Promise<UsuarioDetalhe | null> {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) return null;
  const [c] = await db.select().from(contas).where(eq(contas.userId, userId));
  const [k] = await db.select().from(kycSessions).where(eq(kycSessions.userId, userId));
  return {
    id: u.id, fullName: u.fullName, email: u.email, username: u.username, cpf: u.cpf,
    status: u.status, kycStatus: u.kycStatus, createdAt: u.createdAt,
    saldoDisponivelCents: Number(c?.saldoDisponivelCents ?? 0),
    saldoALiberarCents: Number(c?.saldoALiberarCents ?? 0),
    dailyLimitCents: Number(c?.dailyLimitCents ?? 0),
    kyc: k ? { status: k.diditStatus, updatedAt: k.updatedAt } : null,
  };
}
```

- [ ] **Step 4: Rodar e ver passar** → 2 PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/admin/usuarios.ts src/services/admin/usuarios.test.ts
git commit -m "feat(admin): service usuarios (listar + detalhe)"
```

---

## Task 5: Service usuarios — ações (suspender/reativar/limite/KYC)

**Files:** Modify `src/services/admin/usuarios.ts` + `.test.ts`.

- [ ] **Step 1: Teste (adicionar ao mesmo arquivo)**

```ts
import { suspenderUsuario, reativarUsuario, ajustarLimiteDiario, revisarKyc } from './usuarios';
import { DomainError } from '@/lib/errors';

describe('admin/usuarios ações', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('suspende e reativa', async () => {
    const { user } = await createUser({});
    await suspenderUsuario(testDb, user.id);
    let [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.status).toBe('suspended');
    await reativarUsuario(testDb, user.id);
    [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.status).toBe('active');
  });

  it('ajustarLimiteDiario valida >= 0', async () => {
    const { user } = await createUser({});
    await ajustarLimiteDiario(testDb, user.id, 999999);
    const { detalheUsuario } = await import('./usuarios');
    expect((await detalheUsuario(testDb, user.id))!.dailyLimitCents).toBe(999999);
    await expect(ajustarLimiteDiario(testDb, user.id, -1)).rejects.toBeInstanceOf(DomainError);
  });

  it('revisarKyc força o status', async () => {
    const { user } = await createUser({ kycStatus: 'in_review' });
    await revisarKyc(testDb, user.id, 'approved');
    const [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.kycStatus).toBe('approved');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** → FAIL.

- [ ] **Step 3: Implementar (adicionar a usuarios.ts)**

```ts
import { DomainError } from '@/lib/errors';

export async function suspenderUsuario(db: DB, userId: string): Promise<void> {
  await db.update(users).set({ status: 'suspended' }).where(eq(users.id, userId));
}
export async function reativarUsuario(db: DB, userId: string): Promise<void> {
  await db.update(users).set({ status: 'active' }).where(eq(users.id, userId));
}
export async function ajustarLimiteDiario(db: DB, userId: string, cents: number): Promise<void> {
  if (!Number.isInteger(cents) || cents < 0) throw new DomainError('limite inválido', 'INVALID_LIMIT');
  await db.update(contas).set({ dailyLimitCents: cents, updatedAt: new Date() }).where(eq(contas.userId, userId));
}
export async function revisarKyc(db: DB, userId: string, decisao: 'approved' | 'rejected'): Promise<void> {
  await db.update(users).set({ kycStatus: decisao }).where(eq(users.id, userId));
}
```
(Adicionar o import de `DomainError` no topo se ainda não houver.)

- [ ] **Step 4: Rodar e ver passar** → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/admin/usuarios.ts src/services/admin/usuarios.test.ts
git commit -m "feat(admin): acoes de usuario (suspender, limite, kyc)"
```

---

## Task 6: Service usuarios — montarDossie

**Files:** Modify `src/services/admin/usuarios.ts` + `.test.ts`.

- [ ] **Step 1: Teste**

```ts
import { montarDossie } from './usuarios';

it('montarDossie reúne cadastro, dispositivos, logins e transações', async () => {
  const { user } = await createUser({ saldo: 10000 });
  const { recordLoginEvent } = await import('./login-events');
  await recordLoginEvent(testDb, { userId: user.id, identifier: 'x', ip: '1.1.1.1', userAgent: 'Chrome', success: true });
  const d = await montarDossie(testDb, user.id);
  expect(d).not.toBeNull();
  expect(d!.cadastro.id).toBe(user.id);
  expect(d!.dispositivos.length).toBe(1);
  expect(d!.logins.length).toBe(1);
  expect(Array.isArray(d!.transacoes)).toBe(true);
  expect(typeof d!.geradoEm).toBe('string');
});
```

- [ ] **Step 2: Rodar e ver falhar** → FAIL.

- [ ] **Step 3: Implementar**

Adicionar a `usuarios.ts`:
```ts
import { listarDispositivos, listarLogins } from './login-events';
import { listarTransacoes } from '@/services/extrato';

export interface Dossie {
  cadastro: UsuarioDetalhe;
  dispositivos: Awaited<ReturnType<typeof listarDispositivos>>;
  logins: Awaited<ReturnType<typeof listarLogins>>;
  transacoes: Awaited<ReturnType<typeof listarTransacoes>>['items'];
  geradoEm: string;
}

export async function montarDossie(db: DB, userId: string): Promise<Dossie | null> {
  const cadastro = await detalheUsuario(db, userId);
  if (!cadastro) return null;
  const [dispositivos, logins, tx] = await Promise.all([
    listarDispositivos(db, userId),
    listarLogins(db, userId, 100),
    listarTransacoes(db, userId, { limit: 100, offset: 0 }),
  ]);
  return { cadastro, dispositivos, logins, transacoes: tx.items, geradoEm: new Date().toISOString() };
}
```
Conferir a assinatura real de `listarTransacoes` (em `src/services/extrato.ts`): `listarTransacoes(db, userId, filtros)` retornando `{ items, ... }`. Ajustar se o nome do campo divergir.

- [ ] **Step 4: Rodar e ver passar** → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/admin/usuarios.ts src/services/admin/usuarios.test.ts
git commit -m "feat(admin): montarDossie (cadastro+dispositivos+logins+transacoes)"
```

---

## Task 7: Server fns admin-usuarios

**Files:** Create `src/lib/api/admin-usuarios.functions.ts`.

- [ ] **Step 1: Implementar (todas com adminMiddleware + auditoria nas ações)**

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const uid = z.object({ userId: z.string().uuid() });

export const listarUsuariosFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({
    q: z.string().max(120).optional(),
    status: z.enum(['active', 'suspended']).optional(),
    kyc: z.enum(['pending', 'in_review', 'approved', 'rejected']).optional(),
    limit: z.number().int().optional(), offset: z.number().int().optional(),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarUsuarios } = await import('@/services/admin/usuarios');
    return listarUsuarios(getDb(), data);
  });

export const detalheUsuarioFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware]).inputValidator(uid)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { detalheUsuario } = await import('@/services/admin/usuarios');
    return detalheUsuario(getDb(), data.userId);
  });

async function audit(context: { adminUserId: string; ip: string; userAgent: string }, action: string, userId: string) {
  const { getDb } = await import('@/lib/server/db.server');
  const { adminAudit } = await import('@/services/admin/access');
  await adminAudit(getDb(), { actorUserId: context.adminUserId, action, resource: userId, ip: context.ip, userAgent: context.userAgent, result: 'success' });
}

export const suspenderUsuarioFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware]).inputValidator(uid)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { suspenderUsuario } = await import('@/services/admin/usuarios');
    await suspenderUsuario(getDb(), data.userId);
    await audit(context, 'admin.user.suspend', data.userId);
    return { ok: true as const };
  });

export const reativarUsuarioFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware]).inputValidator(uid)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { reativarUsuario } = await import('@/services/admin/usuarios');
    await reativarUsuario(getDb(), data.userId);
    await audit(context, 'admin.user.reactivate', data.userId);
    return { ok: true as const };
  });

export const ajustarLimiteFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware]).inputValidator(z.object({ userId: z.string().uuid(), cents: z.number().int().min(0) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { ajustarLimiteDiario } = await import('@/services/admin/usuarios');
    await ajustarLimiteDiario(getDb(), data.userId, data.cents);
    await audit(context, 'admin.user.limit', data.userId);
    return { ok: true as const };
  });

export const revisarKycFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware]).inputValidator(z.object({ userId: z.string().uuid(), decisao: z.enum(['approved', 'rejected']) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { revisarKyc } = await import('@/services/admin/usuarios');
    await revisarKyc(getDb(), data.userId, data.decisao);
    await audit(context, 'admin.user.kyc', data.userId);
    return { ok: true as const };
  });

export const montarDossieFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware]).inputValidator(uid)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { montarDossie } = await import('@/services/admin/usuarios');
    const dossie = await montarDossie(getDb(), data.userId);
    await audit(context, 'admin.user.dossie', data.userId);
    return dossie;
  });
```

- [ ] **Step 2: Tipos**

Run: `npx tsc --noEmit 2>&1 | grep "admin-usuarios" | grep "error TS"` → vazio.

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/admin-usuarios.functions.ts
git commit -m "feat(admin): server fns de usuarios (listar/detalhe/acoes/dossie)"
```

---

## Task 8: Dossiê PDF (cliente)

**Files:** Create `src/lib/admin/dossie-pdf.ts`.

- [ ] **Step 1: Implementar**

```ts
import { jsPDF } from 'jspdf';
import type { Dossie } from '@/services/admin/usuarios';

const brl = (cents: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
const dt = (d: string | Date) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(d));

export function dossiePdf(dossie: Dossie): void {
  const doc = new jsPDF();
  let y = 16;
  const line = (txt: string, size = 10, bold = false) => {
    doc.setFontSize(size); doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(txt, 14, y); y += size * 0.6;
    if (y > 280) { doc.addPage(); y = 16; }
  };
  const c = dossie.cadastro;
  line('Dossiê do Usuário — UltraPay', 16, true); y += 2;
  line(`Gerado em ${dt(dossie.geradoEm)}`, 9); y += 2;
  line('Cadastro', 12, true);
  line(`Nome: ${c.fullName ?? '—'}  |  Usuário: ${c.username ?? '—'}`);
  line(`Email: ${c.email}  |  CPF: ${c.cpf}`);
  line(`Status: ${c.status}  |  KYC: ${c.kycStatus}`);
  line(`Saldo: ${brl(c.saldoDisponivelCents)}  |  A liberar: ${brl(c.saldoALiberarCents)}  |  Limite diário: ${brl(c.dailyLimitCents)}`);
  y += 2; line('Dispositivos', 12, true);
  if (dossie.dispositivos.length === 0) line('—');
  dossie.dispositivos.forEach((d) => line(`${d.userAgent} — ${d.acessos} acesso(s), últ. ${dt(d.ultimoAcesso)} — IPs: ${d.ips.join(', ')}`, 9));
  y += 2; line('Logins recentes', 12, true);
  dossie.logins.slice(0, 30).forEach((l) => line(`${dt(l.createdAt)} — ${l.success ? 'OK' : 'FALHA'} — ${l.ip ?? '—'}`, 9));
  y += 2; line('Transações', 12, true);
  dossie.transacoes.slice(0, 50).forEach((t: { createdAt?: string | Date; tipo?: string; valor?: number; status?: string }) =>
    line(`${t.createdAt ? dt(t.createdAt) : '—'} — ${t.tipo ?? '—'} — ${typeof t.valor === 'number' ? brl(Math.round(t.valor * 100)) : '—'} — ${t.status ?? '—'}`, 9));
  doc.save(`dossie-${c.username ?? c.id}.pdf`);
}
```
Conferir o shape real dos itens de `transacoes` (do retorno de `listarTransacoes`) e ajustar os campos (`tipo`/`valor`/`status`/`createdAt`) ao que o adapter `toTxView` produz. Manter defensivo (`?.`).

- [ ] **Step 2: Tipos**

Run: `npx tsc --noEmit 2>&1 | grep "dossie-pdf" | grep "error TS"` → vazio.

- [ ] **Step 3: Commit**

```bash
git add src/lib/admin/dossie-pdf.ts
git commit -m "feat(admin): geracao de dossie em PDF (cliente)"
```

---

## Task 9: UI — lista de usuários + nav

**Files:** Create `src/routes/admin.usuarios.tsx`; Modify `src/components/admin/AdminShell.tsx`.

- [ ] **Step 1: Habilitar nav "Usuários"**

Em `src/components/admin/AdminShell.tsx`, no array `NAV`, trocar a linha de Usuários para:
`{ to: '/admin/usuarios', label: 'Usuários', icon: Users, enabled: true },`

- [ ] **Step 2: Rota lista**

`src/routes/admin.usuarios.tsx`:
```tsx
import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { listarUsuariosFn } from '@/lib/api/admin-usuarios.functions';

export const Route = createFileRoute('/admin/usuarios')({
  head: () => ({ meta: [{ title: 'Admin — Usuários' }] }),
  component: Usuarios,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);

function Usuarios() {
  const [q, setQ] = useState('');
  const { data } = useQuery({ queryKey: ['admin-usuarios', q], queryFn: () => listarUsuariosFn({ data: { q: q || undefined, limit: 30, offset: 0 } }) });
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold text-foreground">Usuários</h1>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, email, usuário ou CPF..." className="w-full rounded-xl border border-border bg-background py-2.5 pl-10 pr-3 text-sm" />
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-muted-foreground">
            <tr><th className="p-3">Usuário</th><th className="p-3">Status</th><th className="p-3">KYC</th><th className="p-3 text-right">Saldo</th><th className="p-3"></th></tr>
          </thead>
          <tbody>
            {(data?.items ?? []).map((u) => (
              <tr key={u.id} className="border-b border-border/50">
                <td className="p-3"><p className="font-medium text-foreground">{u.fullName ?? u.username ?? u.email}</p><p className="text-xs text-muted-foreground">{u.email}</p></td>
                <td className="p-3"><span className={u.status === 'active' ? 'text-emerald-600' : 'text-destructive'}>{u.status}</span></td>
                <td className="p-3 text-muted-foreground">{u.kycStatus}</td>
                <td className="p-3 text-right font-medium">{brl(u.saldoDisponivelCents)}</td>
                <td className="p-3 text-right"><Link to="/admin/usuarios/$userId" params={{ userId: u.id }} className="text-ultra-blue hover:underline">Abrir</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
        {data && data.items.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Nenhum usuário.</p>}
      </div>
      {data && <p className="text-xs text-muted-foreground">{data.total} usuário(s)</p>}
    </div>
  );
}
```

- [ ] **Step 3: Build (regenera routeTree)**

Run: `npx vite build 2>&1 | grep -iE "error|✓ built" | tail -3` → `✓ built`.

- [ ] **Step 4: Commit**

```bash
git add src/routes/admin.usuarios.tsx src/components/admin/AdminShell.tsx src/routeTree.gen.ts
git commit -m "feat(admin): UI lista de usuarios + nav"
```

---

## Task 10: UI — detalhe do usuário + ações + export

**Files:** Create `src/routes/admin.usuarios.$userId.tsx`.

- [ ] **Step 1: Rota detalhe**

`src/routes/admin.usuarios.$userId.tsx`:
```tsx
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  detalheUsuarioFn, suspenderUsuarioFn, reativarUsuarioFn, ajustarLimiteFn, revisarKycFn, montarDossieFn,
} from '@/lib/api/admin-usuarios.functions';
import { dossiePdf } from '@/lib/admin/dossie-pdf';

export const Route = createFileRoute('/admin/usuarios/$userId')({
  head: () => ({ meta: [{ title: 'Admin — Usuário' }] }),
  component: DetalheUsuario,
});

const brl = (c: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(c / 100);

function DetalheUsuario() {
  const { userId } = Route.useParams();
  const qc = useQueryClient();
  const { data: u } = useQuery({ queryKey: ['admin-usuario', userId], queryFn: () => detalheUsuarioFn({ data: { userId } }) });
  const inval = () => qc.invalidateQueries({ queryKey: ['admin-usuario', userId] });

  const suspender = useMutation({ mutationFn: () => suspenderUsuarioFn({ data: { userId } }), onSuccess: () => { toast.success('Suspenso'); inval(); } });
  const reativar = useMutation({ mutationFn: () => reativarUsuarioFn({ data: { userId } }), onSuccess: () => { toast.success('Reativado'); inval(); } });
  const aprovarKyc = useMutation({ mutationFn: () => revisarKycFn({ data: { userId, decisao: 'approved' } }), onSuccess: () => { toast.success('KYC aprovado'); inval(); } });
  const rejeitarKyc = useMutation({ mutationFn: () => revisarKycFn({ data: { userId, decisao: 'rejected' } }), onSuccess: () => { toast.success('KYC rejeitado'); inval(); } });
  const limite = useMutation({
    mutationFn: (cents: number) => ajustarLimiteFn({ data: { userId, cents } }),
    onSuccess: () => { toast.success('Limite atualizado'); inval(); },
  });

  const exportarJson = async () => {
    const d = await montarDossieFn({ data: { userId } });
    const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `dossie-${userId}.json`; a.click();
  };
  const exportarPdf = async () => {
    const d = await montarDossieFn({ data: { userId } });
    if (d) dossiePdf(d);
  };

  if (!u) return <p className="text-sm text-muted-foreground">Carregando...</p>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-foreground">{u.fullName ?? u.username ?? u.email}</h1>
        <p className="text-sm text-muted-foreground">{u.email} · CPF {u.cpf}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Saldo</p><p className="text-lg font-bold">{brl(u.saldoDisponivelCents)}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Status</p><p className="text-lg font-bold">{u.status}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">KYC</p><p className="text-lg font-bold">{u.kycStatus}</p></div>
      </div>

      <div className="flex flex-wrap gap-2">
        {u.status === 'active'
          ? <button onClick={() => suspender.mutate()} className="rounded-xl border border-destructive px-4 py-2 text-sm font-medium text-destructive">Suspender</button>
          : <button onClick={() => reativar.mutate()} className="rounded-xl border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-600">Reativar</button>}
        <button onClick={() => aprovarKyc.mutate()} className="rounded-xl border border-border px-4 py-2 text-sm">Aprovar KYC</button>
        <button onClick={() => rejeitarKyc.mutate()} className="rounded-xl border border-border px-4 py-2 text-sm">Rejeitar KYC</button>
        <button onClick={() => { const v = prompt('Novo limite diário (R$):', String(u.dailyLimitCents / 100)); if (v) limite.mutate(Math.round(parseFloat(v.replace(',', '.')) * 100)); }} className="rounded-xl border border-border px-4 py-2 text-sm">Ajustar limite ({brl(u.dailyLimitCents)})</button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={exportarPdf} className="rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground">Exportar dossiê (PDF)</button>
        <button onClick={exportarJson} className="rounded-xl border border-border px-4 py-2 text-sm font-medium">Exportar dossiê (JSON)</button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Build + tipos**

Run: `npx vite build 2>&1 | grep -iE "error|✓ built" | tail -3` → `✓ built`.
Run: `npx tsc --noEmit 2>&1 | grep -E "admin.usuarios" | grep "error TS"` → vazio.

- [ ] **Step 3: Commit**

```bash
git add src/routes/admin.usuarios.\$userId.tsx src/routeTree.gen.ts
git commit -m "feat(admin): UI detalhe do usuario + acoes + export dossie"
```

---

## Task 11: Verificação final

- [ ] **Step 1:** `npx vitest run` → tudo verde.
- [ ] **Step 2:** `npx tsc --noEmit 2>&1 | grep "error TS" | grep -v "vite.config"` → vazio.
- [ ] **Step 3:** `npx vite build 2>&1 | tail -5` → `✓ built` + `.vercel/output`.
- [ ] **Step 4:** Commit final se houver ajustes: `git add -A && git commit -m "chore(admin): verificacao final dossie"`.

---

## Cobertura do spec
- 2a tabela → Task 1; record+derivação → Task 2; wiring login + suspenso → Task 3.
- 2b listar/detalhe → Task 4; ações → Task 5; dossiê → Task 6; server fns → Task 7; PDF → Task 8; UI → Tasks 9-10.
- Migração de produção do `login_events`: aplicar via `npm run db:migrate` no deploy (igual à 0008).

## Pendências (futuro)
- Revogação de sessão / logout remoto. Geolocalização de IP. Paginação visual da lista (v1 traz 30).
