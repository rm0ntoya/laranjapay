# Migração Frontend TanStack Start + Religar Backend — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir 100% do frontend Next.js por um frontend TanStack Start + React 19 + Vite 7 + Tailwind v4 (já feito no Lovable), religando o backend existente (auth, KYC, ledger, cobrança/PIX, envio, extrato, relatórios, contatos, notificações, segurança/PIN, suporte) via `createServerFn`, com foco em segurança operacional e paridade funcional.

**Architecture:** O frontend novo (repo `github.com/rm0ntoya/ultrapay`) vem para este diretório. O backend agnóstico de framework (`src/services`, `src/domain`, `src/db`, `src/lib/bspay|didit|errors`) é mantido intacto. A camada HTTP Next (route handlers + iron-session) é reescrita como server functions e server routes do TanStack Start. Adapters convertem centavos↔reais e o shape de transação na fronteira das server fns. Toda server fn é autenticada por middleware, valida input com zod e escopa queries por `userId`.

**Tech Stack:** TanStack Start v1, React 19, Vite 7, Tailwind v4, React Query 5, drizzle-orm + postgres-js, iron-session (`sealData`/`unsealData`), `@node-rs/argon2`, zod, BSPay + Didit, vitest.

---

## Princípios de segurança (aplicar em TODA task)

Estas regras valem para cada server fn criada neste plano. Cada task de tela referencia esta seção.

1. **Autenticação obrigatória:** toda server fn de área logada usa o middleware `authedFn` (Task 6). Nunca confiar em `userId` vindo do client — sempre derivar da sessão no servidor.
2. **Validação de input:** toda server fn declara `.inputValidator(zodSchema)`. Rejeitar payload desconhecido. Valores monetários: inteiros não-negativos após conversão; nunca aceitar centavos do client para crédito.
3. **Isolamento por usuário (anti-IDOR):** toda query filtra por `userId` da sessão. `obterTransacao`, `obterCobranca`, `marcarComoLida`, `excluirContato` etc. já recebem `userId` — sempre passar o da sessão, nunca o do payload.
4. **Segredos no servidor:** imports de `db`, `services`, `bspay`, `didit`, `session` ficam DENTRO do `.handler` ou em `.server.ts`. Nada de secret em `import.meta.env.VITE_*`. Verificar que o bundle client não contém `BSPAY_CLIENT_SECRET`/`SESSION_SECRET` (Task 30).
5. **Cookie de sessão:** `httpOnly`, `secure` em produção, `sameSite=lax`, `path=/`, `maxAge` 8h. Segredo ≥32 chars.
6. **PIN/segurança de transação:** `criarEnvio` exige `verifySecurityKey` + `assertKycApproved` (já no serviço). Server fn nunca pula essas checagens.
7. **Webhooks:** preservar validação de token/assinatura e dedupe idempotente (`webhook_eventos`). Webhook não usa sessão; valida via segredo do provedor.
8. **Rate limiting:** `login`, `signup` e `criarEnvio` recebem rate limit por IP+identidade (Task 29).
9. **Erros:** mensagens de erro não vazam se email/CPF existe (já tratado em `auth.ts`); server fn repassa `DomainError.code` sem stack trace ao client.
10. **Headers de segurança:** CSP, `X-Content-Type-Options`, `Referrer-Policy`, HSTS via config do servidor (Task 31).

---

## Mapa de arquivos

**Apagar (frontend Next antigo):**
- `app/` (inteiro), `next.config.ts`, `next-env.d.ts`
- `components/app-shell/`, `components/dashboard/`, `components/ui/` (versões Next), `components/format.ts`, `components/notificacoes-bell.tsx`, `components/theme-toggle.tsx`
- `postcss.config.mjs`, `tailwind.config.ts` (Next), `app/globals.css`

**Adicionar (do repo TanStack `/tmp/ultrapay-new`):**
- `src/routes/`, `src/components/`, `src/styles.css`
- `src/lib/{mock-data,terms-data,privacy-data,config.server,utils,error-capture,error-page,lovable-error-reporting}.ts`, `src/lib/api/`
- `vite.config.ts`, `components.json`, `eslint.config.js`, `.prettierrc`, `.prettierignore`, `bunfig.toml`
- Deps do `package.json` novo (TanStack/Radix/React Query/Tailwind v4)

**Criar (cola de integração):**
- `src/lib/session.ts` (reescrito — adapter TanStack)
- `src/lib/server/authed-fn.ts` (middleware de auth)
- `src/lib/server/db.server.ts` (re-export do `db` server-only)
- `src/adapters/money.ts`, `src/adapters/transacao.ts`
- `src/components/common/EmBreveOverlay.tsx`
- `src/lib/api/{auth,kyc,dashboard,cobranca,envio,extrato,contatos,relatorios,seguranca,notificacoes,suporte}.functions.ts`
- `src/routes/api/webhook/bspay.ts`, `src/routes/api/webhook/didit.ts`

**Manter intacto:**
- `src/services/*`, `src/domain/*`, `src/db/*`, `migrations/`, `src/lib/{bspay,didit,errors}/*`
- `src/test/*`, `vitest.config.ts`, `drizzle.config.ts`, `.env.local`, `.env.test`

---

## FASE 0 — Scaffold e baseline visual

### Task 1: Trazer o frontend TanStack para o repo

**Files:**
- Create: muitos (copiados de `/tmp/ultrapay-new`)
- Delete: `app/`, `next.config.ts`, `next-env.d.ts`, `components/` (Next), `postcss.config.mjs`, `tailwind.config.ts`

- [ ] **Step 1: Remover frontend Next antigo**

```bash
git rm -r app components next.config.ts next-env.d.ts postcss.config.mjs tailwind.config.ts
```

- [ ] **Step 2: Copiar frontend novo (sem .git, sem node_modules)**

```bash
rsync -a --exclude='.git' --exclude='node_modules' --exclude='bun.lock' \
  /tmp/ultrapay-new/src/ src/
rsync -a /tmp/ultrapay-new/public/ public/
cp /tmp/ultrapay-new/vite.config.ts /tmp/ultrapay-new/components.json \
   /tmp/ultrapay-new/eslint.config.js /tmp/ultrapay-new/.prettierrc \
   /tmp/ultrapay-new/.prettierignore /tmp/ultrapay-new/bunfig.toml .
```

- [ ] **Step 3: Verificar que backend não foi sobrescrito**

Run: `ls src/services src/domain src/db src/lib/bspay`
Expected: diretórios intactos com os arquivos do backend.

- [ ] **Step 4: Commit**

```bash
git add -A
git commit -m "chore: remove frontend Next, adiciona frontend TanStack Start (mocks)"
```

### Task 2: Mesclar package.json (frontend deps + backend deps)

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Escrever package.json mesclado**

Combinar dependências do `/tmp/ultrapay-new/package.json` (TanStack, Radix, React Query, Tailwind v4, vite) com as do backend que precisam permanecer: `drizzle-orm`, `postgres`, `@node-rs/argon2`, `iron-session`, `qrcode`. devDeps: manter `vitest`, `@vitest/coverage-v8`, `drizzle-kit`, `tsx`, `dotenv`. Scripts:

```json
{
  "scripts": {
    "dev": "vite dev",
    "build": "vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:cov": "vitest run --coverage",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "tsx src/db/migrate.ts",
    "lint": "eslint ."
  }
}
```

Resolver `zod`: usar **uma** versão. Definir `"zod": "^3.24.2"` (versão do front, compatível com `@hookform/resolvers`) e, se os schemas do backend (zod v4) quebrarem, ajustá-los na Task 3b. Decisão: padronizar em **v3**.

- [ ] **Step 2: Instalar deps**

```bash
npm install
```

Expected: instala sem erro de peer deps fatal.

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: package.json mesclado (frontend TanStack + backend)"
```

### Task 3: Reconciliar alias de import `@`

**Contexto:** Frontend usa `@` → `src/` (`@/components/...`). Backend usa `@` → raiz (`@/src/db/...`). Padronizar em `@` → `src/` e reescrever imports do backend `@/src/` → `@/`.

**Files:**
- Modify: `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, todos os `.ts` do backend com `@/src/`

- [ ] **Step 1: Setar alias em tsconfig.json**

```json
{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }
```

- [ ] **Step 2: Setar alias no vitest.config.ts**

```ts
resolve: { alias: { '@': resolve(__dirname, 'src') } },
```

- [ ] **Step 3: Reescrever imports do backend**

```bash
grep -rl "@/src/" src/services src/domain src/db src/lib src/test app 2>/dev/null \
  | xargs sed -i '' 's#@/src/#@/#g'
```

- [ ] **Step 4: Rodar testes do backend (Postgres precisa estar de pé)**

Run: `npm test`
Expected: 253 testes passam (lógica intacta, só imports mudaram).

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "refactor: alias @ -> src/, reescreve imports do backend"
```

### Task 3b: Ajustar schemas zod do backend para v3 (se necessário)

**Files:**
- Modify: arquivos do backend que usam API v4-only do zod (ex.: `z.string().email()` é igual; `z.email()` é v4)

- [ ] **Step 1: Detectar uso v4-only**

```bash
grep -rnE "z\.(email|url|uuid)\(" src/services src/domain || echo "nenhum v4-only top-level"
```

- [ ] **Step 2: Trocar para forma v3** (`z.email()` → `z.string().email()`, etc.) onde houver.

- [ ] **Step 3: Rodar testes**

Run: `npm test`
Expected: verde.

- [ ] **Step 4: Commit** (pular se nada mudou)

```bash
git add -A && git commit -m "fix: schemas zod compatíveis com v3"
```

### Task 4: Dev server roda com mocks (baseline visual)

**Files:** nenhum (verificação)

- [ ] **Step 1: Subir vite dev**

Run (background): `npm run dev`
Expected: Vite sobe em `http://localhost:3000` (ou porta do `vite.config.ts`).

- [ ] **Step 2: Verificar rotas-chave respondem**

```bash
curl -s -o /dev/null -w '/ %{http_code}\n' http://localhost:3000/
curl -s -o /dev/null -w '/auth %{http_code}\n' http://localhost:3000/auth
curl -s -o /dev/null -w '/app %{http_code}\n' http://localhost:3000/app
```

Expected: 200. Baseline visual intacto, ainda com mocks. **Não commitar** (sem mudança de código).

---

## FASE 1 — Fundação de backend no runtime TanStack

### Task 5: db server-only + smoke

**Files:**
- Create: `src/lib/server/db.server.ts`
- Test: `src/lib/server/db.server.test.ts`

- [ ] **Step 1: Escrever o teste de smoke**

```ts
import { describe, it, expect } from 'vitest';
import { getDb } from '@/lib/server/db.server';

describe('db.server', () => {
  it('retorna um cliente drizzle conectável', async () => {
    const db = getDb();
    const r = await db.execute(/* sql */ 'select 1 as ok' as any);
    expect(r).toBeDefined();
  });
});
```

- [ ] **Step 2: Rodar — falha (módulo não existe)**

Run: `npx vitest run src/lib/server/db.server.test.ts`
Expected: FAIL "Cannot find module".

- [ ] **Step 3: Implementar (reusa o client existente, lazy)**

```ts
// src/lib/server/db.server.ts — server-only (sufixo .server)
import { db, type DB } from '@/db/client';
export function getDb(): DB { return db; }
```

- [ ] **Step 4: Rodar — passa**

Run: `npx vitest run src/lib/server/db.server.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/db.server.ts src/lib/server/db.server.test.ts
git commit -m "feat: db server-only helper + smoke"
```

### Task 6: Sessão (iron-session sem Next) + middleware authedFn

**Files:**
- Create: `src/lib/session.ts` (reescrito), `src/lib/server/authed-fn.ts`
- Test: `src/lib/session.test.ts`

- [ ] **Step 1: Teste de seal/unseal round-trip**

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { sealSession, unsealSession } from '@/lib/session';

beforeAll(() => { process.env.SESSION_SECRET = 'x'.repeat(40); });

describe('session seal', () => {
  it('round-trip preserva userId', async () => {
    const sealed = await sealSession({ userId: 'u-123' });
    expect(await unsealSession(sealed)).toEqual({ userId: 'u-123' });
  });
  it('cookie adulterado retorna vazio', async () => {
    expect(await unsealSession('lixo')).toEqual({});
  });
});
```

- [ ] **Step 2: Rodar — falha**

Run: `npx vitest run src/lib/session.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar sessão com sealData/unsealData**

```ts
// src/lib/session.ts
import { sealData, unsealData } from 'iron-session';
import { getCookie, setCookie, deleteCookie } from '@tanstack/react-start/server';

export interface SessionData { userId?: string }
const COOKIE = 'ultrapay_session';
const TTL = 60 * 60 * 8;
function password() {
  const p = process.env.SESSION_SECRET;
  if (!p || p.length < 32) throw new Error('SESSION_SECRET ausente ou < 32 chars');
  return p;
}
export async function sealSession(data: SessionData): Promise<string> {
  return sealData(data, { password: password(), ttl: TTL });
}
export async function unsealSession(sealed: string | undefined): Promise<SessionData> {
  if (!sealed) return {};
  try { return (await unsealData<SessionData>(sealed, { password: password(), ttl: TTL })) ?? {}; }
  catch { return {}; }
}
export async function getUserId(): Promise<string | undefined> {
  return (await unsealSession(getCookie(COOKIE))).userId;
}
export async function requireUserId(): Promise<string> {
  const id = await getUserId();
  if (!id) throw new Error('UNAUTHENTICATED');
  return id;
}
export async function setSession(userId: string): Promise<void> {
  setCookie(COOKIE, await sealSession({ userId }), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax', path: '/', maxAge: TTL,
  });
}
export async function clearSession(): Promise<void> { deleteCookie(COOKIE); }
```

- [ ] **Step 4: Rodar — passa**

Run: `npx vitest run src/lib/session.test.ts`
Expected: PASS.

- [ ] **Step 5: Implementar authedFn (middleware)**

```ts
// src/lib/server/authed-fn.ts
import { createMiddleware } from '@tanstack/react-start';
import { requireUserId } from '@/lib/session';

export const authMiddleware = createMiddleware({ type: 'function' }).server(
  async ({ next }) => {
    const userId = await requireUserId();
    return next({ context: { userId } });
  },
);
```

- [ ] **Step 6: Commit**

```bash
git add src/lib/session.ts src/lib/session.test.ts src/lib/server/authed-fn.ts
git commit -m "feat: sessao iron-session p/ TanStack + middleware authed"
```

### Task 7: Adapter de dinheiro (centavos ↔ reais)

**Files:**
- Create: `src/adapters/money.ts`
- Test: `src/adapters/money.test.ts`

- [ ] **Step 1: Teste**

```ts
import { describe, it, expect } from 'vitest';
import { centsToReais, reaisToCents } from '@/adapters/money';

describe('money adapter', () => {
  it('centsToReais', () => { expect(centsToReais(18490)).toBe(184.9); });
  it('reaisToCents arredonda', () => { expect(reaisToCents(184.9)).toBe(18490); });
  it('reaisToCents rejeita negativo', () => { expect(() => reaisToCents(-1)).toThrow(); });
  it('round-trip', () => { expect(centsToReais(reaisToCents(2847.3))).toBe(2847.3); });
});
```

- [ ] **Step 2: Rodar — falha.** Run: `npx vitest run src/adapters/money.test.ts` → FAIL.

- [ ] **Step 3: Implementar**

```ts
// src/adapters/money.ts
export function centsToReais(cents: number): number { return Math.round(cents) / 100; }
export function reaisToCents(reais: number): number {
  if (!(reais >= 0) || !Number.isFinite(reais)) throw new Error('valor inválido');
  return Math.round(reais * 100);
}
```

- [ ] **Step 4: Rodar — passa.** Expected: PASS.

- [ ] **Step 5: Commit.** `git add src/adapters/money.* && git commit -m "feat: adapter centavos<->reais"`

### Task 8: Adapter de transação (shape backend → shape de tela)

**Files:**
- Create: `src/adapters/transacao.ts`
- Test: `src/adapters/transacao.test.ts`

- [ ] **Step 1: Teste**

```ts
import { describe, it, expect } from 'vitest';
import { toTxView } from '@/adapters/transacao';

const base = {
  id: 'a-1', direcao: 'in' as const, estado: 'completed' as const,
  valorBaseCents: 18490, taxaCents: 0, liquidoCents: 18490,
  contraparte: 'Mercado São João', bspayRef: null,
  createdAt: new Date('2026-06-15T09:12:00Z'),
};

describe('toTxView', () => {
  it('mapeia entrada concluída', () => {
    const v = toTxView(base as any);
    expect(v).toMatchObject({ id: 'a-1', tipo: 'recebido', status: 'concluido', valor: 184.9, contraparte: 'Mercado São João' });
    expect(v.data).toBe('2026-06-15T09:12:00.000Z');
  });
  it('mapeia saída falhada', () => {
    const v = toTxView({ ...base, direcao: 'out', estado: 'failed' } as any);
    expect(v.tipo).toBe('enviado'); expect(v.status).toBe('falhou');
  });
  it('processing vira pendente', () => {
    expect(toTxView({ ...base, estado: 'processing' } as any).status).toBe('pendente');
  });
});
```

- [ ] **Step 2: Rodar — falha.** FAIL.

- [ ] **Step 3: Implementar** (verificar enums reais em `src/db/schema/transacoes.ts` antes; ajustar se necessário)

```ts
// src/adapters/transacao.ts
import { centsToReais } from './money';
import type { Transacao } from '@/db/schema';
import type { Transacao as TxView } from '@/lib/mock-data';

const STATUS: Record<string, TxView['status']> = {
  completed: 'concluido', processing: 'pendente', pending: 'pendente',
  failed: 'falhou', reversed: 'falhou',
};

export function toTxView(t: Transacao): TxView {
  return {
    id: t.id,
    tipo: t.direcao === 'in' ? 'recebido' : 'enviado',
    status: STATUS[t.estado] ?? 'pendente',
    contraparte: t.contraparte ?? 'UltraPay',
    valor: centsToReais(t.valorBaseCents),
    data: t.createdAt.toISOString(),
  };
}
```

- [ ] **Step 4: Rodar — passa.** PASS.

- [ ] **Step 5: Commit.** `git add src/adapters/transacao.* && git commit -m "feat: adapter shape de transacao"`

### Task 9: Componente EmBreveOverlay

**Files:**
- Create: `src/components/common/EmBreveOverlay.tsx`
- Test: `src/components/common/EmBreveOverlay.test.tsx` (render via @testing-library, se configurado; senão smoke de tipos)

- [ ] **Step 1: Implementar** (blur no conteúdo, selo "Em breve", bloqueia interação com `pointer-events-none` + `aria-hidden` no conteúdo borrado)

```tsx
// src/components/common/EmBreveOverlay.tsx
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export function EmBreveOverlay({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative', className)}>
      <div aria-hidden className="pointer-events-none select-none blur-sm">{children}</div>
      <div className="absolute inset-0 grid place-items-center">
        <span className="rounded-full border border-border bg-background/80 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
          Em breve
        </span>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Verificar build de tipos.** Run: `npx tsc --noEmit` → sem erro no arquivo.

- [ ] **Step 3: Commit.** `git add src/components/common/EmBreveOverlay.tsx && git commit -m "feat: EmBreveOverlay (blur + selo)"`

---

## FASE 2 — Religar telas (uma fatia por task)

> Padrão de cada task: criar `*.functions.ts` com server fn (auth via `authMiddleware`, input zod, chama serviço, aplica adapter), depois editar o route/componente para consumir via React Query/loader em vez do mock. **Não alterar JSX/layout** — só a fonte de dados. Cada task: teste de integração da server fn (contra Postgres de teste) + commit.

### Task 10: Auth — signup / login / logout

**Files:**
- Create: `src/lib/api/auth.functions.ts`, `src/lib/api/auth.functions.test.ts`
- Modify: `src/components/auth/AuthCard.tsx` (trocar submit mock por chamada às fns)

- [ ] **Step 1: Teste de integração**

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll } from '@/test/db';
// chama os handlers via .handler diretamente com data
import { signupFn, loginFn } from '@/lib/api/auth.functions';

beforeEach(async () => { await ensureMigrated(); await truncateAll(); });

describe('auth fns', () => {
  it('signup cria usuário e login confere', async () => {
    await signupFn.handler!({ data: { email: 'a@a.com', cpf: '11144477735', password: 'senha1234', username: 'ana' } } as any);
    const r = await loginFn.handler!({ data: { email: 'a@a.com', password: 'senha1234' } } as any);
    expect(r).toMatchObject({ ok: true });
  });
  it('login errado falha sem revelar', async () => {
    const r = await loginFn.handler!({ data: { email: 'x@x.com', password: 'errada99' } } as any);
    expect(r).toMatchObject({ ok: false });
  });
});
```

> Nota: usar um CPF válido real de teste; `11144477735` é válido pelo dígito verificador. Confirmar em `src/domain/cpf.ts`.

- [ ] **Step 2: Rodar — falha.** FAIL.

- [ ] **Step 3: Implementar server fns**

```ts
// src/lib/api/auth.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const signupFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({
    email: z.string().email(), cpf: z.string(),
    password: z.string().min(8), username: z.string(),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { signup } = await import('@/services/auth');
    const { setSession } = await import('@/lib/session');
    const u = await signup(getDb(), data);
    await setSession(u.id);
    return { ok: true as const, userId: u.id };
  });

export const loginFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ email: z.string().email(), password: z.string() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { login } = await import('@/services/auth');
    const { setSession } = await import('@/lib/session');
    const u = await login(getDb(), data.email, data.password);
    if (!u) return { ok: false as const };
    await setSession(u.id);
    return { ok: true as const, userId: u.id };
  });

export const logoutFn = createServerFn({ method: 'POST' }).handler(async () => {
  const { clearSession } = await import('@/lib/session');
  await clearSession();
  return { ok: true as const };
});
```

- [ ] **Step 4: Rodar — passa.** PASS.

- [ ] **Step 5: Ligar AuthCard.** Ler `src/components/auth/AuthCard.tsx`; no submit, chamar `signupFn({ data })` / `loginFn({ data })`; em `ok`, `router.navigate({ to: '/app' })`; em erro, exibir no mesmo lugar de erro já existente. **Não mudar layout.**

- [ ] **Step 6: Commit.** `git add src/lib/api/auth.functions.* src/components/auth/AuthCard.tsx && git commit -m "feat: religa /auth (signup/login/logout)"`

### Task 11: KYC — start / status (onboarding)

**Files:**
- Create: `src/lib/api/kyc.functions.ts`, teste
- Modify: `src/routes/onboarding.index.tsx`, `src/routes/onboarding.retorno.tsx`

- [ ] **Step 1: Teste de integração** — `startKycFn` cria sessão KYC para o usuário logado; `kycStatusFn` retorna status. Mockar `didit` instance se necessário (ver `src/lib/didit/instance.ts`).

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll } from '@/test/db';
import { startKycFn } from '@/lib/api/kyc.functions';
// criar usuário via factory; setar contexto userId
beforeEach(async () => { await ensureMigrated(); await truncateAll(); });
it('startKyc devolve url de verificação', async () => {
  // arrange: inserir user, simular ctx.userId
  // assert: resultado tem url/sessionId
  expect(true).toBe(true); // substituir por asserção real após ler StartKycResult
});
```

> Antes de escrever a asserção, ler `src/services/kyc.ts` (`StartKycInput`, `StartKycResult`).

- [ ] **Step 2: Rodar — falha.**

- [ ] **Step 3: Implementar**

```ts
// src/lib/api/kyc.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/server/authed-fn';

export const startKycFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { startKyc } = await import('@/services/kyc');
    const { didit } = await import('@/lib/didit/instance');
    return startKyc(getDb(), didit, { userId: context.userId });
  });

export const kycStatusFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { db } = await import('@/db/client');
    const { assertKycApproved } = await import('@/services/gating');
    try { await assertKycApproved(getDb(), context.userId); return { status: 'approved' as const }; }
    catch { return { status: 'pending' as const }; }
  });
```

> Ajustar `StartKycInput` conforme o serviço (pode exigir mais campos).

- [ ] **Step 4: Rodar — passa.**

- [ ] **Step 5: Ligar telas.** `onboarding.index.tsx`: botão "verificar" chama `startKycFn` e redireciona à `url`. `onboarding.retorno.tsx`: poll `kycStatusFn`; quando `approved`, navega `/app`. **Sem mudança visual.**

- [ ] **Step 6: Commit.** `git commit -m "feat: religa onboarding/KYC (Didit)"`

### Task 12: Dashboard

**Files:**
- Create: `src/lib/api/dashboard.functions.ts`, teste
- Modify: `src/routes/app.index.tsx`

- [ ] **Step 1: Teste** — `getDashboardFn` retorna `{ user: {nome, primeiroNome, saldo, entradasMes, saidasMes}, stats, fluxo, transacoesRecentes, onboardingSteps }` para o usuário logado. Ler `src/services/dashboard.ts` (`ResumoDashboard`) para o shape exato e mapear via adapters.

- [ ] **Step 2: Rodar — falha.**

- [ ] **Step 3: Implementar**

```ts
// src/lib/api/dashboard.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/server/authed-fn';

export const getDashboardFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterResumoDashboard } = await import('@/services/dashboard');
    const { listarTransacoes } = await import('@/services/extrato');
    const { centsToReais } = await import('@/adapters/money');
    const { toTxView } = await import('@/adapters/transacao');
    const resumo = await obterResumoDashboard(getDb(), context.userId);
    const recentes = await listarTransacoes(getDb(), context.userId, {});
    // mapear resumo (cents) -> reais e transações via toTxView; preservar shape do mock `user`
    return { resumo, recentes }; // refinar conforme ResumoDashboard
  });
```

> Refinar o retorno para casar 1:1 com os campos que `app.index.tsx` lê do mock (`user.saldo`, `dashboardStats`, `reportData`, `saldoData`, `transacoes`). Converter todo cents→reais.

- [ ] **Step 4: Rodar — passa.**

- [ ] **Step 5: Ligar `app.index.tsx`** via route `loader` ou `useQuery(getDashboardFn)`. Substituir imports de `mock-data` (`user`, `dashboardStats`, `reportData`, `saldoData`, `transacoes`) pelos dados da fn. `saldosMoeda` e `paymentLinks` permanecem mock (tratados na Fase 4). **Sem mudança de layout.**

- [ ] **Step 6: Commit.** `git commit -m "feat: religa dashboard /app"`

### Task 13: Extrato (lista + detalhe)

**Files:**
- Create: `src/lib/api/extrato.functions.ts`, teste
- Modify: `src/routes/app.extrato.tsx`, `src/routes/app.extrato.$id.tsx`

- [ ] **Step 1: Teste** — `listarTransacoesFn({ data: { busca?, tipo?, status? } })` devolve `TxView[]`; `obterTransacaoFn({ data: { id } })` devolve `TxView | null`, escopado por `userId`. Incluir teste anti-IDOR: usuário A não vê transação de B.

- [ ] **Step 2: Rodar — falha.**

- [ ] **Step 3: Implementar**

```ts
// src/lib/api/extrato.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/server/authed-fn';

export const listarTransacoesFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ busca: z.string().optional() }).optional())
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarTransacoes } = await import('@/services/extrato');
    const { toTxView } = await import('@/adapters/transacao');
    const r = await listarTransacoes(getDb(), context.userId, { busca: data?.busca });
    return r.itens.map(toTxView); // ajustar nome do campo conforme ListarTransacoesResultado
  });

export const obterTransacaoFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { obterTransacao } = await import('@/services/extrato');
    const { toTxView } = await import('@/adapters/transacao');
    const t = await obterTransacao(getDb(), context.userId, data.id);
    return t ? toTxView(t) : null;
  });
```

> Confirmar o nome do campo de itens em `ListarTransacoesResultado` (Task lê o serviço).

- [ ] **Step 4: Rodar — passa.**

- [ ] **Step 5: Ligar telas** — substituir `transacoes` (mock) por loader/query. `app.extrato.$id.tsx` usa `obterTransacaoFn`; 404 quando `null`.

- [ ] **Step 6: Commit.** `git commit -m "feat: religa extrato (lista+detalhe, anti-IDOR)"`

### Task 14: Receber (cobrança + QR)

**Files:**
- Create: `src/lib/api/cobranca.functions.ts`, teste
- Modify: `src/routes/app.receber.tsx`

- [ ] **Step 1: Teste** — `criarCobrancaFn({ data: { valorReais, descricao? } })` cria cobrança para o usuário logado e devolve `{ id, qrCode, valor }`. Mock do bspay já existe (`createMockBspay`). Validar que `valorReais>0`.

- [ ] **Step 2: Rodar — falha.**

- [ ] **Step 3: Implementar**

```ts
// src/lib/api/cobranca.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/server/authed-fn';

export const criarCobrancaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ valorReais: z.number().positive(), descricao: z.string().max(140).optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { criarCobranca } = await import('@/services/cobranca');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const cob = await criarCobranca(getDb(), bspay, {
      userId: context.userId,
      valorCents: reaisToCents(data.valorReais),
      descricao: data.descricao,
      postbackUrl: `${process.env.APP_URL}/api/webhook/bspay`,
    });
    return { id: cob.id, qrCode: cob.qrCode, valor: centsToReais(cob.valorBaseCents) };
  });
```

- [ ] **Step 4: Rodar — passa.**

- [ ] **Step 5: Ligar `app.receber.tsx`** — ao gerar, chamar `criarCobrancaFn`; renderizar QR do `qrCode` (usar lib `qrcode` no client ou `<img>` se a tela já espera string). **Sem mudança de layout.**

- [ ] **Step 6: Commit.** `git commit -m "feat: religa receber (cobranca + QR)"`

### Task 15: Enviar (cash-out + PIN + KYC)

**Files:**
- Create: `src/lib/api/envio.functions.ts`, teste
- Modify: `src/routes/app.enviar.tsx`

- [ ] **Step 1: Teste** — `criarEnvioFn` exige KYC aprovado e PIN correto; valor convertido de reais; idempotencyKey do client (uuid). Testes: sucesso; PIN errado → erro; sem KYC → erro; idempotência (mesma key não duplica).

- [ ] **Step 2: Rodar — falha.**

- [ ] **Step 3: Implementar** (segurança: §6 e §1-3)

```ts
// src/lib/api/envio.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/server/authed-fn';

export const criarEnvioFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    valorReais: z.number().positive(),
    pixKey: z.string().min(1),
    pixKeyType: z.enum(['cpf', 'cnpj', 'email', 'phone', 'random']),
    recipientName: z.string().min(1),
    securityKey: z.string().length(6),
    idempotencyKey: z.string().uuid(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { criarEnvio } = await import('@/services/envio');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const r = await criarEnvio(getDb(), bspay, {
      userId: context.userId,
      amountCents: reaisToCents(data.valorReais),
      pixKey: data.pixKey, pixKeyType: data.pixKeyType,
      recipientName: data.recipientName,
      securityKey: data.securityKey,
      idempotencyKey: data.idempotencyKey,
    });
    return { transacaoId: r.transacaoId, status: r.status, valor: centsToReais(r.amountCents), taxa: centsToReais(r.feeCents) };
  });
```

- [ ] **Step 4: Rodar — passa.**

- [ ] **Step 5: Ligar `app.enviar.tsx`** — gerar `idempotencyKey` com `crypto.randomUUID()` no início do fluxo; passar PIN do input existente; mapear erros (`SecurityKeyError`, `PAYMENT_*`) para mensagens já presentes. **Sem mudança de layout.**

- [ ] **Step 6: Commit.** `git commit -m "feat: religa enviar (cash-out + PIN + KYC gating)"`

### Task 16: Contatos (CRUD)

**Files:**
- Create: `src/lib/api/contatos.functions.ts`, teste
- Modify: `src/routes/app.contatos.tsx`

- [ ] **Step 1: Teste** — `listarContatosFn`, `criarContatoFn`, `removerContatoFn` escopados por `userId` (anti-IDOR no remove).
- [ ] **Step 2: Rodar — falha.**
- [ ] **Step 3: Implementar** (padrão: authMiddleware + zod; chama `listarContatos`/`salvarContato`/`excluirContato`; mapear shape para `Contato` do mock `{id,nome,chave,tipoChave}`).
- [ ] **Step 4: Rodar — passa.**
- [ ] **Step 5: Ligar `app.contatos.tsx`** — substituir `contatos` mock por query; criar/remover chamam as fns e invalidam a query.
- [ ] **Step 6: Commit.** `git commit -m "feat: religa contatos (CRUD)"`

### Task 17: Relatórios

**Files:**
- Create: `src/lib/api/relatorios.functions.ts`, teste
- Modify: `src/routes/app.relatorios.tsx`

- [ ] **Step 1: Teste** — `getRelatorioFn({ data: { periodo? } })` devolve séries no shape de `reportData` (`{ dia, entradas, saidas }[]`), valores em reais. Ler `src/services/relatorios.ts` (`obterRelatorio`) para o shape.
- [ ] **Step 2: Rodar — falha.**
- [ ] **Step 3: Implementar** (authMiddleware + adapter cents→reais).
- [ ] **Step 4: Rodar — passa.**
- [ ] **Step 5: Ligar `app.relatorios.tsx`** — trocar `reportData` mock.
- [ ] **Step 6: Commit.** `git commit -m "feat: religa relatorios"`

### Task 18: Segurança (PIN) — config/seguranca

**Files:**
- Create: `src/lib/api/seguranca.functions.ts`, teste
- Modify: `src/routes/app.config.seguranca.tsx`

- [ ] **Step 1: Teste** — `definirPinFn({ data: { pin } })` (6 dígitos) seta `setSecurityKey`; `statusSegurancaFn` retorna `{ docOk, pinOk, twoFaOk:false }` (doc via `assertKycApproved`, pinOk via existência de security key).
- [ ] **Step 2: Rodar — falha.**
- [ ] **Step 3: Implementar** (validar `pin` `z.string().regex(/^\d{6}$/)`; nunca logar o PIN).
- [ ] **Step 4: Rodar — passa.**
- [ ] **Step 5: Ligar `app.config.seguranca.tsx`** — `onboardingSteps` (doc, pin) vêm de `statusSegurancaFn`; passo `2fa` fica `concluido:false` e recebe EmBreveOverlay na Fase 4.
- [ ] **Step 6: Commit.** `git commit -m "feat: religa seguranca (PIN + status)"`

### Task 19: Notificações

**Files:**
- Create: `src/lib/api/notificacoes.functions.ts`, teste
- Modify: componente do sino/topbar (em `src/components/app/`)

- [ ] **Step 1: Teste** — `listarNotificacoesFn` (shape `{id,titulo,mensagem,tempo,lida}`), `marcarLidaFn({ data: { id } })` anti-IDOR.
- [ ] **Step 2: Rodar — falha.**
- [ ] **Step 3: Implementar** (authMiddleware; `tempo` derivado de `createdAt` via helper `tempoRelativo`; criar helper se não existir no mock-data).
- [ ] **Step 4: Rodar — passa.**
- [ ] **Step 5: Ligar sino** — ler o componente em `src/components/app/` que usa `notificacoes` mock; trocar por query; `marcarLida` invalida.
- [ ] **Step 6: Commit.** `git commit -m "feat: religa notificacoes"`

### Task 20: Ajuda / Suporte

**Files:**
- Create: `src/lib/api/suporte.functions.ts`, teste
- Modify: `src/routes/app.ajuda.tsx`

- [ ] **Step 1: Teste** — `criarTicketFn({ data: { assunto, mensagem } })` cria ticket pro usuário; `listarTicketsFn`. `faqs`/`gerente` permanecem estáticos (mock).
- [ ] **Step 2: Rodar — falha.**
- [ ] **Step 3: Implementar** (authMiddleware + zod; ler `CriarTicketInput`).
- [ ] **Step 4: Rodar — passa.**
- [ ] **Step 5: Ligar `app.ajuda.tsx`** — form de ticket chama a fn; faqs/gerente seguem do mock.
- [ ] **Step 6: Commit.** `git commit -m "feat: religa ajuda/suporte (tickets)"`

---

## FASE 3 — Webhooks como server routes

### Task 21: Webhook BSPay (confirmação de pagamento)

**Files:**
- Create: `src/routes/api/webhook/bspay.ts`, teste
- Reference: lógica antiga em backup (`app/api/webhook/bspay/route.ts`) e `src/services/cobranca.ts` (`processCobrancaWebhook`), `src/services/webhook.ts`

- [ ] **Step 1: Teste** — POST com token válido e payload `PAID` credita cobrança (idempotente: 2ª vez não duplica); token inválido → 401; assinatura inválida → 401.
- [ ] **Step 2: Rodar — falha.**
- [ ] **Step 3: Implementar server route** (TanStack: `createServerFileRoute` com handler POST). Validar `BSPAY_WEBHOOK_TOKEN`/assinatura (`src/lib/bspay/sign.ts`), chamar `processCobrancaWebhook`. Sem sessão.
- [ ] **Step 4: Rodar — passa.**
- [ ] **Step 5: Commit.** `git commit -m "feat: webhook bspay como server route"`

### Task 22: Webhook Didit (KYC)

**Files:**
- Create: `src/routes/api/webhook/didit.ts`, teste

- [ ] **Step 1: Teste** — POST com assinatura válida atualiza status KYC; inválida → 401.
- [ ] **Step 2: Rodar — falha.**
- [ ] **Step 3: Implementar** — validar `DIDIT_WEBHOOK_SECRET`, chamar `processKycWebhook`.
- [ ] **Step 4: Rodar — passa.**
- [ ] **Step 5: Commit.** `git commit -m "feat: webhook didit como server route"`

---

## FASE 4 — Lacunas "em breve" (blur)

### Task 23: Payment Links borrado

**Files:** Modify: `src/routes/app.links.tsx`

- [ ] **Step 1:** Envolver o conteúdo da tela (que usa `paymentLinks` mock) com `<EmBreveOverlay>`. Manter o mock pro layout. Sem nova lógica.
- [ ] **Step 2:** Verificar visual no dev (`/app/links` borrado + selo).
- [ ] **Step 3: Commit.** `git commit -m "feat: /app/links em breve (blur)"`

### Task 24: Multi-moeda borrado (dashboard)

**Files:** Modify: o componente que renderiza `saldosMoeda` em `src/components/app/` ou `app.index.tsx`

- [ ] **Step 1:** Envolver só o widget de `saldosMoeda` com `<EmBreveOverlay>`. Saldo BRL real (Task 12) permanece nítido.
- [ ] **Step 2:** Verificar visual.
- [ ] **Step 3: Commit.** `git commit -m "feat: multi-moeda em breve (blur)"`

### Task 25: 2FA borrado (segurança)

**Files:** Modify: `src/routes/app.config.seguranca.tsx`

- [ ] **Step 1:** Envolver só o passo "Ativar 2FA" com `<EmBreveOverlay>`. Doc + PIN reais permanecem.
- [ ] **Step 2:** Verificar visual.
- [ ] **Step 3: Commit.** `git commit -m "feat: 2FA em breve (blur)"`

---

## FASE 5 — Endurecimento de segurança e verificação

### Task 26: Guard de rota autenticada (redirect)

**Files:** Modify: `src/routes/app.tsx`

- [ ] **Step 1: Teste** (se viável) ou verificação manual: acessar `/app` sem sessão redireciona para `/auth`.
- [ ] **Step 2: Implementar** — no `beforeLoad` da rota `/app`, chamar uma server fn `getUserIdFn` (server) ; se sem userId, `throw redirect({ to: '/auth' })`.
- [ ] **Step 3: Verificar.** `curl -i /app` sem cookie → 302/redirect.
- [ ] **Step 4: Commit.** `git commit -m "feat: guard de auth na rota /app"`

### Task 27: Logout liga no AppShell

**Files:** Modify: componente de menu/usuário em `src/components/app/`

- [ ] **Step 1:** Botão "Sair" chama `logoutFn` e navega `/`.
- [ ] **Step 2: Verificar.** Após logout, `/app` redireciona.
- [ ] **Step 3: Commit.** `git commit -m "feat: liga logout no AppShell"`

### Task 28: Aceite obrigatório de Termos/Privacidade no signup

**Files:** Modify: `src/components/auth/AuthCard.tsx`, `src/lib/api/auth.functions.ts`

- [ ] **Step 1: Teste** — `signupFn` rejeita quando `aceiteTermos !== true`.
- [ ] **Step 2: Implementar** — adicionar `aceiteTermos: z.literal(true)` no schema; o checkbox já existe na UI, só ligar o valor.
- [ ] **Step 3: Rodar — passa.**
- [ ] **Step 4: Commit.** `git commit -m "feat: aceite de termos obrigatorio no signup"`

### Task 29: Rate limiting (login/signup/envio)

**Files:** Create: `src/lib/server/rate-limit.ts`, teste; Modify: as 3 fns

- [ ] **Step 1: Teste** — limiter permite N tentativas e bloqueia a N+1 dentro da janela (in-memory por IP+chave; janela e limite configuráveis).
- [ ] **Step 2: Rodar — falha.**
- [ ] **Step 3: Implementar** — token bucket / fixed window in-memory (Map). Para produção multi-instância, deixar TODO documentado de trocar por Redis (Upstash). Obter IP via header (`x-forwarded-for`) no handler.
- [ ] **Step 4: Aplicar** nas fns `loginFn`, `signupFn`, `criarEnvioFn` (cedo, antes da lógica).
- [ ] **Step 5: Rodar — passa.**
- [ ] **Step 6: Commit.** `git commit -m "feat: rate limiting login/signup/envio"`

### Task 30: Verificar que segredos não vazam pro client

**Files:** nenhum (verificação)

- [ ] **Step 1: Build de produção.** Run: `npm run build`
- [ ] **Step 2: Grep no bundle client**

```bash
grep -rE 'BSPAY_CLIENT_SECRET|SESSION_SECRET|DIDIT_API_KEY|postgres://|postgresql://' dist/ .output/ 2>/dev/null && echo 'VAZOU' || echo 'OK sem segredos'
```

Expected: `OK sem segredos`. Se vazar, mover o uso pra dentro de `.handler`/`.server.ts`.

- [ ] **Step 3: Commit** (se houver correção).

### Task 31: Headers de segurança

**Files:** Modify: `vite.config.ts` ou um middleware de servidor TanStack

- [ ] **Step 1: Implementar** headers globais: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY` (ou CSP `frame-ancestors 'none'`), HSTS em produção, CSP básica permitindo self + scripts necessários.
- [ ] **Step 2: Verificar.** `curl -I http://localhost:3000/` mostra os headers.
- [ ] **Step 3: Commit.** `git commit -m "feat: security headers"`

### Task 32: Suíte completa verde + smoke manual E2E

**Files:** nenhum

- [ ] **Step 1: Rodar suíte** (Postgres de pé). Run: `npm test` → todos verdes (backend 253 + novas fns).
- [ ] **Step 2: Smoke manual** no dev: cadastro (com aceite) → login → onboarding/KYC → dashboard com saldo real → gerar QR (receber) → definir PIN → enviar (PIN) → ver no extrato → notificação → logout → `/app` redireciona.
- [ ] **Step 3: Documentar** resultado do smoke num comentário do PR.

### Task 33: Security review final

**Files:** nenhum (revisão)

- [ ] **Step 1:** Rodar a skill `security-review` sobre o diff da branch.
- [ ] **Step 2:** Tratar achados de severidade alta/média inline (novas tasks se necessário).
- [ ] **Step 3: Commit** das correções.

---

## Self-Review (cobertura do spec)

- §2 integração no diretório → Tasks 1–4. ✅
- §3 mapeamento (11 telas) → Tasks 10–20. ✅
- §4.1 sessão → Task 6. §4.2 money → Task 7. §4.3 transacao → Task 8. §4.4 webhooks → Tasks 21–22. §4.5 zod → Tasks 2/3b. ✅
- §5 padrão server fn → Tasks 10+. ✅
- §6 "em breve" blur (links/multi-moeda/2FA) → Tasks 23–25 + 9. ✅
- §7 testes → testes por task + Task 32. ✅
- §9 riscos (runtime DB, sessão, zod, webhook URL) → Tasks 5/6/3b/21. ✅
- Segurança (pedido do usuário) → §Princípios + Tasks 26–31, 33. ✅
- Funcionalidade (pedido do usuário) → Tasks 10–22 cobrem todo fluxo PIX. ✅

**Pendências a confirmar durante execução (ler o serviço antes de escrever asserção):** shapes exatos de `ResumoDashboard`, `StartKycInput/Result`, `ListarTransacoesResultado`, `obterRelatorio`, `CriarTicketInput`. As server fns referenciam funções já existentes; só o mapeamento de saída precisa do shape exato.
