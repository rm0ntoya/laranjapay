# Plano 7 — Trocar Senha (Configurações > Segurança) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement "trocar senha" (change password) per spec §12.7 Configurações > Segurança: user provides current password + new password, system verifies the current password and updates `users.passwordHash`, exposed via a thin REST route and a form added to the existing `/app/config/seguranca` page.

**Architecture:** Add `changePassword(db, userId, currentPassword, newPassword)` to `src/services/auth.ts` (same module that already has `hashPassword`/`verifyPassword`/`login`/`signup`). Add `POST /api/seguranca/senha` route following the exact same shape as `app/api/seguranca/chave/route.ts` (401 if unauthenticated, 401 if current password wrong, 400 on `DomainError` for weak new password). Extend `app/app/config/seguranca/page.tsx` with a second form section for changing password, following the existing form's state/markup patterns.

**Tech Stack:** Next.js App Router, Drizzle ORM, `@node-rs/argon2` (via existing `hashPassword`/`verifyPassword`), zod, Vitest.

---

### Task 1: `changePassword` service function

**Files:**
- Modify: `src/services/auth.ts`
- Test: `src/services/auth.test.ts`

- [ ] **Step 1: Write the failing tests**

Add to `src/services/auth.test.ts`, inside a new `describe` block near the end of the file (after the existing `signup`/`login` blocks — check the file's existing closing braces and add this as a sibling top-level `describe`):

```typescript
describe('changePassword', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('updates the password hash when the current password is correct', async () => {
    const u = await signup(testDb, { email: 'cp1@b.com', cpf: '529.982.247-25', password: 'SenhaAtual1!' });
    await changePassword(testDb, u.id, 'SenhaAtual1!', 'SenhaNova2!');

    const [row] = await testDb.select().from(users).where(eq(users.id, u.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaNova2!')).toBe(true);
    expect(await verifyPassword(row.passwordHash, 'SenhaAtual1!')).toBe(false);
  });

  it('rejects with DomainError when the current password is wrong', async () => {
    const u = await signup(testDb, { email: 'cp2@b.com', cpf: '390.533.447-05', password: 'SenhaAtual1!' });

    await expect(changePassword(testDb, u.id, 'errada', 'SenhaNova2!'))
      .rejects.toBeInstanceOf(DomainError);

    const [row] = await testDb.select().from(users).where(eq(users.id, u.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaAtual1!')).toBe(true);
  });

  it('rejects with DomainError when the new password is too short', async () => {
    const u = await signup(testDb, { email: 'cp3@b.com', cpf: '111.444.777-35', password: 'SenhaAtual1!' });

    await expect(changePassword(testDb, u.id, 'SenhaAtual1!', 'short'))
      .rejects.toBeInstanceOf(DomainError);

    const [row] = await testDb.select().from(users).where(eq(users.id, u.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaAtual1!')).toBe(true);
  });

  it('rejects with DomainError when the new password equals the current one', async () => {
    const u = await signup(testDb, { email: 'cp4@b.com', cpf: '676.766.040-37', password: 'SenhaAtual1!' });

    await expect(changePassword(testDb, u.id, 'SenhaAtual1!', 'SenhaAtual1!'))
      .rejects.toBeInstanceOf(DomainError);
  });
});
```

Update the file's top imports to include `users` from `@/src/db/schema` and `changePassword` from this module (the import for `eq` already exists):

```typescript
import { hashPassword, verifyPassword, signup, login, changePassword } from '@/src/services/auth';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { ConflictError, DomainError } from '@/src/lib/errors';
import { contas, users } from '@/src/db/schema';
import { eq } from 'drizzle-orm';
```

(Adjust the existing import lines rather than duplicating — `contas` is already imported from `@/src/db/schema`, just add `users` to that same import; `eq` is already imported.)

The four CPFs above (`529.982.247-25`, `390.533.447-05`, `111.444.777-35`, `676.766.040-37`) are valid-checksum CPFs already used elsewhere in this codebase's tests — reuse them as-is, do not invent new ones.

- [ ] **Step 2: Run tests to verify they fail**

Run: `corepack pnpm test -- src/services/auth.test.ts`
Expected: FAIL — `changePassword is not exported` / `not a function`.

- [ ] **Step 3: Implement `changePassword`**

Add to `src/services/auth.ts`, after the existing `login` function:

```typescript
/** Troca a senha do usuário. Exige a senha atual correta; nova senha deve ter >= 8 caracteres e ser diferente da atual. */
export async function changePassword(db: DB, userId: string, currentPassword: string, newPassword: string): Promise<void> {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) throw new DomainError('senha atual incorreta', 'INVALID_CURRENT_PASSWORD');

  if (!(await verifyPassword(u.passwordHash, currentPassword))) {
    throw new DomainError('senha atual incorreta', 'INVALID_CURRENT_PASSWORD');
  }
  if (newPassword.length < 8) {
    throw new DomainError('a nova senha deve ter ao menos 8 caracteres', 'WEAK_PASSWORD');
  }
  if (newPassword === currentPassword) {
    throw new DomainError('a nova senha deve ser diferente da atual', 'SAME_PASSWORD');
  }

  const passwordHash = await hashPassword(newPassword);
  await db.update(users).set({ passwordHash }).where(eq(users.id, userId));
}
```

`eq` is already imported at the top of `src/services/auth.ts` (used by `signup`/`login`). `users` is already imported too. No new imports needed in `src/services/auth.ts` itself.

- [ ] **Step 4: Run tests to verify they pass**

Run: `corepack pnpm test -- src/services/auth.test.ts`
Expected: PASS, all tests in the file green.

- [ ] **Step 5: Type-check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/services/auth.ts src/services/auth.test.ts
git commit -m "feat(auth): adiciona changePassword (troca de senha)"
```

---

### Task 2: `POST /api/seguranca/senha` route

**Files:**
- Create: `app/api/seguranca/senha/route.ts`
- Test: `app/api/seguranca/senha/route.test.ts`

**Context:** Mirror `app/api/seguranca/chave/route.ts` exactly for the auth/error-handling shape (401 unauthenticated via `requireUserId`, then call the service, map `DomainError` to 400 with `{error, code}`, success returns `{ ok: true }`). The session-mocking pattern for the test is the established `sessionStore` pattern (see `app/api/seguranca/chave/route.test.ts` for the exact shape — copy it verbatim, replacing only the endpoint-specific bits).

- [ ] **Step 1: Write the failing test**

Create `app/api/seguranca/senha/route.test.ts`:

```typescript
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';

const sessionStore = { userId: undefined as string | undefined };
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!sessionStore.userId) throw new Error('UNAUTHENTICATED');
    return sessionStore.userId;
  },
}));

import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { users } from '@/src/db/schema';
import { hashPassword, verifyPassword } from '@/src/services/auth';
import { POST } from './route';

describe('POST /api/seguranca/senha', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); sessionStore.userId = undefined; });

  function req(body: unknown) {
    return new Request('http://localhost/api/seguranca/senha', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
  }

  it('returns 401 when not authenticated', async () => {
    const res = await POST(req({ senhaAtual: 'x', novaSenha: 'NovaSenha123' }));
    expect(res.status).toBe(401);
  });

  it('changes the password when the current password is correct', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('SenhaAtual1!') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ senhaAtual: 'SenhaAtual1!', novaSenha: 'SenhaNova2!' }));
    expect(res.status).toBe(200);

    const [row] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(await verifyPassword(row.passwordHash, 'SenhaNova2!')).toBe(true);
  });

  it('returns 401 when the current password is wrong', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('SenhaAtual1!') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ senhaAtual: 'errada', novaSenha: 'SenhaNova2!' }));
    expect(res.status).toBe(401);
  });

  it('returns 400 when the new password is too short', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('SenhaAtual1!') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ senhaAtual: 'SenhaAtual1!', novaSenha: 'short' }));
    expect(res.status).toBe(400);
    const j = await res.json();
    expect(j.code).toBe('WEAK_PASSWORD');
  });

  it('returns 400 when the new password equals the current one', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ passwordHash: await hashPassword('SenhaAtual1!') }).where(eq(users.id, user.id));
    sessionStore.userId = user.id;

    const res = await POST(req({ senhaAtual: 'SenhaAtual1!', novaSenha: 'SenhaAtual1!' }));
    expect(res.status).toBe(400);
    const j = await res.json();
    expect(j.code).toBe('SAME_PASSWORD');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `corepack pnpm test -- app/api/seguranca/senha/route.test.ts`
Expected: FAIL — module `./route` not found.

- [ ] **Step 3: Implement the route**

Create `app/api/seguranca/senha/route.ts`:

```typescript
import { NextResponse } from 'next/server';
import { db } from '@/src/db/client';
import { requireUserId } from '@/src/lib/session';
import { changePassword } from '@/src/services/auth';
import { DomainError } from '@/src/lib/errors';

export async function POST(req: Request) {
  let userId: string;
  try { userId = await requireUserId(); }
  catch { return NextResponse.json({ error: 'não autenticado' }, { status: 401 }); }

  const payload = await req.json().catch(() => ({}));
  const senhaAtual = typeof payload?.senhaAtual === 'string' ? payload.senhaAtual : '';
  const novaSenha = typeof payload?.novaSenha === 'string' ? payload.novaSenha : '';

  try {
    await changePassword(db, userId, senhaAtual, novaSenha);
  } catch (err) {
    if (err instanceof DomainError) {
      const status = err.code === 'INVALID_CURRENT_PASSWORD' ? 401 : 400;
      return NextResponse.json({ error: err.message, code: err.code }, { status });
    }
    throw err;
  }

  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `corepack pnpm test -- app/api/seguranca/senha/route.test.ts`
Expected: PASS, all 5 tests green.

- [ ] **Step 5: Type-check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add app/api/seguranca/senha/route.ts app/api/seguranca/senha/route.test.ts
git commit -m "feat(api): POST /api/seguranca/senha (troca de senha)"
```

---

### Task 3: UI — add "trocar senha" form to `/app/config/seguranca`

**Files:**
- Modify: `app/app/config/seguranca/page.tsx`

**Context:** The existing page (`app/app/config/seguranca/page.tsx`) has one form for "Chave de segurança" (PIN de 6 dígitos). Add a second, independent form section above or below it for "Trocar senha", following the same component patterns (`Button`, `Input`, `Label` from `@/components/ui/*`, same `role="alert"` error pattern, same card styling `rounded-lg border bg-card p-6 shadow-sm`). The two forms are independent — each has its own state, submit handler, error/success messages, and pending flag. No automated test for this task (no existing UI tests for this page); verify manually via `corepack pnpm exec tsc --noEmit` and a dev-server smoke check.

- [ ] **Step 1: Rewrite `app/app/config/seguranca/page.tsx`**

Replace the entire file with:

```tsx
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function SegurancaPage() {
  const router = useRouter();

  // --- Trocar senha ---
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmSenha, setConfirmSenha] = useState('');
  const [senhaError, setSenhaError] = useState<string | null>(null);
  const [senhaSuccess, setSenhaSuccess] = useState(false);
  const [senhaPending, setSenhaPending] = useState(false);

  async function onSubmitSenha(e: React.FormEvent) {
    e.preventDefault();
    setSenhaError(null);
    setSenhaSuccess(false);

    if (novaSenha.length < 8) { setSenhaError('A nova senha deve ter ao menos 8 caracteres.'); return; }
    if (novaSenha !== confirmSenha) { setSenhaError('As senhas não coincidem.'); return; }
    if (novaSenha === senhaAtual) { setSenhaError('A nova senha deve ser diferente da atual.'); return; }

    setSenhaPending(true);
    const res = await fetch('/api/seguranca/senha', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ senhaAtual, novaSenha }),
    });
    setSenhaPending(false);

    if (!res.ok) { const j = await res.json().catch(() => ({})); setSenhaError(j.error ?? 'erro ao trocar senha'); return; }
    setSenhaSuccess(true);
    setSenhaAtual(''); setNovaSenha(''); setConfirmSenha('');
  }

  // --- Chave de segurança ---
  const [password, setPassword] = useState('');
  const [key, setKey] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!/^\d{6}$/.test(key)) { setError('A chave deve ter exatamente 6 dígitos.'); return; }
    if (key !== confirm) { setError('As chaves não coincidem.'); return; }

    setPending(true);
    const res = await fetch('/api/seguranca/chave', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password, key }),
    });
    setPending(false);

    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error ?? 'erro ao definir chave'); return; }
    setSuccess(true);
    setPassword(''); setKey(''); setConfirm('');
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-6 p-6">
      <h1 className="text-2xl font-bold">Segurança</h1>

      <form onSubmit={onSubmitSenha} className="w-full space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Trocar senha</h2>
        <div className="space-y-1.5">
          <Label htmlFor="senha-atual">Senha atual</Label>
          <Input id="senha-atual" type="password" required value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="nova-senha">Nova senha</Label>
          <Input id="nova-senha" type="password" required minLength={8} value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-senha">Confirmar nova senha</Label>
          <Input id="confirm-senha" type="password" required minLength={8} value={confirmSenha} onChange={(e) => setConfirmSenha(e.target.value)} />
        </div>
        {senhaError && <p role="alert" className="text-sm text-destructive">{senhaError}</p>}
        {senhaSuccess && <p className="text-sm text-success">Senha alterada com sucesso.</p>}
        <Button type="submit" disabled={senhaPending} className="w-full" size="lg">
          {senhaPending ? 'Salvando…' : 'Trocar senha'}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        PIN de 6 dígitos exigido para confirmar envios PIX. Diferente da sua senha de login.
      </p>
      <form onSubmit={onSubmit} className="w-full space-y-4 rounded-lg border bg-card p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Chave de segurança</h2>
        <div className="space-y-1.5">
          <Label htmlFor="password">Senha atual</Label>
          <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="key">Nova chave (6 dígitos)</Label>
          <Input id="key" inputMode="numeric" maxLength={6} required value={key} onChange={(e) => setKey(e.target.value.replace(/\D/g, ''))} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">Confirmar chave</Label>
          <Input id="confirm" inputMode="numeric" maxLength={6} required value={confirm} onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ''))} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {success && <p className="text-sm text-success">Chave de segurança salva.</p>}
        <Button type="submit" disabled={pending} className="w-full" size="lg">
          {pending ? 'Salvando…' : 'Salvar chave'}
        </Button>
        <Button type="button" variant="outline" className="w-full" onClick={() => router.push('/app/enviar')}>
          Ir para enviar PIX
        </Button>
      </form>
    </main>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Run full test suite (regression check)**

Run: `corepack pnpm test`
Expected: all tests pass (no UI tests for this page, but confirms nothing else broke).

- [ ] **Step 4: Commit**

```bash
git add app/app/config/seguranca/page.tsx
git commit -m "feat(ui): formulário de troca de senha em /app/config/seguranca"
```

---

### Task 4: Dashboard link to `/app/config/seguranca`

**Files:**
- Modify: `app/app/page.tsx`

**Context:** `/app/config/seguranca` currently exists but is not linked from the dashboard (`app/app/page.tsx`). Add a link to it, following the same pattern as the existing Relatórios/Extrato links (icon + title + subtitle, `Link` with the established hover classes). Use the `Shield` icon from `lucide-react` (already a dependency, used elsewhere for security-style icons across the lucide set).

- [ ] **Step 1: Add the import and link**

In `app/app/page.tsx`, update the lucide-react import (currently `import { ArrowDownLeft, ArrowUpRight, Receipt, BarChart3 } from 'lucide-react';`) to:

```tsx
import { ArrowDownLeft, ArrowUpRight, Receipt, BarChart3, Shield } from 'lucide-react';
```

Add a new `Link` block after the Relatórios link and before `</main>`:

```tsx
      <Link
        href="/app/config/seguranca"
        className="mt-3 flex items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-accent"
      >
        <Shield className="size-6 text-muted-foreground" />
        <div>
          <p className="font-medium">Segurança</p>
          <p className="text-sm text-muted-foreground">Trocar senha e chave de segurança</p>
        </div>
      </Link>
```

- [ ] **Step 2: Type-check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add app/app/page.tsx
git commit -m "feat(ui): dashboard link to /app/config/seguranca"
```

---

### Task 5: Final verification

**Files:** none (verification only)

- [ ] **Step 1: Run full test suite**

Run: `corepack pnpm test`
Expected: all tests pass — previous total was 149/149 across 28 files; this plan adds 4 tests to `src/services/auth.test.ts` and 5 tests to `app/api/seguranca/senha/route.test.ts`, so expect 158/158 across 29 files.

- [ ] **Step 2: Run coverage**

Run: `corepack pnpm test:cov`
Expected: coverage stays at or above the Plano 6 baseline (90.75% statements / 82.21% branches / 87.37% functions / 94.87% lines). New code (service function + route) is fully covered by tests; the only uncovered lines should be pre-existing ones.

- [ ] **Step 3: Final type-check**

Run: `corepack pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Dispatch a final whole-implementation code reviewer subagent**

Review Tasks 1-4 as a whole, focusing on:
- `changePassword` in `src/services/auth.ts` never logs or returns the plaintext password, and uses the existing `hashPassword`/`verifyPassword` helpers (no custom crypto).
- `app/api/seguranca/senha/route.ts` maps `INVALID_CURRENT_PASSWORD` to 401 (not 400) and other `DomainError`s to 400, consistent with how `app/api/seguranca/chave/route.ts` and `app/api/transacoes/route.ts` handle auth-vs-validation errors.
- No timing side-channel regression: `changePassword` always calls `db.select().from(users).where(eq(users.id, userId))` for a userId that is already known-valid (comes from `requireUserId()`), so the "user not found" branch is defense-in-depth only, not a new enumeration vector — confirm this reasoning holds.
- `app/app/config/seguranca/page.tsx`'s two forms have independent state and don't share variable names that could collide (e.g., both forms must not both declare `error`/`pending`/etc. — verify the new form uses distinct names like `senhaError`/`senhaPending`).
- Dashboard link in `app/app/page.tsx` uses a valid `lucide-react` export (`Shield`) and matches the existing link markup pattern exactly.

- [ ] **Step 5: Final commit if fixes are made**

If the reviewer finds fixable issues, fix them, re-run `corepack pnpm test && corepack pnpm exec tsc --noEmit`, and commit.
