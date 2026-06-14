# Transferência interna + Modais + Username (@handle) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) ou superpowers:executing-plans pra implementar task-a-task. Passos usam checkbox (`- [ ]`).

**Goal:** Adicionar username @handle (cadastro + backfill + troca 1x), transferência interna entre usuários UltraPay (sem taxa, atômica) e transformar enviar/receber em pop-ups que abrem de qualquer lugar (páginas viram fallback).

**Architecture:** Backend novo testado com vitest (env node), seguindo os padrões de `src/services/ledger.ts` e `src/services/envio.ts`. Username validado por domínio puro (`src/domain/username.ts`). Transferência interna = `verifySecurityKey` + `internalTransfer` (1 db.transaction: débito condicional do remetente + crédito do destinatário, idempotente via `unique(idempotencyKey)` com sufixos `:out`/`:in`). UI dos modais via `ModalProvider` (contexto React) + form compartilhado entre página e modal; `Dialog` acessível (shadcn/radix).

**Tech Stack:** Next.js App Router, React, TypeScript, Drizzle ORM (Postgres), vitest, shadcn/ui (radix dialog), Tailwind v4 (tokens glass de `app/globals.css`), Argon2 (chave de segurança), zod.

**Spec:** `docs/superpowers/specs/2026-06-14-transferencia-interna-modais-username-design.md`.

**Branch:** `design-v2` (já ativa). **Docker/Postgres precisa estar de pé** pros testes de DB (`docker start ultrapay-pg`).

## Testing Strategy
- **Backend** (domínio, ledger, services, rotas): **TDD com vitest** (`src/**/*.test.ts`, `app/**/*.test.ts`), padrão de `src/services/extrato.test.ts` (`ensureMigrated`, `truncateAll`, `createUser`, `testDb`).
- **UI** (modais, forms, cadastro): repo não tem infra de teste de componente → verificar com `npx tsc --noEmit` + `npm run build` + checagem visual (`next dev -p 3001`).
- Comando: `npm test -- <arquivo>`.

## Convenções do repo (já verificadas)
- `users`: `id, email, cpf, passwordHash, fullName, kycStatus, status`. Vamos adicionar `username`, `usernameChanged`.
- `contas`: `userId(unique), saldoDisponivelCents, saldoALiberarCents, dailyLimitCents`.
- `transacoes`: `userId, direcao('cash_in'|'cash_out'), estado, valorBaseCents, taxaCents, custoBspayCents, liquidoCents, contraparte, bspayRef, idempotencyKey(unique), createdAt`.
- `ledgerEntries`: `contaId, transacaoId, categoria('bruto'|'taxa'|'estorno'), valorCents`.
- Erros (`src/lib/errors.ts`): `DomainError(msg, code)`, `InsufficientFundsError`, `DailyLimitExceededError`, `NotVerifiedError`, `SecurityKeyError`, `SecurityKeyLockedError`, `ConflictError`, `NotFoundError`, `ForbiddenError`.
- `verifySecurityKey(db, userId, key): Promise<boolean>` (lança `SecurityKeyLockedError` se travada).
- `criarNotificacao(db, userId, { tipo, titulo, mensagem })` — aceita `AnyDb`.
- `assertKycApproved(db, userId)` existe em envio (importável de `src/services/envio` ou onde estiver — confirmar import; se for privada, replicar a checagem `users.kycStatus === 'approved'`).
- Test factory: `createUser({ saldo?, dailyLimit?, kycStatus?, status? })` → `{ user, conta }`. **Não cria username** — os testes que precisarem setam `username` via `testDb.update(users)`.

---

# FASE 1 — Username: domínio + schema + backfill

## Task 1: Domínio de username (validação pura) — TDD

**Files:**
- Create: `src/domain/username.ts`
- Test: `src/domain/username.test.ts`

- [ ] **Step 1: Teste que falha** — `src/domain/username.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { normalizeUsername, validateUsername, USERNAME_RESERVED } from './username';

describe('normalizeUsername', () => {
  it('tira @, espaços e baixa pra minúsculo', () => {
    expect(normalizeUsername('  @Ruan_Pablo ')).toBe('ruan_pablo');
  });
});

describe('validateUsername', () => {
  it('aceita válido', () => {
    expect(validateUsername('ruan_pablo')).toEqual({ ok: true });
  });
  it.each(['ab', 'a'.repeat(21), '_ruan', 'ruan_', 'ru__an', 'ruan!', 'Ruan Pablo'])(
    'rejeita inválido: %s', (u) => {
      expect(validateUsername(u).ok).toBe(false);
    });
  it('rejeita reservados', () => {
    for (const r of USERNAME_RESERVED) expect(validateUsername(r).ok).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar** `npm test -- src/domain/username.test.ts` → FALHA (módulo inexistente).

- [ ] **Step 3: Implementar** `src/domain/username.ts`:

```ts
export const USERNAME_RESERVED = [
  'admin', 'suporte', 'ultrapay', 'ajuda', 'root', 'contato',
  'api', 'www', 'system', 'oficial', 'help', 'support',
] as const;

const RE = /^[a-z0-9](?:[a-z0-9_]*[a-z0-9])?$/; // não começa/termina com _

/** trim, remove @ inicial, lowercase. */
export function normalizeUsername(input: string): string {
  return input.trim().replace(/^@+/, '').toLowerCase();
}

export interface ValidationResult { ok: boolean; error?: string }

/** Valida um username JÁ normalizado. */
export function validateUsername(u: string): ValidationResult {
  if (u.length < 3 || u.length > 20) return { ok: false, error: 'use de 3 a 20 caracteres' };
  if (!RE.test(u)) return { ok: false, error: 'use letras, números e _ (sem começar/terminar com _)' };
  if (u.includes('__')) return { ok: false, error: 'não use _ duplicado' };
  if ((USERNAME_RESERVED as readonly string[]).includes(u)) return { ok: false, error: 'nome de usuário reservado' };
  return { ok: true };
}
```

- [ ] **Step 4: Rodar** `npm test -- src/domain/username.test.ts` → PASS.

- [ ] **Step 5: Commit**
```bash
git add src/domain/username.ts src/domain/username.test.ts
git commit -m "feat: dominio de username (normalize + validate + reservados)"
```

## Task 2: Schema — coluna username + usernameChanged

**Files:**
- Modify: `src/db/schema/users.ts`
- Create (gerado): migração drizzle em `src/db/migrations/` (via `npm run db:generate`)

- [ ] **Step 1: Editar schema** — em `src/db/schema/users.ts`, dentro do `pgTable('users', {...})`, adicionar após `fullName`:

```ts
  username: text('username').unique(),
  usernameChanged: boolean('username_changed').notNull().default(false),
```
E garantir o import: `import { pgTable, uuid, text, timestamp, pgEnum, boolean } from 'drizzle-orm/pg-core';` (adicionar `boolean`).

- [ ] **Step 2: Gerar migração**
Run: `npm run db:generate`
Expected: cria um arquivo SQL novo em `src/db/migrations/` com `ALTER TABLE "users" ADD COLUMN "username" text` + unique + `username_changed`.

- [ ] **Step 3: Aplicar migração**
Run: `npm run db:migrate`
Expected: aplica sem erro no Postgres local.

- [ ] **Step 4: Commit**
```bash
git add src/db/schema/users.ts src/db/migrations
git commit -m "feat: schema users + username e username_changed"
```

## Task 3: Backfill idempotente de username p/ contas existentes — TDD

**Files:**
- Create: `src/db/backfill-username.ts`
- Test: `src/db/backfill-username.test.ts`

- [ ] **Step 1: Teste que falha** — `src/db/backfill-username.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { users } from '@/src/db/schema';
import { backfillUsernames } from './backfill-username';

describe('backfillUsernames', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('gera username a partir do email e resolve colisão', async () => {
    const { user: a } = await createUser();
    const { user: b } = await createUser();
    // força emails que colidem na base do username
    await testDb.update(users).set({ email: 'joao.silva@x.com', username: null }).where(eq(users.id, a.id));
    await testDb.update(users).set({ email: 'joao.silva@y.com', username: null }).where(eq(users.id, b.id));

    await backfillUsernames(testDb);

    const [ra] = await testDb.select().from(users).where(eq(users.id, a.id));
    const [rb] = await testDb.select().from(users).where(eq(users.id, b.id));
    expect(ra.username).toBe('joao_silva');
    expect(rb.username).toBe('joao_silva_2');
  });

  it('é idempotente: não mexe em quem já tem username', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ username: 'fixo' }).where(eq(users.id, user.id));
    await backfillUsernames(testDb);
    const [r] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(r.username).toBe('fixo');
  });
});
```

- [ ] **Step 2: Rodar** `npm test -- src/db/backfill-username.test.ts` → FALHA.

- [ ] **Step 3: Implementar** `src/db/backfill-username.ts`:

```ts
import { isNull, eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { users } from '@/src/db/schema';

function baseFromEmail(email: string): string {
  let base = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  if (base.length < 3) base = (base + 'user').slice(0, 20);
  return base.slice(0, 20);
}

/** Atribui username a todos os usuários que ainda não têm. Idempotente. */
export async function backfillUsernames(db: DB): Promise<{ updated: number }> {
  const semUsername = await db.select({ id: users.id, email: users.email }).from(users).where(isNull(users.username));
  const taken = new Set(
    (await db.select({ u: users.username }).from(users)).map((r) => r.u).filter((u): u is string => !!u),
  );
  let updated = 0;
  for (const row of semUsername) {
    const base = baseFromEmail(row.email);
    let candidate = base;
    let n = 2;
    while (taken.has(candidate)) { candidate = `${base.slice(0, 18)}_${n}`; n += 1; }
    taken.add(candidate);
    await db.update(users).set({ username: candidate }).where(eq(users.id, row.id));
    updated += 1;
  }
  return { updated };
}
```

- [ ] **Step 4: Rodar** `npm test -- src/db/backfill-username.test.ts` → PASS.

- [ ] **Step 5: Rodar o backfill no banco de dev** (manual):
Run: `npx tsx -e "import('./src/db/client').then(async m => { const { backfillUsernames } = await import('./src/db/backfill-username'); console.log(await backfillUsernames(m.db)); process.exit(0); })"`
Expected: imprime `{ updated: N }` (N = contas sem username). Idempotente — rodar de novo dá `{ updated: 0 }`.

- [ ] **Step 6: Commit**
```bash
git add src/db/backfill-username.ts src/db/backfill-username.test.ts
git commit -m "feat: backfill idempotente de username a partir do email"
```

---

# FASE 2 — Username: services, APIs, UI

## Task 4: Service de username (disponibilidade, buscar, alterar) — TDD

**Files:**
- Create: `src/services/username.ts`
- Test: `src/services/username.test.ts`

- [ ] **Step 1: Teste que falha** — `src/services/username.test.ts`:

```ts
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
    expect((r as Record<string, unknown>).email).toBeUndefined();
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
```

- [ ] **Step 2: Rodar** `npm test -- src/services/username.test.ts` → FALHA.

- [ ] **Step 3: Implementar** `src/services/username.ts`:

```ts
import { and, eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { users } from '@/src/db/schema';
import { ConflictError, DomainError, NotFoundError } from '@/src/lib/errors';
import { normalizeUsername, validateUsername } from '@/src/domain/username';

export interface UsuarioPublico {
  id: string;
  username: string;
  nome: string | null;
  iniciais: string;
}

function iniciais(nome: string | null, username: string): string {
  const base = (nome && nome.trim()) || username;
  return base.split(/[\s_]+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || 'U';
}

/** true se o username (normalizado) é válido E não está em uso. */
export async function usernameDisponivel(db: DB, raw: string): Promise<boolean> {
  const u = normalizeUsername(raw);
  if (!validateUsername(u).ok) return false;
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.username, u));
  return !exists;
}

/** Resolve um username p/ exibição pública. Só usuários approved + active. Não vaza PII. */
export async function buscarPorUsername(db: DB, raw: string): Promise<UsuarioPublico | null> {
  const u = normalizeUsername(raw);
  if (!validateUsername(u).ok) return null;
  const [row] = await db.select({
    id: users.id, username: users.username, nome: users.fullName,
    kyc: users.kycStatus, status: users.status,
  }).from(users).where(eq(users.username, u));
  if (!row || row.kyc !== 'approved' || row.status !== 'active' || !row.username) return null;
  return { id: row.id, username: row.username, nome: row.nome, iniciais: iniciais(row.nome, row.username) };
}

/** Troca o username do usuário (permitida 1x). Valida formato, reservados e unicidade. */
export async function alterarUsername(db: DB, userId: string, raw: string): Promise<string> {
  const u = normalizeUsername(raw);
  const v = validateUsername(u);
  if (!v.ok) throw new DomainError(v.error ?? 'nome de usuário inválido', 'INVALID_USERNAME');

  const [me] = await db.select({ changed: users.usernameChanged }).from(users).where(eq(users.id, userId));
  if (!me) throw new NotFoundError('usuário não encontrado');
  if (me.changed) throw new DomainError('você já alterou seu nome de usuário', 'USERNAME_ALREADY_CHANGED');

  const [taken] = await db.select({ id: users.id }).from(users)
    .where(and(eq(users.username, u)));
  if (taken && taken.id !== userId) throw new ConflictError('nome de usuário já em uso');

  try {
    await db.update(users).set({ username: u, usernameChanged: true }).where(eq(users.id, userId));
  } catch (err) {
    if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
      throw new ConflictError('nome de usuário já em uso');
    }
    throw err;
  }
  return u;
}
```

- [ ] **Step 4: Rodar** `npm test -- src/services/username.test.ts` → PASS.

- [ ] **Step 5: Commit**
```bash
git add src/services/username.ts src/services/username.test.ts
git commit -m "feat: service de username (disponivel, buscar, alterar 1x)"
```

## Task 5: signup com username — TDD

**Files:**
- Modify: `src/services/auth.ts`
- Test: `src/services/auth.test.ts` (adicionar casos)

- [ ] **Step 1: Teste que falha** — adicionar em `src/services/auth.test.ts` (dentro do describe de signup; ajuste imports se preciso):

```ts
  it('cria com username normalizado e bloqueia duplicado', async () => {
    const u = await signup(testDb, { email: 'a@x.com', cpf: VALID_CPF_1, password: 'senha123', username: '@NovoUser' });
    expect(u.username).toBe('novouser');
    await expect(
      signup(testDb, { email: 'b@x.com', cpf: VALID_CPF_2, password: 'senha123', username: 'novouser' }),
    ).rejects.toThrow();
  });

  it('rejeita username inválido', async () => {
    await expect(
      signup(testDb, { email: 'c@x.com', cpf: VALID_CPF_3, password: 'senha123', username: 'ab' }),
    ).rejects.toThrow();
  });
```
> Use CPFs válidos já existentes no arquivo de teste (procure as constantes usadas nos testes de signup atuais; se não houver, use `11144477735`, `52998224725`, `15350946056`).

- [ ] **Step 2: Rodar** `npm test -- src/services/auth.test.ts` → FALHA (signupSchema sem username).

- [ ] **Step 3: Implementar** — em `src/services/auth.ts`:
  - Importar: `import { normalizeUsername, validateUsername } from '@/src/domain/username';`
  - Trocar o `signupSchema`:
```ts
const signupSchema = z.object({
  email: z.string().email(),
  cpf: z.string(),
  password: z.string().min(8),
  username: z.string(),
});
```
  - Dentro de `signup`, após `const email = parsed.email.toLowerCase();`, adicionar:
```ts
  const username = normalizeUsername(parsed.username);
  if (!validateUsername(username).ok) throw new DomainError('nome de usuário inválido', 'INVALID_USERNAME');
```
  - Trocar o SELECT de existência pra incluir username:
```ts
  const existing = await db.select({ id: users.id }).from(users)
    .where(or(eq(users.email, email), eq(users.cpf, cpf), eq(users.username, username)));
  if (existing.length > 0) throw new ConflictError('email, CPF ou nome de usuário já cadastrado');
```
  - No `tx.insert(users).values({ ... })`, adicionar `username`:
```ts
      const [u] = await tx.insert(users).values({ email, cpf, passwordHash, username }).returning();
```
  - Confirmar import de `DomainError` (já deve existir; se não, adicionar).

- [ ] **Step 4: Rodar** `npm test -- src/services/auth.test.ts` → PASS (todos).

- [ ] **Step 5: Commit**
```bash
git add src/services/auth.ts src/services/auth.test.ts
git commit -m "feat: signup captura e valida username"
```

## Task 6: APIs de username (disponivel, buscar) + alterar

**Files:**
- Create: `app/api/usuarios/disponivel/route.ts`
- Create: `app/api/usuarios/buscar/route.ts`
- Create: `app/api/usuarios/username/route.ts` (PATCH p/ alterar)

- [ ] **Step 1: disponivel** — `app/api/usuarios/disponivel/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { usernameDisponivel } from '@/src/services/username';

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams.get('username') ?? '';
  if (!u) return NextResponse.json({ error: 'username obrigatório' }, { status: 400 });
  return NextResponse.json({ disponivel: await usernameDisponivel(db, u) });
}
```

- [ ] **Step 2: buscar** — `app/api/usuarios/buscar/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { buscarPorUsername } from '@/src/services/username';

export async function GET(req: Request) {
  try { await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const u = new URL(req.url).searchParams.get('username') ?? '';
  const found = await buscarPorUsername(db, u);
  if (!found) return NextResponse.json({ error: 'usuário não encontrado' }, { status: 404 });
  return NextResponse.json(found);
}
```

- [ ] **Step 3: alterar (PATCH)** — `app/api/usuarios/username/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { alterarUsername } from '@/src/services/username';
import { ConflictError, DomainError } from '@/src/lib/errors';

export async function PATCH(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const body = await req.json().catch(() => ({}));
  const username = typeof body?.username === 'string' ? body.username : '';
  try {
    const novo = await alterarUsername(db, userId, username);
    return NextResponse.json({ username: novo });
  } catch (err) {
    if (err instanceof ConflictError) return NextResponse.json({ error: err.message, code: err.code }, { status: 409 });
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 422 });
    throw err;
  }
}
```

- [ ] **Step 4: tsc** `npx tsc --noEmit` → sem erros.

- [ ] **Step 5: Commit**
```bash
git add app/api/usuarios
git commit -m "feat: rotas de username (disponivel, buscar, alterar)"
```

## Task 7: Cadastro — campo @username com disponibilidade ao vivo

**Files:**
- Modify: `app/(auth)/cadastro/page.tsx`

- [ ] **Step 1: Implementar** — adicionar `username` ao state, um input com indicador de disponibilidade (debounce 400ms), e enviar no POST. Editar o componente:
  - state: `const [form, setForm] = useState({ email: '', cpf: '', password: '', username: '' });`
  - estado de disponibilidade:
```tsx
  const [dispo, setDispo] = useState<null | boolean>(null);
  useEffect(() => {
    const u = form.username.trim();
    if (u.length < 3) { setDispo(null); return; }
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/usuarios/disponivel?username=${encodeURIComponent(u)}`);
        const j = await r.json();
        setDispo(!!j.disponivel);
      } catch { setDispo(null); }
    }, 400);
    return () => clearTimeout(id);
  }, [form.username]);
```
  - Campo (antes do e-mail), com prefixo `@`:
```tsx
        <div className="space-y-1.5">
          <Label htmlFor="username">Nome de usuário</Label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted">@</span>
            <Input id="username" className="pl-7" autoComplete="off" required
                   value={form.username}
                   onChange={(e) => setForm({ ...form, username: e.target.value.replace(/^@+/, '').toLowerCase() })} />
          </div>
          {dispo === true && <p className="text-xs text-success">@{form.username} está disponível ✓</p>}
          {dispo === false && <p className="text-xs text-destructive">@{form.username} não está disponível</p>}
        </div>
```
  - Garantir `useEffect` importado. O POST já manda `form` inteiro (inclui username). Se o submit monta o body manualmente, incluir `username: form.username`.

- [ ] **Step 2: tsc + build** `npx tsc --noEmit && npm run build 2>&1 | tail -6` → OK.

- [ ] **Step 3: Checagem visual** — `/cadastro`: digitar username mostra ✓/✗; cadastro completo cria conta.

- [ ] **Step 4: Commit**
```bash
git add app/(auth)/cadastro/page.tsx
git commit -m "feat: cadastro com campo @username e disponibilidade ao vivo"
```

## Task 8: Segurança — card de troca de username (1x)

**Files:**
- Modify: `app/app/config/seguranca/page.tsx`
- Create: `app/api/conta/perfil/route.ts` (GET username atual + flag changed) — OU reusar dado; criar é mais simples.

- [ ] **Step 1: GET perfil** — `app/api/conta/perfil/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/src/db/client';
import { users } from '@/src/db/schema';
import { requireUserId } from '@/src/lib/session';

export async function GET() {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }
  const [u] = await db.select({ username: users.username, usernameChanged: users.usernameChanged, nome: users.fullName, email: users.email })
    .from(users).where(eq(users.id, userId));
  return NextResponse.json(u ?? {});
}
```

- [ ] **Step 2: Card em Segurança** — adicionar um `glass-card` "Nome de usuário" que busca `/api/conta/perfil`, mostra `@username`, e se `usernameChanged===false` permite trocar (input + botão → `PATCH /api/usuarios/username`). Em sucesso, mostra mensagem e desabilita. Em erro 409/422 mostra a mensagem. Seguir o estilo das outras seções (glass-card rounded-[20px] p-6, anim-up-N). Use `Input`/`Button`/`Label` shadcn já existentes.

- [ ] **Step 3: tsc + build** → OK.

- [ ] **Step 4: Checagem visual** — trocar username 1x funciona; segunda tentativa bloqueada.

- [ ] **Step 5: Commit**
```bash
git add app/app/config/seguranca/page.tsx app/api/conta/perfil/route.ts
git commit -m "feat: troca de username (1x) em Seguranca"
```

---

# FASE 3 — Transferência interna (backend)

## Task 9: Ledger `internalTransfer` (atômico, idempotente) — TDD

**Files:**
- Modify: `src/services/ledger.ts`
- Test: `src/services/ledger-internal.test.ts`

- [ ] **Step 1: Teste que falha** — `src/services/ledger-internal.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { contas, transacoes } from '@/src/db/schema';
import { internalTransfer, getSaldo } from './ledger';
import { InsufficientFundsError, DailyLimitExceededError } from '@/src/lib/errors';

describe('internalTransfer', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('debita remetente, credita destinatário, atômico e sem taxa', async () => {
    const { user: rem } = await createUser({ saldo: 10000, dailyLimit: 1000000 });
    const { user: dest } = await createUser({ saldo: 500 });

    const r = await internalTransfer(testDb, {
      remetenteUserId: rem.id, destinatarioUserId: dest.id, valorCents: 3000,
      idempotencyKey: 'tr-1', remetenteRef: '@dest', destinatarioRef: '@rem',
    });
    expect(r.duplicate).toBe(false);
    expect(await getSaldo(testDb, rem.id)).toBe(7000);
    expect(await getSaldo(testDb, dest.id)).toBe(3500);

    const txs = await testDb.select().from(transacoes);
    const out = txs.find((t) => t.userId === rem.id)!;
    const inc = txs.find((t) => t.userId === dest.id)!;
    expect(out.direcao).toBe('cash_out'); expect(out.taxaCents).toBe(0); expect(out.estado).toBe('completed');
    expect(inc.direcao).toBe('cash_in'); expect(inc.taxaCents).toBe(0); expect(inc.estado).toBe('completed');
  });

  it('é idempotente: retry com a mesma key não duplica', async () => {
    const { user: rem } = await createUser({ saldo: 10000, dailyLimit: 1000000 });
    const { user: dest } = await createUser();
    const args = { remetenteUserId: rem.id, destinatarioUserId: dest.id, valorCents: 2000, idempotencyKey: 'tr-x', remetenteRef: '@d', destinatarioRef: '@r' };
    await internalTransfer(testDb, args);
    const r2 = await internalTransfer(testDb, args);
    expect(r2.duplicate).toBe(true);
    expect(await getSaldo(testDb, rem.id)).toBe(8000);
    expect(await getSaldo(testDb, dest.id)).toBe(2000);
  });

  it('saldo insuficiente: rollback total', async () => {
    const { user: rem } = await createUser({ saldo: 100, dailyLimit: 1000000 });
    const { user: dest } = await createUser({ saldo: 0 });
    await expect(internalTransfer(testDb, {
      remetenteUserId: rem.id, destinatarioUserId: dest.id, valorCents: 5000,
      idempotencyKey: 'tr-2', remetenteRef: '@d', destinatarioRef: '@r',
    })).rejects.toThrow(InsufficientFundsError);
    expect(await getSaldo(testDb, rem.id)).toBe(100);
    expect(await getSaldo(testDb, dest.id)).toBe(0);
    expect(await testDb.select().from(transacoes)).toHaveLength(0);
  });

  it('limite diário excedido', async () => {
    const { user: rem } = await createUser({ saldo: 100000, dailyLimit: 1000 });
    const { user: dest } = await createUser();
    await expect(internalTransfer(testDb, {
      remetenteUserId: rem.id, destinatarioUserId: dest.id, valorCents: 5000,
      idempotencyKey: 'tr-3', remetenteRef: '@d', destinatarioRef: '@r',
    })).rejects.toThrow(DailyLimitExceededError);
  });
});
```

- [ ] **Step 2: Rodar** `npm test -- src/services/ledger-internal.test.ts` → FALHA.

- [ ] **Step 3: Implementar** — adicionar ao final de `src/services/ledger.ts` (reusa imports já presentes: `sql`/`dsql`, `eq`, `and`, `gte`, `contas`, `transacoes`, `ledgerEntries`, `InsufficientFundsError`, `DailyLimitExceededError`):

```ts
export interface InternalTransferArgs {
  remetenteUserId: string;
  destinatarioUserId: string;
  valorCents: number;
  idempotencyKey: string; // base; usa sufixos :out / :in
  remetenteRef: string;   // contraparte do remetente (ex: '@destinatario')
  destinatarioRef: string;// contraparte do destinatário (ex: '@remetente')
}

/** Transferência interna entre dois usuários, sem taxa, atômica.
 *  Idempotente via unique(idempotencyKey) nos sufixos :out / :in.
 *  Ordem: insere cash_out (idempotência) → limite diário → débito condicional
 *  → insere cash_in → ledger dos dois → crédito destinatário. Qualquer throw = ROLLBACK total. */
export async function internalTransfer(
  db: DB, args: InternalTransferArgs,
): Promise<{ transacaoIdOut: string; duplicate: boolean }> {
  const valor = args.valorCents;
  if (!Number.isInteger(valor) || valor <= 0) {
    throw new DomainError('valor da transferência deve ser positivo', 'INVALID_AMOUNT');
  }
  return db.transaction(async (tx) => {
    const outIns = await tx.insert(transacoes).values({
      userId: args.remetenteUserId, direcao: 'cash_out', estado: 'completed',
      valorBaseCents: valor, taxaCents: 0, custoBspayCents: 0, liquidoCents: -valor,
      contraparte: args.remetenteRef, idempotencyKey: `${args.idempotencyKey}:out`,
    }).onConflictDoNothing({ target: transacoes.idempotencyKey }).returning();

    if (outIns.length === 0) {
      const [existing] = await tx.select({ id: transacoes.id })
        .from(transacoes).where(eq(transacoes.idempotencyKey, `${args.idempotencyKey}:out`));
      return { transacaoIdOut: existing.id, duplicate: true };
    }
    const outTx = outIns[0];

    const [contaRem] = await tx.select().from(contas).where(eq(contas.userId, args.remetenteUserId));

    const sumRows = await tx.execute<{ sum: number }>(dsql`
      SELECT COALESCE(SUM(valor_base_cents + taxa_cents), 0)::bigint AS sum
      FROM transacoes
      WHERE user_id = ${args.remetenteUserId} AND direcao = 'cash_out'
        AND estado IN ('processing','completed')
        AND id <> ${outTx.id}
        AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date
    `) as unknown as Array<{ sum: number }>;
    const dayTotal = Number(sumRows[0]?.sum ?? 0);
    if (dayTotal + valor > contaRem.dailyLimitCents) throw new DailyLimitExceededError();

    const debited = await tx.update(contas)
      .set({ saldoDisponivelCents: dsql`${contas.saldoDisponivelCents} - ${valor}`, updatedAt: new Date() })
      .where(and(eq(contas.userId, args.remetenteUserId), gte(contas.saldoDisponivelCents, valor)))
      .returning({ id: contas.id });
    if (debited.length === 0) throw new InsufficientFundsError();

    const inIns = await tx.insert(transacoes).values({
      userId: args.destinatarioUserId, direcao: 'cash_in', estado: 'completed',
      valorBaseCents: valor, taxaCents: 0, custoBspayCents: 0, liquidoCents: valor,
      contraparte: args.destinatarioRef, idempotencyKey: `${args.idempotencyKey}:in`,
    }).onConflictDoNothing({ target: transacoes.idempotencyKey }).returning();
    const inTx = inIns[0];

    const [contaDest] = await tx.select().from(contas).where(eq(contas.userId, args.destinatarioUserId));

    await tx.insert(ledgerEntries).values([
      { contaId: contaRem.id, transacaoId: outTx.id, categoria: 'bruto', valorCents: -valor },
      { contaId: contaDest.id, transacaoId: inTx.id, categoria: 'bruto', valorCents: valor },
    ]);

    await tx.update(contas)
      .set({ saldoDisponivelCents: dsql`${contas.saldoDisponivelCents} + ${valor}`, updatedAt: new Date() })
      .where(eq(contas.userId, args.destinatarioUserId));

    return { transacaoIdOut: outTx.id, duplicate: false };
  });
}
```
> Confirme que `DomainError` está importado em `ledger.ts` (está — usado em `creditCashIn`).

- [ ] **Step 4: Rodar** `npm test -- src/services/ledger-internal.test.ts` → PASS (4 testes).

- [ ] **Step 5: Commit**
```bash
git add src/services/ledger.ts src/services/ledger-internal.test.ts
git commit -m "feat: ledger internalTransfer (atomico, idempotente, sem taxa)"
```

## Task 10: Service `transferenciaInterna` (orquestra) — TDD

**Files:**
- Create: `src/services/transferencia-interna.ts`
- Test: `src/services/transferencia-interna.test.ts`

- [ ] **Step 1: Teste que falha** — `src/services/transferencia-interna.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { users } from '@/src/db/schema';
import { setSecurityKey } from '@/src/services/security-key';
import { transferenciaInterna } from './transferencia-interna';
import { getSaldo } from '@/src/services/ledger';
import { DomainError, SecurityKeyError } from '@/src/lib/errors';

async function prep(id: string, username: string, nome = 'Fulano') {
  await testDb.update(users).set({ username, fullName: nome, kycStatus: 'approved' }).where(eq(users.id, id));
}

describe('transferenciaInterna', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('transfere por @username com chave correta', async () => {
    const { user: rem } = await createUser({ saldo: 10000, dailyLimit: 1000000 });
    const { user: dest } = await createUser();
    await prep(rem.id, 'remetente'); await prep(dest.id, 'destino', 'Maria');
    await setSecurityKey(testDb, rem.id, '123456');

    const r = await transferenciaInterna(testDb, {
      remetenteUserId: rem.id, destinatarioUsername: '@destino', valorCents: 2500,
      securityKey: '123456', idempotencyKey: 'p-1',
    });
    expect(r.destinatario.username).toBe('destino');
    expect(await getSaldo(testDb, rem.id)).toBe(7500);
    expect(await getSaldo(testDb, dest.id)).toBe(2500);
  });

  it('chave errada → SecurityKeyError, sem mover saldo', async () => {
    const { user: rem } = await createUser({ saldo: 10000 });
    const { user: dest } = await createUser();
    await prep(rem.id, 'r2'); await prep(dest.id, 'd2');
    await setSecurityKey(testDb, rem.id, '123456');
    await expect(transferenciaInterna(testDb, {
      remetenteUserId: rem.id, destinatarioUsername: 'd2', valorCents: 1000, securityKey: '000000', idempotencyKey: 'p-2',
    })).rejects.toThrow(SecurityKeyError);
    expect(await getSaldo(testDb, rem.id)).toBe(10000);
  });

  it('auto-transferência bloqueada', async () => {
    const { user: rem } = await createUser({ saldo: 10000 });
    await prep(rem.id, 'eu'); await setSecurityKey(testDb, rem.id, '123456');
    await expect(transferenciaInterna(testDb, {
      remetenteUserId: rem.id, destinatarioUsername: 'eu', valorCents: 1000, securityKey: '123456', idempotencyKey: 'p-3',
    })).rejects.toThrow(DomainError);
  });

  it('destinatário inexistente/não-aprovado → erro', async () => {
    const { user: rem } = await createUser({ saldo: 10000 });
    await prep(rem.id, 'r3'); await setSecurityKey(testDb, rem.id, '123456');
    await expect(transferenciaInterna(testDb, {
      remetenteUserId: rem.id, destinatarioUsername: 'naoexiste', valorCents: 1000, securityKey: '123456', idempotencyKey: 'p-4',
    })).rejects.toThrow(DomainError);
  });
});
```

- [ ] **Step 2: Rodar** `npm test -- src/services/transferencia-interna.test.ts` → FALHA.

- [ ] **Step 3: Implementar** `src/services/transferencia-interna.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { users } from '@/src/db/schema';
import { DomainError, SecurityKeyError, NotVerifiedError } from '@/src/lib/errors';
import { verifySecurityKey } from '@/src/services/security-key';
import { internalTransfer } from '@/src/services/ledger';
import { buscarPorUsername } from '@/src/services/username';
import { criarNotificacao } from '@/src/services/notificacoes';
import { formatBRL } from '@/src/domain/money';

export interface TransferenciaInternaInput {
  remetenteUserId: string;
  destinatarioUsername: string;
  valorCents: number;
  securityKey: string;
  idempotencyKey: string;
}

export interface TransferenciaInternaResult {
  transacaoId: string;
  destinatario: { username: string; nome: string | null };
  valorCents: number;
}

export async function transferenciaInterna(db: DB, input: TransferenciaInternaInput): Promise<TransferenciaInternaResult> {
  // remetente precisa estar aprovado
  const [rem] = await db.select({ kyc: users.kycStatus, username: users.username, nome: users.fullName })
    .from(users).where(eq(users.id, input.remetenteUserId));
  if (!rem) throw new DomainError('remetente inválido', 'INVALID_SENDER');
  if (rem.kyc !== 'approved') throw new NotVerifiedError('conta não verificada');

  if (!Number.isInteger(input.valorCents) || input.valorCents <= 0) {
    throw new DomainError('valor da transferência deve ser positivo', 'INVALID_AMOUNT');
  }

  const destino = await buscarPorUsername(db, input.destinatarioUsername);
  if (!destino) throw new DomainError('destinatário não encontrado', 'DESTINATARIO_NAO_ENCONTRADO');
  if (destino.id === input.remetenteUserId) throw new DomainError('não é possível transferir para si mesmo', 'SELF_TRANSFER');

  const ok = await verifySecurityKey(db, input.remetenteUserId, input.securityKey); // lança SecurityKeyLockedError se travada
  if (!ok) throw new SecurityKeyError();

  const remRef = `@${destino.username}`;
  const destRef = rem.username ? `@${rem.username}` : (rem.nome ?? 'usuário');

  const { transacaoIdOut } = await internalTransfer(db, {
    remetenteUserId: input.remetenteUserId,
    destinatarioUserId: destino.id,
    valorCents: input.valorCents,
    idempotencyKey: input.idempotencyKey,
    remetenteRef: remRef,
    destinatarioRef: destRef,
  });

  // notificações (best-effort; fora da transação financeira)
  const valorFmt = formatBRL(input.valorCents);
  await criarNotificacao(db, input.remetenteUserId, {
    tipo: 'transferencia_interna',
    titulo: 'Transferência enviada',
    mensagem: `Você enviou ${valorFmt} para @${destino.username}.`,
  });
  await criarNotificacao(db, destino.id, {
    tipo: 'transferencia_interna',
    titulo: 'Transferência recebida',
    mensagem: `Você recebeu ${valorFmt} de ${destRef}.`,
  });

  return { transacaoId: transacaoIdOut, destinatario: { username: destino.username, nome: destino.nome }, valorCents: input.valorCents };
}
```

- [ ] **Step 4: Rodar** `npm test -- src/services/transferencia-interna.test.ts` → PASS (4 testes).

- [ ] **Step 5: Commit**
```bash
git add src/services/transferencia-interna.ts src/services/transferencia-interna.test.ts
git commit -m "feat: service transferenciaInterna (chave + lookup + ledger + notificacoes)"
```

## Task 11: Rota `POST /api/transferencias/interna`

**Files:**
- Create: `app/api/transferencias/interna/route.ts`

- [ ] **Step 1: Implementar** — segue o mapeamento de erros de `app/api/enviar/route.ts`:
```ts
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { transferenciaInterna } from '@/src/services/transferencia-interna';
import { SecurityKeyError, SecurityKeyLockedError, NotVerifiedError, DomainError } from '@/src/lib/errors';

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const body = await req.json().catch(() => ({}));
  const username = typeof body?.username === 'string' ? body.username : '';
  const valorCents = Number(body?.valorCents);
  const securityKey = typeof body?.securityKey === 'string' ? body.securityKey : '';
  const idempotencyKey = typeof body?.idempotencyKey === 'string' ? body.idempotencyKey : '';
  if (!username || !idempotencyKey || !Number.isFinite(valorCents)) {
    return NextResponse.json({ error: 'dados inválidos' }, { status: 400 });
  }

  try {
    const r = await transferenciaInterna(db, { remetenteUserId: userId, destinatarioUsername: username, valorCents, securityKey, idempotencyKey });
    return NextResponse.json(r);
  } catch (err) {
    if (err instanceof SecurityKeyLockedError) return NextResponse.json({ error: err.message, code: err.code }, { status: 423 });
    if (err instanceof SecurityKeyError) return NextResponse.json({ error: err.message, code: err.code }, { status: 401 });
    if (err instanceof NotVerifiedError) return NextResponse.json({ error: err.message, code: err.code }, { status: 403 });
    if (err instanceof DomainError) return NextResponse.json({ error: err.message, code: err.code }, { status: 422 });
    throw err;
  }
}
```

- [ ] **Step 2: tsc** `npx tsc --noEmit` → sem erros.

- [ ] **Step 3: Commit**
```bash
git add app/api/transferencias/interna/route.ts
git commit -m "feat: rota POST /api/transferencias/interna"
```

---

# FASE 4 — Modais (UI)

## Task 12: Dialog acessível (shadcn) + ModalProvider

**Files:**
- Create (CLI): `components/ui/dialog.tsx`
- Create: `components/modals/modal-provider.tsx`
- Modify: `app/app/layout.tsx`

- [ ] **Step 1: Dialog**
Run: `npx shadcn@latest add dialog --yes`
Expected: cria `components/ui/dialog.tsx` (radix-dialog). Conferir exports `Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger`. Ajustar `DialogContent` pra usar `glass-card` (trocar `bg-background` por `glass-card` na className base e `rounded-[20px]`).

- [ ] **Step 2: ModalProvider** — `components/modals/modal-provider.tsx`:
```tsx
'use client';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import EnviarForm from '@/components/enviar/enviar-form';
import ReceberForm from '@/components/receber/receber-form';

interface ModalCtx { openSend: () => void; openReceive: () => void; close: () => void }
const Ctx = createContext<ModalCtx | null>(null);

export function useModals(): ModalCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useModals fora do ModalProvider');
  return c;
}

export default function ModalProvider({ children }: { children: ReactNode }) {
  const [send, setSend] = useState(false);
  const [receive, setReceive] = useState(false);
  const close = () => { setSend(false); setReceive(false); };

  return (
    <Ctx.Provider value={{ openSend: () => setSend(true), openReceive: () => setReceive(true), close }}>
      {children}
      <Dialog open={send} onOpenChange={setSend}>
        <DialogContent className="glass-card max-w-md rounded-[20px]">
          <DialogHeader><DialogTitle>Enviar</DialogTitle></DialogHeader>
          <EnviarForm onDone={close} />
        </DialogContent>
      </Dialog>
      <Dialog open={receive} onOpenChange={setReceive}>
        <DialogContent className="glass-card max-w-md rounded-[20px]">
          <DialogHeader><DialogTitle>Receber</DialogTitle></DialogHeader>
          <ReceberForm onDone={close} />
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}
```
> Depende de `EnviarForm`/`ReceberForm` (Tasks 13 e 14). Implemente esses ANTES de montar o provider no layout, ou crie stubs temporários. Ordem recomendada: Task 13 → 14 → 12-step3.

- [ ] **Step 3: Montar no layout** — em `app/app/layout.tsx`, envolver o conteúdo com `<ModalProvider>`:
```tsx
import ModalProvider from '@/components/modals/modal-provider';
// ...
  return (
    <ModalProvider>
      <div className="min-h-dvh">
        <div aria-hidden className="app-aurora pointer-events-none fixed inset-0 -z-10" />
        <Sidebar nome={u.nome} email={u.email} />
        <div className="flex min-h-dvh flex-col lg:pl-[var(--sidebar-w)]">
          <TopBar nome={u.nome} />
          <main className="flex-1 pb-[calc(var(--bottomnav-h)+1rem)] lg:pb-6">{children}</main>
        </div>
        <BottomNav />
      </div>
    </ModalProvider>
  );
```

- [ ] **Step 4: tsc + build** → OK (após Tasks 13/14).

- [ ] **Step 5: Commit**
```bash
git add components/ui/dialog.tsx components/modals/modal-provider.tsx app/app/layout.tsx package.json pnpm-lock.yaml
git commit -m "feat: Dialog glass + ModalProvider montado no layout"
```

## Task 13: EnviarForm compartilhado (PIX externo + transferência interna)

**Files:**
- Create: `components/enviar/enviar-form.tsx`
- Modify: `app/app/enviar/page.tsx` (renderiza `<EnviarForm/>`)

- [ ] **Step 1: Extrair lógica atual** — ler `app/app/enviar/page.tsx`, mover o form de envio externo (state, submit p/ `/api/enviar`, estados de erro/sucesso) pra `components/enviar/enviar-form.tsx` como componente client. Assinatura: `export default function EnviarForm({ onDone }: { onDone?: () => void })`. Em sucesso, se `onDone` existir (modal), chamar após confirmar; senão mostrar estado inline (página).

- [ ] **Step 2: Adicionar o toggle + aba interna** — no topo do form, um segmented control:
```tsx
const [aba, setAba] = useState<'pix' | 'interna'>('pix');
```
Render do segmented (estilo glass-inset, 2 botões). Aba `pix` = form externo existente. Aba `interna` = novo bloco:
  - input `@username` com lookup debounced (400ms) → `GET /api/usuarios/buscar?username=` → estado `destino: {id,username,nome,iniciais} | null | 'nao_encontrado'`.
  - quando achar: card do destinatário (Avatar iniciais + nome + @username) + badge "Sem taxa".
  - input valor (parse com `parseBRLToCents` de `@/src/domain/money`), input chave de segurança (6 dígitos).
  - botão "Transferir" → `POST /api/transferencias/interna` com `idempotencyKey: crypto.randomUUID()`.
  - sucesso: estado com ícone `anim-pop`, "R$X enviados para @fulano", botão Concluir (chama `onDone` ou reseta).
  - erros mapeados (mensagem do JSON `error`): saldo, limite, chave, destinatário, auto-transfer.

Código do bloco interno (referência completa):
```tsx
'use client';
import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { formatBRL, parseBRLToCents } from '@/src/domain/money';

type Destino = { id: string; username: string; nome: string | null; iniciais: string };

function TransferenciaInterna({ onDone }: { onDone?: () => void }) {
  const [handle, setHandle] = useState('');
  const [destino, setDestino] = useState<Destino | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [naoAchou, setNaoAchou] = useState(false);
  const [valor, setValor] = useState('');
  const [chave, setChave] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<null | { valorCents: number; username: string }>(null);

  useEffect(() => {
    const u = handle.trim().replace(/^@+/, '');
    setDestino(null); setNaoAchou(false);
    if (u.length < 3) return;
    setBuscando(true);
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/usuarios/buscar?username=${encodeURIComponent(u)}`);
        if (r.ok) { setDestino(await r.json()); setNaoAchou(false); }
        else { setDestino(null); setNaoAchou(true); }
      } catch { setNaoAchou(true); }
      finally { setBuscando(false); }
    }, 400);
    return () => clearTimeout(id);
  }, [handle]);

  async function transferir() {
    if (!destino) return;
    setEnviando(true); setErro(null);
    try {
      const r = await fetch('/api/transferencias/interna', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: destino.username, valorCents: parseBRLToCents(valor), securityKey: chave, idempotencyKey: crypto.randomUUID() }),
      });
      const j = await r.json();
      if (!r.ok) { setErro(j.error ?? 'falha na transferência'); return; }
      setSucesso({ valorCents: j.valorCents, username: j.destinatario.username });
    } catch { setErro('erro de rede'); }
    finally { setEnviando(false); }
  }

  if (sucesso) {
    return (
      <div className="py-6 text-center">
        <CheckCircle2 className="anim-pop mx-auto size-12 text-success" />
        <p className="mt-3 text-lg font-semibold text-foreground"><span className="tnum">{formatBRL(sucesso.valorCents)}</span> enviados</p>
        <p className="text-sm text-fg-muted">para @{sucesso.username}</p>
        <Button className="mt-5 w-full" onClick={() => (onDone ? onDone() : (setSucesso(null), setHandle(''), setValor(''), setChave('')))}>Concluir</Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="handle">Nome de usuário</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted">@</span>
          <Input id="handle" className="pl-7" autoComplete="off" value={handle}
                 onChange={(e) => setHandle(e.target.value.replace(/^@+/, '').toLowerCase())} placeholder="fulano" />
        </div>
        {buscando && <p className="flex items-center gap-1 text-xs text-fg-muted"><Loader2 className="size-3 animate-spin" /> buscando…</p>}
        {naoAchou && <p className="text-xs text-destructive">usuário não encontrado</p>}
      </div>

      {destino && (
        <div className="glass-inset flex items-center gap-3 rounded-xl p-3">
          <Avatar className="size-10"><AvatarFallback className="bg-accent text-xs font-semibold text-accent-foreground">{destino.iniciais}</AvatarFallback></Avatar>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-foreground">{destino.nome ?? `@${destino.username}`}</div>
            <div className="truncate text-xs text-fg-muted">@{destino.username}</div>
          </div>
          <span className="rounded-full bg-success-50 px-2 py-0.5 text-xs font-semibold text-success">Sem taxa</span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="valor-int">Valor</Label>
        <Input id="valor-int" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="R$ 0,00" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="chave-int">Chave de segurança</Label>
        <Input id="chave-int" type="password" inputMode="numeric" maxLength={6} value={chave} onChange={(e) => setChave(e.target.value)} placeholder="••••••" />
      </div>

      {erro && <p className="text-sm text-destructive" role="alert">{erro}</p>}
      <Button className="w-full" disabled={!destino || enviando || !valor || chave.length < 6} onClick={transferir}>
        {enviando ? 'Transferindo…' : 'Transferir'}
      </Button>
    </div>
  );
}
```
Integrar `TransferenciaInterna` como conteúdo da aba `interna` dentro do `EnviarForm`.

- [ ] **Step 3: Página usa o form** — `app/app/enviar/page.tsx` passa a renderizar `<EnviarForm />` dentro do container glass já existente (sem `onDone` → comportamento inline).

- [ ] **Step 4: tsc + build** → OK.

- [ ] **Step 5: Checagem visual** — `/app/enviar`: aba PIX igual antes; aba interna acha @usuário, mostra card, transfere (testar com 2 contas reais), bloqueia auto-transfer.

- [ ] **Step 6: Commit**
```bash
git add components/enviar/enviar-form.tsx app/app/enviar/page.tsx
git commit -m "feat: EnviarForm compartilhado com aba de transferencia interna"
```

## Task 14: ReceberForm compartilhado (QR + receber interno por @)

**Files:**
- Create: `components/receber/receber-form.tsx`
- Modify: `app/app/receber/page.tsx`

- [ ] **Step 1: Extrair** a lógica de geração de QR da página atual pra `components/receber/receber-form.tsx` (`export default function ReceberForm({ onDone }: { onDone?: () => void })`).

- [ ] **Step 2: Adicionar bloco "Receber interno"** — abaixo do gerador de QR, um bloco que busca `/api/conta/perfil`, mostra `@username` do usuário com botão copiar (`navigator.clipboard.writeText('@'+username)`), texto "peça pra te enviarem por aqui — sem taxa". Bloco em `glass-inset rounded-xl p-4`.

- [ ] **Step 3: Página usa o form** — `app/app/receber/page.tsx` renderiza `<ReceberForm />`.

- [ ] **Step 4: tsc + build** → OK.

- [ ] **Step 5: Checagem visual** — `/app/receber`: gera QR; bloco do @username com copiar.

- [ ] **Step 6: Commit**
```bash
git add components/receber/receber-form.tsx app/app/receber/page.tsx
git commit -m "feat: ReceberForm compartilhado com bloco de @username interno"
```

## Task 15: Triggers — sidebar, bottom-nav e ações rápidas abrem modal

**Files:**
- Modify: `components/app-shell/nav-items.ts`
- Modify: `components/app-shell/sidebar.tsx`
- Modify: `components/app-shell/bottom-nav.tsx`
- Modify: `components/dashboard/acoes-rapidas.tsx`

- [ ] **Step 1: nav-items** — adicionar campo opcional `action` ao `NavItem`:
```ts
export interface NavItem { href: string; label: string; icon: LucideIcon; action?: 'send' | 'receive' }
```
e marcar: `{ href: '/app/receber', label: 'Receber', icon: ArrowDownLeft, action: 'receive' }`, `{ href: '/app/enviar', label: 'Enviar', icon: ArrowUpRight, action: 'send' }`.

- [ ] **Step 2: sidebar** — no `NavLink`, se `item.action`, renderizar `<button onClick={() => action==='send'?openSend():openReceive()}>` (mesmo visual) em vez de `<Link>`. Importar `useModals`. Demais itens seguem `<Link>`.

- [ ] **Step 3: bottom-nav** — idem: itens com `action` viram botão que abre modal (em vez de `<Link>`).

- [ ] **Step 4: acoes-rapidas** — Receber/Enviar viram `<button>` que chama `openReceive()`/`openSend()`; Extrato/Relatórios seguem `<Link>`. Como é client component, importar `useModals`. (O componente hoje é server — adicionar `'use client'` no topo, pois passa a usar hook.)

- [ ] **Step 5: tsc + build** → OK.

- [ ] **Step 6: Checagem visual** — clicar Enviar/Receber em qualquer lugar abre o modal; rotas `/app/enviar` e `/app/receber` ainda abrem por URL.

- [ ] **Step 7: Commit**
```bash
git add components/app-shell/nav-items.ts components/app-shell/sidebar.tsx components/app-shell/bottom-nav.tsx components/dashboard/acoes-rapidas.tsx
git commit -m "feat: triggers de Enviar/Receber abrem modal (paginas como fallback)"
```

## Task 16: Revisão final

- [ ] **Step 1: Suite completa** (Docker/pg up)
Run: `npm test 2>&1 | tail -20`
Expected: tudo verde, incluindo username, backfill, ledger-internal, transferencia-interna, auth.

- [ ] **Step 2: Build**
Run: `npm run build 2>&1 | tail -15`
Expected: sem erros.

- [ ] **Step 3: Checagem visual fim-a-fim** — cadastro com @username; transferência interna entre 2 contas (saldo bate, sem taxa, extrato dos dois, notificação dos dois); modais abrem de qualquer lugar; troca de username 1x em Segurança.

- [ ] **Step 4: Commit final (se sobrou algo)**
```bash
git add -A && git commit -m "chore: transferencia interna + modais + username concluido" || echo "nada a commitar"
```

---

## Self-Review (preenchido na escrita)

**Cobertura do spec:**
- §1 username: schema (T2), domínio (T1), backfill (T3), cadastro (T7), troca 1x (T8), lookup (T4/T6), disponibilidade (T4/T6) ✓
- §2 transferência interna: ledger atômico (T9), service com chave+limite+self+lookup (T10), rota (T11), notificações dois lados (T10) ✓
- §3 modais: Dialog+Provider (T12), forms compartilhados (T13/T14), triggers (T15) ✓
- §4 UX: toggle externo/interno + lookup + sucesso (T13), receber QR + @username (T14) ✓
- Segurança: chave validada server-side (T10), atômico+idempotente (T9), lookup sem PII (T4), self-transfer e não-aprovado bloqueados (T10), limite diário (T9/T10), reservados (T1) ✓

**Placeholder scan:** sem TBD. As instruções de "extrair lógica da página atual" (T13/T14 step1) exigem leitura do arquivo existente — são refactors de extração, com assinatura e comportamento especificados; o código novo (aba interna, bloco @username) está completo.

**Consistência de tipos:** `internalTransfer` args/retorno (T9) batem com o uso em `transferenciaInterna` (T10). `buscarPorUsername` retorna `UsuarioPublico {id,username,nome,iniciais}` (T4) consumido em T10 e T13. `idempotencyKey` base + sufixos `:out`/`:in` consistente entre T9 e os testes. `useModals(): {openSend,openReceive,close}` (T12) usado em T15. `EnviarForm/ReceberForm({onDone?})` (T13/T14) consumidos por T12.

**Ordem de dependência:** T1→T2→T3 (username base); T4→T5→T6→T7→T8 (username feature); T9→T10→T11 (transferência); T13→T14→T12→T15 (UI: forms antes do provider). T16 fecha.
