# Email, Verificação de Conta e Gating Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Verificação de conta por email (código 6 dígitos via SMTP), reset de senha por código, e gating que deixa o usuário entrar no dashboard mas bloqueia ações de dinheiro até email + KYC verificados.

**Architecture:** Serviço de verificação (códigos hasheados, expiração, tentativas) + infra SMTP (nodemailer + templates HTML). Gate de ações via `requireVerified()` nas server fns + UI (banner, primeiros passos, botões desabilitados). Gate de `/app` afrouxado para só exigir login.

**Tech Stack:** TanStack Start, Drizzle/Postgres, nodemailer, hash-wasm (argon2 já usado), input-otp, framer-motion, Vitest.

**Spec:** `docs/superpowers/specs/2026-06-19-email-verificacao-gating-design.md`

**Convenções:**
- Testes DB: `node_modules/.bin/vitest run <file>` (NÃO pnpm). Postgres de teste docker `ultrapay-pg` :5432 (`docker start ultrapay-pg` se parado).
- Migrations: editar schema → `node_modules/.bin/drizzle-kit generate`; `ensureMigrated()` aplica no test DB. **Tornar a migration idempotente** (`CREATE TABLE IF NOT EXISTS`, guardas) como feito na 0011 — ver nota no T1.
- Hashing de senha: `hashPassword`/`verifyPassword` de `@/services/auth`.
- Erros: `DomainError` de `@/lib/errors`.
- Server fns: padrão `createServerFn` + `requireUserId` de `@/lib/session` + `getDb()` de `@/lib/server/db.server` (imports dinâmicos).

---

## File Structure

**Criar:**
- `src/db/schema/verification.ts` — tabela `verification_codes` + enum.
- `src/services/verification.ts` — geração/validação de códigos; reset de senha.
- `src/services/verification.test.ts`
- `src/lib/verification-gate.ts` — `isFullyVerified`, `requireVerified`.
- `src/lib/verification-gate.test.ts`
- `src/lib/email/smtp.ts` — transporter nodemailer.
- `src/lib/email/templates.ts` — HTML branded.
- `src/lib/email/templates.test.ts`
- `src/lib/email/send.ts` — `sendVerificationEmail`, `sendPasswordResetEmail`.
- `src/lib/api/verification.functions.ts` — server fns.
- `src/components/app/EmailVerifyDialog.tsx`
- `src/components/app/VerificationBanner.tsx`
- `src/components/app/PrimeirosPassos.tsx`

**Modificar:**
- `src/db/schema/users.ts` — `emailVerified`, `emailVerifiedAt`.
- `src/db/schema/index.ts` — export verification.
- `src/test/db.ts` — truncate `verification_codes`.
- `src/services/auth.ts` — exportar helper de troca de senha (reuso no reset).
- `src/lib/api/auth.functions.ts` — disparar email de verificação no signup; `getUserIdFn` retornar `emailVerified`.
- `src/routes/app.tsx` — afrouxar gate.
- Server fns de dinheiro — `requireVerified()`: `src/lib/api/cobranca.functions.ts`, `envio.functions.ts`, `crypto.functions.ts` (e demais listadas no T7).
- `src/components/app/AppShell.tsx` — montar `VerificationBanner`.
- `src/routes/app.index.tsx` — montar `PrimeirosPassos`.
- `src/components/auth/AuthCard.tsx` — fluxo "esqueci a senha".
- `src/routes/app.config.seguranca.tsx` — "Alterar senha".

---

## Phase 1 — Schema

### Task 1: Schema (emailVerified + verification_codes) + migration

**Files:**
- Modify: `src/db/schema/users.ts`
- Create: `src/db/schema/verification.ts`
- Modify: `src/db/schema/index.ts`, `src/test/db.ts`

- [ ] **Step 1: Adicionar campos em `users.ts`.** No objeto `users`, após `kycStatus`:

```ts
  emailVerified: boolean('email_verified').notNull().default(false),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
```
(`boolean` e `timestamp` já estão importados no arquivo.)

- [ ] **Step 2: Criar `src/db/schema/verification.ts`**

```ts
import { pgTable, uuid, text, integer, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { users } from './users';

export const verificationKind = pgEnum('verification_kind', ['email_verify', 'password_reset']);

export const verificationCodes = pgTable('verification_codes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  kind: verificationKind('kind').notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  attempts: integer('attempts').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUserKind: index('verification_user_kind_idx').on(t.userId, t.kind),
}));

export type VerificationCode = typeof verificationCodes.$inferSelect;
```

- [ ] **Step 3: Exportar** — adicionar ao final de `src/db/schema/index.ts`:
```ts
export * from './verification';
```

- [ ] **Step 4: Gerar migration**

Run: `node_modules/.bin/drizzle-kit generate`
Expected: nova migration com `ALTER TABLE "users" ADD COLUMN "email_verified"`, `ADD COLUMN "email_verified_at"`, `CREATE TYPE "verification_kind"`, `CREATE TABLE "verification_codes"`.

- [ ] **Step 5: Tornar a migration idempotente.** Abrir o arquivo `.sql` gerado em `migrations/` e: trocar `CREATE TABLE "verification_codes"` por `CREATE TABLE IF NOT EXISTS "verification_codes"`; trocar cada `ADD COLUMN "x"` por `ADD COLUMN IF NOT EXISTS "x"`; envolver o `CREATE TYPE ...;` e cada `ALTER TABLE ... ADD CONSTRAINT ...;` em `DO $do$ BEGIN <stmt>; EXCEPTION WHEN duplicate_object THEN null; END $do$;`; trocar `CREATE INDEX "x"` por `CREATE INDEX IF NOT EXISTS "x"`.

- [ ] **Step 6: Registrar no truncate.** Em `src/test/db.ts`, adicionar `verification_codes` à lista do `TRUNCATE TABLE` (antes de `users`):
```
      audit_log, webhook_eventos, verification_codes,
      crypto_ledger_entries, crypto_transactions, crypto_wallets,
```

- [ ] **Step 7: Validar migration aplica.** Recriar schema de teste e rodar um teste DB existente:

Run: `docker exec ultrapay-pg psql -U postgres -d ultrapay_test -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;" && node_modules/.bin/vitest run src/services/auth.test.ts`
Expected: PASS (migrations aplicam do zero).

- [ ] **Step 8: Commit**

```bash
git add src/db/schema/users.ts src/db/schema/verification.ts src/db/schema/index.ts src/test/db.ts migrations/
git commit -m "feat(verificacao): schema emailVerified + verification_codes"
```

---

## Phase 2 — Serviço de verificação

### Task 2: requestEmailCode + confirmEmailCode (TDD)

**Files:**
- Create: `src/services/verification.ts`, `src/services/verification.test.ts`

- [ ] **Step 1: Escrever teste falhando**

```ts
// src/services/verification.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { requestEmailCode, confirmEmailCode } from '@/services/verification';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('email verification', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('gera código de 6 dígitos e confirma, marcando emailVerified', async () => {
    const { user } = await createUser();
    const { code } = await requestEmailCode(testDb, user.id);
    expect(code).toMatch(/^\d{6}$/);
    const r = await confirmEmailCode(testDb, user.id, code);
    expect(r.ok).toBe(true);
    const [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.emailVerified).toBe(true);
    expect(u.emailVerifiedAt).not.toBeNull();
  });

  it('rejeita código errado e conta tentativa', async () => {
    const { user } = await createUser();
    await requestEmailCode(testDb, user.id);
    const r = await confirmEmailCode(testDb, user.id, '000000');
    expect(r.ok).toBe(false);
  });

  it('invalida após exceder tentativas', async () => {
    const { user } = await createUser();
    const { code } = await requestEmailCode(testDb, user.id);
    for (let i = 0; i < 5; i++) await confirmEmailCode(testDb, user.id, '111111');
    const r = await confirmEmailCode(testDb, user.id, code); // código certo, mas já travado
    expect(r.ok).toBe(false);
  });

  it('novo pedido invalida o código anterior', async () => {
    const { user } = await createUser();
    const first = await requestEmailCode(testDb, user.id);
    await requestEmailCode(testDb, user.id);
    const r = await confirmEmailCode(testDb, user.id, first.code);
    expect(r.ok).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node_modules/.bin/vitest run src/services/verification.test.ts`
Expected: FAIL — módulo inexistente.

- [ ] **Step 3: Implementar `src/services/verification.ts`**

```ts
import { createHash } from 'node:crypto';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { verificationCodes, users } from '@/db/schema';

const TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function genCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}
function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

type Kind = 'email_verify' | 'password_reset';

/** Gera um código novo, invalida (consome) os anteriores não-usados do mesmo kind. Retorna o código em claro (para o email). */
export async function issueCode(db: DB, userId: string, kind: Kind): Promise<string> {
  await db.update(verificationCodes)
    .set({ consumedAt: new Date() })
    .where(and(eq(verificationCodes.userId, userId), eq(verificationCodes.kind, kind), isNull(verificationCodes.consumedAt)));
  const code = genCode();
  await db.insert(verificationCodes).values({
    userId, kind, codeHash: hashCode(code), expiresAt: new Date(Date.now() + TTL_MS),
  });
  return code;
}

/** Valida o código mais recente não-consumido do kind. Incrementa attempts; trava em MAX_ATTEMPTS. */
export async function checkCode(db: DB, userId: string, kind: Kind, code: string): Promise<boolean> {
  const [row] = await db.select().from(verificationCodes)
    .where(and(eq(verificationCodes.userId, userId), eq(verificationCodes.kind, kind), isNull(verificationCodes.consumedAt)))
    .orderBy(desc(verificationCodes.createdAt));
  if (!row) return false;
  if (row.expiresAt.getTime() < Date.now()) return false;
  if (row.attempts >= MAX_ATTEMPTS) return false;
  await db.update(verificationCodes).set({ attempts: row.attempts + 1 }).where(eq(verificationCodes.id, row.id));
  if (row.attempts + 1 > MAX_ATTEMPTS) return false;
  if (hashCode(code) !== row.codeHash) return false;
  await db.update(verificationCodes).set({ consumedAt: new Date() }).where(eq(verificationCodes.id, row.id));
  return true;
}

export async function requestEmailCode(db: DB, userId: string): Promise<{ code: string }> {
  return { code: await issueCode(db, userId, 'email_verify') };
}

export async function confirmEmailCode(db: DB, userId: string, code: string): Promise<{ ok: boolean }> {
  const ok = await checkCode(db, userId, 'email_verify', code);
  if (ok) {
    await db.update(users).set({ emailVerified: true, emailVerifiedAt: new Date() }).where(eq(users.id, userId));
  }
  return { ok };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `node_modules/.bin/vitest run src/services/verification.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/verification.ts src/services/verification.test.ts
git commit -m "feat(verificacao): requestEmailCode + confirmEmailCode"
```

---

### Task 3: Reset de senha (TDD)

**Files:**
- Modify: `src/services/verification.ts`, `src/services/verification.test.ts`

- [ ] **Step 1: Escrever teste falhando** (append)

```ts
import { requestPasswordReset, confirmPasswordReset } from '@/services/verification';
import { verifyPassword } from '@/services/auth';

describe('password reset', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('email inexistente: resposta genérica sem código', async () => {
    const r = await requestPasswordReset(testDb, 'naoexiste@x.com');
    expect(r.code).toBeNull();
  });

  it('email existente: gera código e troca a senha', async () => {
    const { user } = await createUser();
    const r = await requestPasswordReset(testDb, user.email);
    expect(r.code).toMatch(/^\d{6}$/);
    const res = await confirmPasswordReset(testDb, user.email, r.code!, 'novaSenha123');
    expect(res.ok).toBe(true);
    const [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(await verifyPassword(u.passwordHash, 'novaSenha123')).toBe(true);
  });

  it('código errado não troca a senha', async () => {
    const { user } = await createUser();
    await requestPasswordReset(testDb, user.email);
    const res = await confirmPasswordReset(testDb, user.email, '000000', 'x12345678');
    expect(res.ok).toBe(false);
  });
});
```

> Nota: `createUser` cria `email: userN@test.com`. Use `user.email`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `node_modules/.bin/vitest run src/services/verification.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar** (append em `verification.ts`)

```ts
import { hashPassword } from '@/services/auth';

async function findUserByEmail(db: DB, email: string) {
  const [u] = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase()));
  return u ?? null;
}

/** Sempre retorna genérico ao chamador externo. `code` é null se o email não existe (não envie nada). */
export async function requestPasswordReset(db: DB, email: string): Promise<{ code: string | null; userId: string | null }> {
  const u = await findUserByEmail(db, email);
  if (!u) return { code: null, userId: null };
  return { code: await issueCode(db, u.id, 'password_reset'), userId: u.id };
}

export async function confirmPasswordReset(db: DB, email: string, code: string, newPassword: string): Promise<{ ok: boolean }> {
  const u = await findUserByEmail(db, email);
  if (!u) return { ok: false };
  const ok = await checkCode(db, u.id, 'password_reset', code);
  if (!ok) return { ok: false };
  await db.update(users).set({ passwordHash: await hashPassword(newPassword) }).where(eq(users.id, u.id));
  return { ok: true };
}
```

> Atenção: `createUser` insere email como `userN@test.com` (minúsculo) — `findUserByEmail` faz `.toLowerCase()`. OK.

- [ ] **Step 4: Rodar e ver passar**

Run: `node_modules/.bin/vitest run src/services/verification.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/verification.ts src/services/verification.test.ts
git commit -m "feat(verificacao): reset de senha por código (anti-enumeração)"
```

---

### Task 4: Gate de verificação (TDD)

**Files:**
- Create: `src/lib/verification-gate.ts`, `src/lib/verification-gate.test.ts`

- [ ] **Step 1: Escrever teste falhando**

```ts
// src/lib/verification-gate.test.ts
import { describe, it, expect } from 'vitest';
import { isFullyVerified, requireVerified } from '@/lib/verification-gate';
import { DomainError } from '@/lib/errors';

const base = { emailVerified: true, kycStatus: 'approved' as const };

describe('isFullyVerified', () => {
  it('true só com email verificado E kyc approved', () => {
    expect(isFullyVerified(base)).toBe(true);
    expect(isFullyVerified({ ...base, emailVerified: false })).toBe(false);
    expect(isFullyVerified({ ...base, kycStatus: 'pending' })).toBe(false);
  });
});

describe('requireVerified', () => {
  it('não lança quando verificado', () => {
    expect(() => requireVerified(base)).not.toThrow();
  });
  it('lança NOT_VERIFIED quando incompleto', () => {
    try { requireVerified({ ...base, emailVerified: false }); expect.fail('deveria lançar'); }
    catch (e) { expect(e).toBeInstanceOf(DomainError); expect((e as DomainError).code).toBe('NOT_VERIFIED'); }
  });
});
```

> Confirme que `DomainError` tem propriedade `code` (é o padrão do projeto — `new DomainError(msg, 'CODE')`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `node_modules/.bin/vitest run src/lib/verification-gate.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar `src/lib/verification-gate.ts`**

```ts
import { DomainError } from '@/lib/errors';

export interface VerifiableUser {
  emailVerified: boolean;
  kycStatus: 'pending' | 'in_review' | 'approved' | 'rejected';
}

export function isFullyVerified(u: VerifiableUser): boolean {
  return u.emailVerified === true && u.kycStatus === 'approved';
}

/** Lança NOT_VERIFIED se a conta não estiver com email + KYC completos. */
export function requireVerified(u: VerifiableUser): void {
  if (!isFullyVerified(u)) {
    throw new DomainError('Verifique seu email e documentos para usar esta ação.', 'NOT_VERIFIED');
  }
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `node_modules/.bin/vitest run src/lib/verification-gate.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/verification-gate.ts src/lib/verification-gate.test.ts
git commit -m "feat(verificacao): gate isFullyVerified/requireVerified"
```

---

## Phase 3 — Email (SMTP)

### Task 5: smtp + templates + send

**Files:**
- Create: `src/lib/email/smtp.ts`, `src/lib/email/templates.ts`, `src/lib/email/templates.test.ts`, `src/lib/email/send.ts`

- [ ] **Step 1: Instalar nodemailer**

Run: `node_modules/.bin/pnpm add nodemailer && node_modules/.bin/pnpm add -D @types/nodemailer` — se falhar por causa do hook pnpm, usar `npm install nodemailer @types/nodemailer`.
Expected: adicionado ao `package.json`.

- [ ] **Step 2: Teste dos templates** `src/lib/email/templates.test.ts`

```ts
import { describe, it, expect } from 'vitest';
import { verificationEmail, passwordResetEmail } from '@/lib/email/templates';

describe('templates', () => {
  it('verificationEmail inclui o código e o assunto', () => {
    const t = verificationEmail('123456');
    expect(t.subject).toMatch(/verifi/i);
    expect(t.html).toContain('123456');
    expect(t.html).toContain('LaranjaPay');
  });
  it('passwordResetEmail inclui o código', () => {
    const t = passwordResetEmail('654321');
    expect(t.subject).toMatch(/senha/i);
    expect(t.html).toContain('654321');
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `node_modules/.bin/vitest run src/lib/email/templates.test.ts`
Expected: FAIL.

- [ ] **Step 4: Implementar `src/lib/email/templates.ts`**

```ts
export interface EmailContent { subject: string; html: string; text: string; }

const ORANGE = '#E25A12';

function shell(title: string, intro: string, code: string, footer: string): string {
  return `<!doctype html><html><body style="margin:0;background:#f5f5f5;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:32px 0;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#fff;border-radius:16px;overflow:hidden;border:1px solid #eee;">
        <tr><td style="background:${ORANGE};padding:24px 32px;">
          <span style="color:#fff;font-size:20px;font-weight:800;letter-spacing:-0.5px;">🍊 LaranjaPay</span>
        </td></tr>
        <tr><td style="padding:32px;">
          <h1 style="margin:0 0 8px;font-size:20px;color:#1a1a1a;">${title}</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#555;">${intro}</p>
          <div style="text-align:center;margin:8px 0 24px;">
            <div style="display:inline-block;background:#fff7f2;border:1px solid ${ORANGE}33;border-radius:12px;padding:18px 28px;">
              <span style="font-size:34px;font-weight:800;letter-spacing:8px;color:${ORANGE};font-family:monospace;">${code}</span>
            </div>
          </div>
          <p style="margin:0;font-size:12px;color:#999;">${footer}</p>
        </td></tr>
        <tr><td style="padding:16px 32px;border-top:1px solid #f0f0f0;">
          <p style="margin:0;font-size:11px;color:#aaa;">© ${new Date().getFullYear()} LaranjaPay. Este é um email automático.</p>
        </td></tr>
      </table>
    </td></tr>
  </table></body></html>`;
}

export function verificationEmail(code: string): EmailContent {
  return {
    subject: 'Verifique seu email — LaranjaPay',
    html: shell('Confirme seu email', 'Use o código abaixo para verificar sua conta LaranjaPay. Ele expira em 15 minutos.', code, 'Se você não criou esta conta, ignore este email.'),
    text: `Seu código de verificação LaranjaPay: ${code} (expira em 15 minutos).`,
  };
}

export function passwordResetEmail(code: string): EmailContent {
  return {
    subject: 'Redefinição de senha — LaranjaPay',
    html: shell('Redefinir senha', 'Use o código abaixo para redefinir sua senha. Ele expira em 15 minutos.', code, 'Se você não solicitou, ignore este email — sua senha segue a mesma.'),
    text: `Seu código de redefinição de senha LaranjaPay: ${code} (expira em 15 minutos).`,
  };
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `node_modules/.bin/vitest run src/lib/email/templates.test.ts`
Expected: PASS.

- [ ] **Step 6: Implementar `src/lib/email/smtp.ts`**

```ts
import nodemailer, { type Transporter } from 'nodemailer';

let cached: Transporter | null = null;

export function getTransporter(): Transporter {
  if (cached) return cached;
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) throw new Error('SMTP não configurado (SMTP_HOST/USER/PASS)');
  cached = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
  return cached;
}

export function smtpFrom(): string {
  return process.env.SMTP_FROM ?? 'LaranjaPay <no-reply@laranja.site>';
}
```

- [ ] **Step 7: Implementar `src/lib/email/send.ts`**

```ts
import type { EmailContent } from './templates';

async function deliver(to: string, content: EmailContent): Promise<void> {
  const { getTransporter, smtpFrom } = await import('./smtp');
  const t = getTransporter();
  await t.sendMail({ from: smtpFrom(), to, subject: content.subject, html: content.html, text: content.text });
}

export async function sendVerificationEmail(to: string, code: string): Promise<void> {
  const { verificationEmail } = await import('./templates');
  await deliver(to, verificationEmail(code));
}

export async function sendPasswordResetEmail(to: string, code: string): Promise<void> {
  const { passwordResetEmail } = await import('./templates');
  await deliver(to, passwordResetEmail(code));
}
```

- [ ] **Step 8: Verificar bundle (nodemailer no Nitro).**

Run: `node_modules/.bin/vite build 2>&1 | tail -8`
Expected: `✓ built`. **Se** falhar com erro de resolução do nodemailer no Nitro, adicionar em `vite.config.ts` no bloco `nitro`: `rollupConfig: { external: ['nodemailer'] }` e rebuildar.

- [ ] **Step 9: Commit**

```bash
git add src/lib/email/ package.json pnpm-lock.yaml vite.config.ts
git commit -m "feat(email): SMTP nodemailer + templates HTML branded"
```

---

## Phase 4 — Server functions + wiring

### Task 6: verification.functions.ts

**Files:**
- Create: `src/lib/api/verification.functions.ts`

- [ ] **Step 1: Implementar as server fns**

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const requestEmailCodeFn = createServerFn({ method: 'POST' }).handler(async () => {
  const { requireUserId } = await import('@/lib/session');
  const userId = await requireUserId();
  const { getDb } = await import('@/lib/server/db.server');
  const { getRequestHeaders } = await import('@tanstack/react-start/server');
  const { checkRateLimit, clientIpFrom } = await import('@/lib/server/rate-limit');
  const { DomainError } = await import('@/lib/errors');
  const ip = clientIpFrom(getRequestHeaders());
  if (!checkRateLimit(`email-code:${ip}`, { limit: 5, windowMs: 60_000 })) {
    throw new DomainError('Muitas tentativas, aguarde um instante.', 'RATE_LIMITED');
  }
  const db = getDb();
  const { requestEmailCode } = await import('@/services/verification');
  const { users } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u) throw new DomainError('Usuário não encontrado', 'NOT_FOUND');
  const { code } = await requestEmailCode(db, userId);
  try {
    const { sendVerificationEmail } = await import('@/lib/email/send');
    await sendVerificationEmail(u.email, code);
  } catch (err) {
    console.error('[email] falha ao enviar verificação', String(err));
  }
  return { ok: true as const };
});

export const confirmEmailCodeFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ code: z.string().length(6) }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { confirmEmailCode } = await import('@/services/verification');
    return confirmEmailCode(getDb(), userId, data.code);
  });

export const getVerificationStatusFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getUserId } = await import('@/lib/session');
  const userId = await getUserId();
  if (!userId) return { emailVerified: false, kycApproved: false, loggedIn: false };
  const { getDb } = await import('@/lib/server/db.server');
  const { users } = await import('@/db/schema');
  const { eq } = await import('drizzle-orm');
  const [u] = await getDb().select({ ev: users.emailVerified, kyc: users.kycStatus, email: users.email }).from(users).where(eq(users.id, userId));
  return { emailVerified: !!u?.ev, kycApproved: u?.kyc === 'approved', loggedIn: true, email: u?.email ?? null };
});

export const requestPasswordResetFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ email: z.string().email() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getRequestHeaders } = await import('@tanstack/react-start/server');
    const { checkRateLimit, clientIpFrom } = await import('@/lib/server/rate-limit');
    const ip = clientIpFrom(getRequestHeaders());
    // rate-limit silencioso (sempre genérico)
    if (checkRateLimit(`pwd-reset:${ip}`, { limit: 5, windowMs: 60_000 })) {
      const { requestPasswordReset } = await import('@/services/verification');
      const { code } = await requestPasswordReset(getDb(), data.email);
      if (code) {
        try {
          const { sendPasswordResetEmail } = await import('@/lib/email/send');
          await sendPasswordResetEmail(data.email, code);
        } catch (err) {
          console.error('[email] falha ao enviar reset', String(err));
        }
      }
    }
    return { ok: true as const }; // sempre genérico (anti-enumeração)
  });

export const confirmPasswordResetFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ email: z.string().email(), code: z.string().length(6), newPassword: z.string().min(8) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { confirmPasswordReset } = await import('@/services/verification');
    return confirmPasswordReset(getDb(), data.email, data.code, data.newPassword);
  });

export const changePasswordFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ current: z.string().min(1), newPassword: z.string().min(8) }))
  .handler(async ({ data }) => {
    const { requireUserId } = await import('@/lib/session');
    const userId = await requireUserId();
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const { verifyPassword, hashPassword } = await import('@/services/auth');
    const { DomainError } = await import('@/lib/errors');
    const db = getDb();
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    if (!u || !(await verifyPassword(u.passwordHash, data.current))) {
      throw new DomainError('Senha atual incorreta.', 'INVALID_PASSWORD');
    }
    await db.update(users).set({ passwordHash: await hashPassword(data.newPassword) }).where(eq(users.id, userId));
    return { ok: true as const };
  });
```

> Confirme os nomes em `@/lib/server/rate-limit` (`checkRateLimit`, `clientIpFrom`) — são os usados em `auth.functions.ts`.

- [ ] **Step 2: Typecheck**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -c 'error TS'` → `0`.

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/verification.functions.ts
git commit -m "feat(verificacao): server fns (código/reset/status/troca de senha)"
```

---

### Task 7: Wiring — signup dispara email, gate afrouxa, ações exigem verificação

**Files:**
- Modify: `src/lib/api/auth.functions.ts`, `src/routes/app.tsx`, `src/lib/api/cobranca.functions.ts`, `src/lib/api/envio.functions.ts`, `src/lib/api/crypto.functions.ts`

- [ ] **Step 1: Signup dispara verificação.** Em `auth.functions.ts`, no `signupFn` handler, após `await setSession(u.id);` e antes do `return`:

```ts
    try {
      const { requestEmailCode } = await import('@/services/verification');
      const { sendVerificationEmail } = await import('@/lib/email/send');
      const { code } = await requestEmailCode(getDb(), u.id);
      await sendVerificationEmail(u.email, code);
    } catch (err) {
      console.error('[signup] falha ao enviar email de verificação', String(err));
    }
```
(Use a mesma instância `getDb()` já importada no handler; `u.email` vem do signup.)

- [ ] **Step 2: `getUserIdFn` retorna emailVerified.** Em `auth.functions.ts`, no `getUserIdFn`, incluir `emailVerified` no select e retorno:

```ts
  const [u] = await getDb()
    .select({ kycStatus: users.kycStatus, emailVerified: users.emailVerified })
    .from(users)
    .where(eq(users.id, userId));
  return { userId, kycStatus: (u?.kycStatus ?? null) as string | null, emailVerified: !!u?.emailVerified };
```

- [ ] **Step 3: Afrouxar gate `/app`.** Em `src/routes/app.tsx`, trocar o `beforeLoad`:

```ts
  beforeLoad: async () => {
    const { userId } = await getUserIdFn();
    if (!userId) throw redirect({ to: "/auth" });
    // KYC/email não bloqueiam mais a entrada — viram "primeiros passos" e gate de ações.
  },
```

- [ ] **Step 4: Helper de gate nas server fns de dinheiro.** Criar um pequeno helper reutilizável e aplicá-lo. Em CADA uma das fns abaixo, no início do handler (após `requireUserId`), inserir:

```ts
    const { requireVerified } = await import('@/lib/verification-gate');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const [vu] = await getDb().select({ emailVerified: users.emailVerified, kycStatus: users.kycStatus }).from(users).where(eq(users.id, userId));
    requireVerified({ emailVerified: !!vu?.emailVerified, kycStatus: (vu?.kycStatus ?? 'pending') as any });
```

Aplicar em: `criarCobrancaFn` (`cobranca.functions.ts`), `criarEnvioFn` (`envio.functions.ts`), `requestDepositFn` + `requestCryptoChargeFn` + `requestWithdrawFn` + `convertExecuteFn` (`crypto.functions.ts`). Onde o handler ainda não resolve `userId`, garantir `const userId = await requireUserId();` antes.

> Cada fn já importa/resolve `getDb()` e `requireUserId` no seu padrão — siga o existente do arquivo. Não duplique imports já presentes.

- [ ] **Step 5: Typecheck + build**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -c 'error TS'` → `0`; `node_modules/.bin/vite build 2>&1 | tail -3` → `✓ built`.

- [ ] **Step 6: Commit**

```bash
git add src/lib/api/auth.functions.ts src/routes/app.tsx src/lib/api/cobranca.functions.ts src/lib/api/envio.functions.ts src/lib/api/crypto.functions.ts
git commit -m "feat(verificacao): signup envia código, gate /app afrouxado, ações exigem verificação"
```

---

## Phase 5 — UI

### Task 8: EmailVerifyDialog (OTP)

**Files:**
- Create: `src/components/app/EmailVerifyDialog.tsx`

**Contexto:** `src/components/ui/input-otp.tsx` exporta `InputOTP`, `InputOTPGroup`, `InputOTPSlot` (padrão shadcn). Use o modal padrão (mesmo visual do `Modal` de TransferModals — aqui um Dialog próprio simples com portal).

- [ ] **Step 1: Implementar**

```tsx
import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { ButtonLoadingContent } from '@/components/ui/animated-loader';
import { requestEmailCodeFn, confirmEmailCodeFn } from '@/lib/api/verification.functions';

export function EmailVerifyDialog({ open, email, onClose, onVerified }: { open: boolean; email: string | null; onClose: () => void; onVerified: () => void }) {
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const qc = useQueryClient();

  useEffect(() => { if (!open) setCode(''); }, [open]);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Ao abrir, dispara o envio do primeiro código.
  useEffect(() => { if (open) { send.mutate(); } /* eslint-disable-next-line */ }, [open]);

  const send = useMutation({
    mutationFn: () => requestEmailCodeFn(),
    onSuccess: () => { setCooldown(60); toast.success('Código enviado para seu email.'); },
    onError: () => toast.error('Não foi possível enviar o código.'),
  });

  const confirm = useMutation({
    mutationFn: () => confirmEmailCodeFn({ data: { code } }),
    onSuccess: (r) => {
      if (r.ok) { toast.success('Email verificado!'); qc.invalidateQueries({ queryKey: ['verification-status'] }); onVerified(); onClose(); }
      else toast.error('Código inválido ou expirado.');
    },
  });

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-foreground/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm rounded-3xl border border-border bg-card p-6 shadow-elevated">
        <button onClick={onClose} className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
        <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-success/15 text-success"><MailCheck className="h-6 w-6" /></div>
        <h2 className="text-lg font-semibold text-foreground">Verifique seu email</h2>
        <p className="mt-1 text-sm text-muted-foreground">Enviamos um código de 6 dígitos para <span className="font-medium text-foreground">{email ?? 'seu email'}</span>.</p>
        <div className="my-5 flex justify-center">
          <InputOTP maxLength={6} value={code} onChange={setCode}>
            <InputOTPGroup>
              {[0,1,2,3,4,5].map((i) => <InputOTPSlot key={i} index={i} />)}
            </InputOTPGroup>
          </InputOTP>
        </div>
        <button
          disabled={code.length !== 6 || confirm.isPending}
          onClick={() => confirm.mutate()}
          className="flex h-11 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {confirm.isPending ? <ButtonLoadingContent text="Verificando" /> : 'Verificar'}
        </button>
        <button
          disabled={cooldown > 0 || send.isPending}
          onClick={() => send.mutate()}
          className="mt-3 w-full text-center text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {cooldown > 0 ? `Reenviar em ${cooldown}s` : 'Reenviar código'}
        </button>
      </div>
    </div>,
    document.body,
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep "EmailVerifyDialog"` → vazio. (Se `InputOTPSlot`/`InputOTPGroup` tiverem nomes diferentes, ajustar conforme `src/components/ui/input-otp.tsx`.)

- [ ] **Step 3: Commit**

```bash
git add src/components/app/EmailVerifyDialog.tsx
git commit -m "feat(verificacao): modal OTP de verificação de email"
```

---

### Task 9: VerificationBanner + AppShell

**Files:**
- Create: `src/components/app/VerificationBanner.tsx`
- Modify: `src/components/app/AppShell.tsx`

- [ ] **Step 1: Implementar `VerificationBanner.tsx`**

```tsx
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import { getVerificationStatusFn } from '@/lib/api/verification.functions';
import { EmailVerifyDialog } from './EmailVerifyDialog';

export function VerificationBanner() {
  const { data } = useQuery({ queryKey: ['verification-status'], queryFn: () => getVerificationStatusFn() });
  const [open, setOpen] = useState(false);
  if (!data || !data.loggedIn) return null;
  if (data.emailVerified && data.kycApproved) return null;

  const needEmail = !data.emailVerified;
  const msg = needEmail ? 'Verifique seu email para liberar todas as funções.' : 'Conclua a verificação de documentos para liberar pagamentos.';

  return (
    <>
      <div className="flex items-center justify-center gap-3 bg-warning/15 px-4 py-2.5 text-sm text-warning-foreground">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="font-medium">{msg}</span>
        {needEmail ? (
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-3 py-1 text-xs font-semibold text-primary-foreground">
            Verificar email <ArrowRight className="h-3 w-3" />
          </button>
        ) : (
          <a href="/onboarding" className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-3 py-1 text-xs font-semibold text-primary-foreground">
            Verificar documentos <ArrowRight className="h-3 w-3" />
          </a>
        )}
      </div>
      <EmailVerifyDialog open={open} email={data.email ?? null} onClose={() => setOpen(false)} onVerified={() => {}} />
    </>
  );
}
```

- [ ] **Step 2: Montar no AppShell.** Em `src/components/app/AppShell.tsx`, importar e renderizar `<VerificationBanner />` no topo do conteúdo principal (logo dentro do container que envolve o header/conteúdo, acima do header da página). Importar:
```tsx
import { VerificationBanner } from "@/components/app/VerificationBanner";
```
E inserir `<VerificationBanner />` como primeiro filho da área de conteúdo (antes do `<header>`/topo). Escolher o ponto que renderiza em todas as páginas do app.

- [ ] **Step 3: Build**

Run: `node_modules/.bin/vite build 2>&1 | tail -3`
Expected: `✓ built`.

- [ ] **Step 4: Commit**

```bash
git add src/components/app/VerificationBanner.tsx src/components/app/AppShell.tsx
git commit -m "feat(verificacao): banner de aviso no topo do app"
```

---

### Task 10: PrimeirosPassos (checklist + X condicional)

**Files:**
- Create: `src/components/app/PrimeirosPassos.tsx`
- Modify: `src/routes/app.index.tsx`

- [ ] **Step 1: Implementar `PrimeirosPassos.tsx`**

```tsx
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Circle, X, Mail, ShieldCheck, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getVerificationStatusFn } from '@/lib/api/verification.functions';
import { EmailVerifyDialog } from './EmailVerifyDialog';

const DISMISS_KEY = 'lp_primeiros_passos_dismissed';

export function PrimeirosPassos() {
  const { data } = useQuery({ queryKey: ['verification-status'], queryFn: () => getVerificationStatusFn() });
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(() => { try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; } });

  if (!data || !data.loggedIn) return null;
  const allDone = data.emailVerified && data.kycApproved;
  if (allDone && dismissed) return null;

  const dismiss = () => { if (!allDone) return; try { localStorage.setItem(DISMISS_KEY, '1'); } catch {} setDismissed(true); };

  const steps = [
    { done: data.emailVerified, icon: Mail, title: 'Verifique seu email', action: () => setOpen(true), cta: 'Verificar' },
    { done: data.kycApproved, icon: ShieldCheck, title: 'Verifique seus documentos', href: '/onboarding', cta: 'Verificar' },
  ];

  return (
    <div className="relative mb-6 rounded-2xl border border-border bg-card p-5">
      <button
        onClick={dismiss}
        disabled={!allDone}
        title={allDone ? 'Fechar' : 'Conclua os passos para fechar'}
        className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition-colors enabled:hover:bg-muted disabled:opacity-40"
      >
        <X className="h-4 w-4" />
      </button>
      <h2 className="text-base font-semibold text-foreground">Primeiros passos</h2>
      <p className="mb-4 mt-0.5 text-sm text-muted-foreground">Conclua para liberar todas as funções.</p>
      <ul className="space-y-2.5">
        {steps.map((s) => (
          <li key={s.title} className={cn('flex items-center gap-3 rounded-xl border p-3', s.done ? 'border-success/30 bg-success/5' : 'border-border')}>
            <span className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-full', s.done ? 'bg-success text-white' : 'bg-muted text-muted-foreground')}>
              {s.done ? <Check className="h-4 w-4" /> : <s.icon className="h-4 w-4" />}
            </span>
            <span className={cn('flex-1 text-sm font-medium', s.done ? 'text-muted-foreground line-through' : 'text-foreground')}>{s.title}</span>
            {!s.done && (s.href
              ? <a href={s.href} className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-3 py-1.5 text-xs font-semibold text-primary-foreground">{s.cta} <ArrowRight className="h-3 w-3" /></a>
              : <button onClick={s.action} className="inline-flex items-center gap-1 rounded-full bg-gradient-brand px-3 py-1.5 text-xs font-semibold text-primary-foreground">{s.cta} <ArrowRight className="h-3 w-3" /></button>
            )}
          </li>
        ))}
      </ul>
      <EmailVerifyDialog open={open} email={data.email ?? null} onClose={() => setOpen(false)} onVerified={() => {}} />
    </div>
  );
}
```

- [ ] **Step 2: Montar em `app.index.tsx`.** Importar `import { PrimeirosPassos } from '@/components/app/PrimeirosPassos';` e renderizar `<PrimeirosPassos />` no topo do conteúdo da home do app (antes dos cards existentes).

- [ ] **Step 3: Build**

Run: `node_modules/.bin/vite build 2>&1 | tail -3`
Expected: `✓ built`.

- [ ] **Step 4: Commit**

```bash
git add src/components/app/PrimeirosPassos.tsx src/routes/app.index.tsx
git commit -m "feat(verificacao): primeiros passos com X condicional"
```

---

### Task 11: AuthCard — fluxo "esqueci a senha"

**Files:**
- Modify: `src/components/auth/AuthCard.tsx`

**Contexto:** O `AuthCard` tem `mode: 'login' | 'register'` e um link morto "Esqueceu a senha?". Adicionar um terceiro modo `'forgot'` com 2 passos internos (email → código+nova senha) usando `requestPasswordResetFn`/`confirmPasswordResetFn`.

- [ ] **Step 1: Implementar.** Adicionar estado `const [forgot, setForgot] = useState(false);` e sub-estados `const [fpStep, setFpStep] = useState<'email'|'reset'>('email'); const [fpEmail, setFpEmail] = useState(''); const [fpCode, setFpCode] = useState(''); const [fpNew, setFpNew] = useState(''); const [fpMsg, setFpMsg] = useState('');`. Importar as fns:

```tsx
import { requestPasswordResetFn, confirmPasswordResetFn } from "@/lib/api/verification.functions";
```

Trocar o link morto:
```tsx
<button type="button" onClick={() => { setForgot(true); setFpStep('email'); }} className="font-medium text-lp-orange hover:underline">
  Esqueceu a senha?
</button>
```

Renderizar o painel "forgot" (quando `forgot === true`) no lugar do form, dentro do card:
```tsx
{forgot ? (
  <div className="space-y-3.5">
    <h1 className="text-xl font-bold text-foreground">Redefinir senha</h1>
    {fpStep === 'email' ? (
      <>
        <p className="text-sm text-foreground/60">Informe seu email. Se houver conta, enviaremos um código de 6 dígitos.</p>
        <input value={fpEmail} onChange={(e) => setFpEmail(e.target.value)} type="email" placeholder="E-mail" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none" />
        <button
          onClick={async () => { await requestPasswordResetFn({ data: { email: fpEmail } }); setFpStep('reset'); setFpMsg('Se o email existir, o código foi enviado.'); }}
          className="h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
        >Enviar código</button>
      </>
    ) : (
      <>
        {fpMsg && <p className="text-sm text-foreground/60">{fpMsg}</p>}
        <input value={fpCode} onChange={(e) => setFpCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="Código de 6 dígitos" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none" />
        <input value={fpNew} onChange={(e) => setFpNew(e.target.value)} type="password" placeholder="Nova senha (mín. 8)" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none" />
        <button
          onClick={async () => {
            const r = await confirmPasswordResetFn({ data: { email: fpEmail, code: fpCode, newPassword: fpNew } });
            if (r.ok) { setForgot(false); setMode('login'); setError('Senha redefinida! Faça login.'); }
            else setFpMsg('Código inválido ou expirado.');
          }}
          disabled={fpCode.length !== 6 || fpNew.length < 8}
          className="h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >Redefinir senha</button>
      </>
    )}
    <button type="button" onClick={() => setForgot(false)} className="w-full text-center text-sm text-muted-foreground hover:text-foreground">Voltar ao login</button>
  </div>
) : (
  /* >>> form de login/registro existente permanece aqui dentro <<< */
)}
```

> O form de login/registro atual (com o `<form onSubmit={handleSubmit}>` ... toggle, campos, etc.) deve ficar no ramo `else` (`: (...)`). Não altere a lógica de login/registro; só envolva no condicional.

- [ ] **Step 2: Typecheck**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -c 'error TS'` → `0`.

- [ ] **Step 3: Commit**

```bash
git add src/components/auth/AuthCard.tsx
git commit -m "feat(verificacao): fluxo esqueci a senha (código 6 dígitos) no AuthCard"
```

---

### Task 12: Alterar senha logado (config/segurança)

**Files:**
- Modify: `src/routes/app.config.seguranca.tsx`

- [ ] **Step 1: Adicionar bloco "Alterar senha".** No componente da página, adicionar um card com inputs `senha atual` + `nova senha` e botão que chama `changePasswordFn`. Importar:

```tsx
import { useMutation } from "@tanstack/react-query";
import { changePasswordFn } from "@/lib/api/verification.functions";
import { toast } from "sonner";
```

Adicionar dentro do return (um card seguindo o estilo da página — `rounded-2xl border border-border bg-card p-5`):

```tsx
function AlterarSenhaCard() {
  const [cur, setCur] = useState('');
  const [nova, setNova] = useState('');
  const mut = useMutation({
    mutationFn: () => changePasswordFn({ data: { current: cur, newPassword: nova } }),
    onSuccess: () => { toast.success('Senha alterada!'); setCur(''); setNova(''); },
    onError: () => toast.error('Senha atual incorreta.'),
  });
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">Alterar senha</h2>
      <div className="mt-3 space-y-3">
        <input value={cur} onChange={(e) => setCur(e.target.value)} type="password" placeholder="Senha atual" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none" />
        <input value={nova} onChange={(e) => setNova(e.target.value)} type="password" placeholder="Nova senha (mín. 8)" className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none" />
        <button disabled={!cur || nova.length < 8 || mut.isPending} onClick={() => mut.mutate()} className="h-11 rounded-xl bg-gradient-brand px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60">Salvar</button>
      </div>
    </div>
  );
}
```
E renderizar `<AlterarSenhaCard />` na página (junto aos blocos existentes). Garantir `import { useState } from 'react';` presente.

- [ ] **Step 2: Build**

Run: `node_modules/.bin/vite build 2>&1 | tail -3`
Expected: `✓ built`.

- [ ] **Step 3: Commit**

```bash
git add src/routes/app.config.seguranca.tsx
git commit -m "feat(verificacao): alterar senha (logado) em segurança"
```

---

## Verificação final

- [ ] **Suíte nova + relacionada**

Run: `node_modules/.bin/vitest run src/services/verification.test.ts src/lib/verification-gate.test.ts src/lib/email/templates.test.ts src/services/auth.test.ts`
Expected: tudo PASS.

- [ ] **Typecheck + build**

Run: `node_modules/.bin/tsc --noEmit -p tsconfig.json 2>&1 | grep -c 'error TS'` → `0`; `node_modules/.bin/vite build` → `✓ built`.

- [ ] **Smoke (dev):** signup → entra no dashboard → banner topo "Verifique seu email" + card Primeiros Passos (X desabilitado) → modal OTP (em dev sem SMTP, pegar o código pelo log do servidor) → após verificar email, banner muda para "documentos"; após KYC aprovado, banner some e X habilita → tentar gerar cobrança sem verificar dá erro `NOT_VERIFIED`.

> **Env de produção:** configurar `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` no Vercel. Aplicar a migration nova em prod (`DATABASE_URL=<prod> node_modules/.bin/tsx src/db/migrate.ts`). Sem SMTP, o envio falha silenciosamente (logado) e o usuário não recebe código.

## Não-objetivos (YAGNI)

- Sem 2FA/login por email.
- Banner/primeiros-passos não bloqueiam navegação — só ações de dinheiro.
- KYC continua via didit (fluxo `/onboarding` existente).
