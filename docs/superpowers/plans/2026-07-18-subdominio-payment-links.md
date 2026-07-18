# Subdomínio próprio para links de pagamento — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deixar o usuário escolher um subdomínio próprio (`joao.laranja.site`) que passa a ser usado automaticamente na geração de todos os links de pagamento dele, com um card de configuração visualmente integrado à página `/app/links`.

**Architecture:** Nova coluna `payment_subdomain` (única, nullable) em `users`. Resolução de host acontece dentro do server function `getCheckoutFn` (lê o header `host` da própria request via `getRequestHeaders()` — sem precisar tocar em `src/server.ts`), delegando para `resolveCheckoutBySlug`, que agora aceita o subdomínio extraído e 404 se ele não pertencer ao dono do link. Validação/CRUD do subdomínio segue o mesmo padrão já usado por `username` (`src/domain/username.ts` + `src/services/username.ts`), só que sem a trava de "1x só" — troca é livre. UI é um card novo (`SubdomainCard`) plugado direto em `app.links.index.tsx`, no mesmo vocabulário visual glass/dark já usado ali.

**Tech Stack:** TanStack Start (`createServerFn`/`createMiddleware`), Drizzle ORM (postgres-js), Zod, React Query, Tailwind, framer-motion, Vitest (testes de integração contra Postgres real via `DATABASE_URL_TEST`).

## Global Constraints

- Regex de subdomínio: `^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])?$` — 3 a 30 caracteres, `a-z0-9-`, sem hífen no início/fim, sem hífen duplicado.
- Reservados bloqueados (case-insensitive, já normalizado lowercase): `api`, `mcp`, `www`, `app`, `admin`, `mail`, `smtp`, `ftp`, `laranja`, `laranjapay`, `suporte`, `blog`, `docs`, `status`.
- Formato final do link: `https://{subdomain}.laranja.site/pay/{slug}` — mantém `/pay/`.
- Sem subdomínio configurado → link continua `{origin}/pay/{slug}` normalmente (opt-in, nunca obrigatório).
- Troca de subdomínio é livre (sem cooldown, sem limite de trocas).
- Domínio customizado externo do usuário está fora de escopo — não implementar aqui.
- Toda migration de banco é aplicada manualmente pós-deploy (`DATABASE_URL=... npx tsx src/db/migrate.ts`), Vercel não roda migrations sozinho.
- Testes de serviço usam Postgres real (`ensureMigrated()` + `truncateAll()` de `src/test/db.ts`), não mocks de banco.

---

### Task 1: Schema + migration da coluna `payment_subdomain`

**Files:**
- Modify: `src/db/schema/users.ts:18` (logo abaixo de `username`)
- Create: `migrations/0091_payment_subdomain.sql`
- Modify: `migrations/meta/_journal.json`

**Interfaces:**
- Produces: `users.paymentSubdomain: text | null` (coluna Drizzle), acessível via `import { users } from '@/db/schema'`.

- [ ] **Step 1: Adicionar a coluna no schema Drizzle**

Em `src/db/schema/users.ts`, logo depois da linha `usernameChanged: boolean('username_changed').notNull().default(false),` (linha 19), adicionar:

```ts
  // Subdomínio próprio pra links de pagamento (ex: joao.laranja.site). Troca livre,
  // sem trava de "1x só" como o username — ver src/services/payment-subdomain.ts.
  paymentSubdomain: text('payment_subdomain').unique(),
```

- [ ] **Step 2: Escrever a migration SQL**

Criar `migrations/0091_payment_subdomain.sql`:

```sql
ALTER TABLE users ADD COLUMN payment_subdomain text UNIQUE;
```

- [ ] **Step 3: Registrar a migration no journal**

Em `migrations/meta/_journal.json`, adicionar ao final do array `entries` (depois do bloco `idx: 90`):

```json
    {
      "idx": 91,
      "version": "7",
      "when": 1784450000000,
      "tag": "0091_payment_subdomain",
      "breakpoints": true
    }
```

- [ ] **Step 4: Rodar a migration no banco de teste**

Run: `cd /Users/r.montoya/projetos/ultrapay && DATABASE_URL_TEST=$DATABASE_URL_TEST npx tsx -e "import('./src/test/db').then(m => m.ensureMigrated()).then(() => console.log('ok'))"`
Expected: `ok` impresso, sem erro (a suíte de testes chama `ensureMigrated()` automaticamente também — este passo é só verificação manual antecipada).

- [ ] **Step 5: Commit**

```bash
git add src/db/schema/users.ts migrations/0091_payment_subdomain.sql migrations/meta/_journal.json
git commit -m "feat(db): adiciona users.payment_subdomain"
```

---

### Task 2: Domínio — validação e extração de subdomínio

**Files:**
- Create: `src/domain/payment-subdomain.ts`
- Test: `src/domain/payment-subdomain.test.ts`

**Interfaces:**
- Consumes: nada (módulo puro, sem dependências de banco).
- Produces:
  - `PAYMENT_SUBDOMAIN_RESERVED: readonly string[]`
  - `normalizePaymentSubdomain(input: string): string`
  - `validatePaymentSubdomain(s: string): { ok: boolean; error?: string }`
  - `extractUserSubdomain(host: string | undefined | null): string | null`

- [ ] **Step 1: Escrever os testes primeiro**

Criar `src/domain/payment-subdomain.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import {
  normalizePaymentSubdomain,
  validatePaymentSubdomain,
  extractUserSubdomain,
} from './payment-subdomain';

describe('normalizePaymentSubdomain', () => {
  it('trim e lowercase', () => {
    expect(normalizePaymentSubdomain('  Joao-Pay  ')).toBe('joao-pay');
  });
});

describe('validatePaymentSubdomain', () => {
  it('aceita subdomínio válido', () => {
    expect(validatePaymentSubdomain('joao-pay').ok).toBe(true);
  });
  it('rejeita curto demais', () => {
    expect(validatePaymentSubdomain('ab').ok).toBe(false);
  });
  it('rejeita longo demais', () => {
    expect(validatePaymentSubdomain('a'.repeat(31)).ok).toBe(false);
  });
  it('rejeita hífen no início/fim', () => {
    expect(validatePaymentSubdomain('-joao').ok).toBe(false);
    expect(validatePaymentSubdomain('joao-').ok).toBe(false);
  });
  it('rejeita hífen duplicado', () => {
    expect(validatePaymentSubdomain('joao--pay').ok).toBe(false);
  });
  it('rejeita caractere inválido', () => {
    expect(validatePaymentSubdomain('joao_pay').ok).toBe(false);
    expect(validatePaymentSubdomain('joão').ok).toBe(false);
  });
  it('rejeita reservado', () => {
    expect(validatePaymentSubdomain('api').ok).toBe(false);
    expect(validatePaymentSubdomain('admin').ok).toBe(false);
  });
});

describe('extractUserSubdomain', () => {
  it('extrai subdomínio de host válido', () => {
    expect(extractUserSubdomain('joao.laranja.site')).toBe('joao');
  });
  it('ignora porta (dev/local)', () => {
    expect(extractUserSubdomain('joao.laranja.site:3000')).toBe('joao');
  });
  it('retorna null pro apex', () => {
    expect(extractUserSubdomain('laranja.site')).toBeNull();
    expect(extractUserSubdomain('www.laranja.site')).toBeNull();
  });
  it('retorna null pra host indefinido', () => {
    expect(extractUserSubdomain(undefined)).toBeNull();
    expect(extractUserSubdomain(null)).toBeNull();
  });
  it('retorna null pra subdomínio reservado (api/mcp)', () => {
    expect(extractUserSubdomain('api.laranja.site')).toBeNull();
    expect(extractUserSubdomain('mcp.laranja.site')).toBeNull();
  });
  it('retorna null pra host de outro domínio', () => {
    expect(extractUserSubdomain('joao.outrosite.com')).toBeNull();
  });
  it('retorna null pra subdomínio de 2 níveis', () => {
    expect(extractUserSubdomain('a.b.laranja.site')).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar os testes e ver falhar**

Run: `npx vitest run src/domain/payment-subdomain.test.ts`
Expected: FAIL — `Cannot find module './payment-subdomain'`

- [ ] **Step 3: Implementar**

Criar `src/domain/payment-subdomain.ts`:

```ts
export const PAYMENT_SUBDOMAIN_RESERVED = [
  'api', 'mcp', 'www', 'app', 'admin', 'mail', 'smtp', 'ftp',
  'laranja', 'laranjapay', 'suporte', 'blog', 'docs', 'status',
] as const;

const RE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])?$/; // 3-30 chars, sem hífen na ponta

/** trim + lowercase. */
export function normalizePaymentSubdomain(input: string): string {
  return input.trim().toLowerCase();
}

export interface ValidationResult { ok: boolean; error?: string }

/** Valida um subdomínio JÁ normalizado. */
export function validatePaymentSubdomain(s: string): ValidationResult {
  if (s.length < 3 || s.length > 30) return { ok: false, error: 'use de 3 a 30 caracteres' };
  if (!RE.test(s)) return { ok: false, error: 'use letras minúsculas, números e hífen (sem hífen no início/fim)' };
  if (s.includes('--')) return { ok: false, error: 'não use hífen duplicado' };
  if ((PAYMENT_SUBDOMAIN_RESERVED as readonly string[]).includes(s)) return { ok: false, error: 'subdomínio reservado' };
  return { ok: true };
}

const APEX_HOSTS = new Set(['laranja.site', 'www.laranja.site']);

/** Extrai o subdomínio de usuário do host de uma request, ou null se não aplicável
 *  (domínio apex, subdomínio reservado/interno como api./mcp., host de outro domínio,
 *  ou mais de 1 nível de subdomínio). Porta (dev/local) é ignorada. */
export function extractUserSubdomain(host: string | undefined | null): string | null {
  if (!host) return null;
  const h = host.split(':')[0].toLowerCase();
  if (!h.endsWith('.laranja.site') || APEX_HOSTS.has(h)) return null;
  const sub = h.slice(0, -'.laranja.site'.length);
  if (!sub || sub.includes('.')) return null;
  if ((PAYMENT_SUBDOMAIN_RESERVED as readonly string[]).includes(sub)) return null;
  return sub;
}
```

- [ ] **Step 4: Rodar os testes e ver passar**

Run: `npx vitest run src/domain/payment-subdomain.test.ts`
Expected: PASS — todos os `it` verdes.

- [ ] **Step 5: Commit**

```bash
git add src/domain/payment-subdomain.ts src/domain/payment-subdomain.test.ts
git commit -m "feat(domain): validação e extração de subdomínio de pagamento"
```

---

### Task 3: Serviço — disponibilidade e troca de subdomínio

**Files:**
- Create: `src/services/payment-subdomain.ts`
- Test: `src/services/payment-subdomain.test.ts`

**Interfaces:**
- Consumes:
  - `normalizePaymentSubdomain`, `validatePaymentSubdomain` de `@/domain/payment-subdomain` (Task 2)
  - `users` de `@/db/schema`, `DomainError`/`ConflictError`/`NotFoundError` de `@/lib/errors`
  - `users.paymentSubdomain` (Task 1)
- Produces:
  - `paymentSubdomainDisponivelPara(db: DB, raw: string, userId: string): Promise<boolean>`
  - `alterarPaymentSubdomain(db: DB, userId: string, raw: string): Promise<string>`
  - `ownsPaymentSubdomain(db: DB, userId: string, subdomain: string): Promise<boolean>`

- [ ] **Step 1: Escrever os testes primeiro**

Criar `src/services/payment-subdomain.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users } from '@/db/schema';
import {
  paymentSubdomainDisponivelPara,
  alterarPaymentSubdomain,
  ownsPaymentSubdomain,
} from './payment-subdomain';
import { DomainError, ConflictError } from '@/lib/errors';

describe('paymentSubdomainDisponivelPara', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('false p/ reservado, inválido e p/ já usado por outro; true p/ livre e p/ o próprio dono', async () => {
    const { user: a } = await createUser();
    const { user: b } = await createUser();
    await testDb.update(users).set({ paymentSubdomain: 'ocupado' }).where(eq(users.id, a.id));

    expect(await paymentSubdomainDisponivelPara(testDb, 'api', b.id)).toBe(false);
    expect(await paymentSubdomainDisponivelPara(testDb, 'ocupado', b.id)).toBe(false);
    expect(await paymentSubdomainDisponivelPara(testDb, 'ocupado', a.id)).toBe(true); // é o próprio
    expect(await paymentSubdomainDisponivelPara(testDb, 'livre-99', b.id)).toBe(true);
  });
});

describe('alterarPaymentSubdomain', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('define o subdomínio e permite trocar de novo livremente', async () => {
    const { user } = await createUser();
    const r1 = await alterarPaymentSubdomain(testDb, user.id, 'Joao-Pay');
    expect(r1).toBe('joao-pay');
    const [row1] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(row1.paymentSubdomain).toBe('joao-pay');

    const r2 = await alterarPaymentSubdomain(testDb, user.id, 'joao-novo');
    expect(r2).toBe('joao-novo');
    const [row2] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(row2.paymentSubdomain).toBe('joao-novo');
  });

  it('rejeita formato inválido', async () => {
    const { user } = await createUser();
    await expect(alterarPaymentSubdomain(testDb, user.id, 'ab')).rejects.toThrow(DomainError);
  });

  it('rejeita reservado', async () => {
    const { user } = await createUser();
    await expect(alterarPaymentSubdomain(testDb, user.id, 'admin')).rejects.toThrow(DomainError);
  });

  it('rejeita já em uso por outro usuário', async () => {
    const { user: a } = await createUser();
    const { user: b } = await createUser();
    await alterarPaymentSubdomain(testDb, a.id, 'tomado');
    await expect(alterarPaymentSubdomain(testDb, b.id, 'tomado')).rejects.toThrow(ConflictError);
  });
});

describe('ownsPaymentSubdomain', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('true só quando bate com o dono', async () => {
    const { user: a } = await createUser();
    const { user: b } = await createUser();
    await alterarPaymentSubdomain(testDb, a.id, 'joao');
    expect(await ownsPaymentSubdomain(testDb, a.id, 'joao')).toBe(true);
    expect(await ownsPaymentSubdomain(testDb, b.id, 'joao')).toBe(false);
    expect(await ownsPaymentSubdomain(testDb, b.id, 'sem-subdominio')).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar os testes e ver falhar**

Run: `npx vitest run src/services/payment-subdomain.test.ts`
Expected: FAIL — `Cannot find module './payment-subdomain'`

- [ ] **Step 3: Implementar**

Criar `src/services/payment-subdomain.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { users } from '@/db/schema';
import { ConflictError, DomainError, NotFoundError } from '@/lib/errors';
import { normalizePaymentSubdomain, validatePaymentSubdomain } from '@/domain/payment-subdomain';

/** true se o subdomínio (já validado) está livre, ou já pertence ao próprio userId. */
export async function paymentSubdomainDisponivelPara(db: DB, raw: string, userId: string): Promise<boolean> {
  const s = normalizePaymentSubdomain(raw);
  if (!validatePaymentSubdomain(s).ok) return false;
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.paymentSubdomain, s));
  return !exists || exists.id === userId;
}

/** Troca o subdomínio do usuário. Sem trava de "1x só" (diferente de alterarUsername) —
 *  troca é livre, ver docs/superpowers/specs/2026-07-18-subdominio-payment-links-design.md. */
export async function alterarPaymentSubdomain(db: DB, userId: string, raw: string): Promise<string> {
  const s = normalizePaymentSubdomain(raw);
  const v = validatePaymentSubdomain(s);
  if (!v.ok) throw new DomainError(v.error ?? 'subdomínio inválido', 'INVALID_SUBDOMAIN');

  const [me] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId));
  if (!me) throw new NotFoundError('usuário não encontrado');

  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.paymentSubdomain, s));
  if (taken && taken.id !== userId) throw new ConflictError('subdomínio já em uso');

  try {
    await db.update(users).set({ paymentSubdomain: s }).where(eq(users.id, userId));
  } catch (err) {
    if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
      throw new ConflictError('subdomínio já em uso');
    }
    throw err;
  }
  return s;
}

/** true se `subdomain` (já normalizado, extraído do host da request) pertence a `userId`. */
export async function ownsPaymentSubdomain(db: DB, userId: string, subdomain: string): Promise<boolean> {
  const [row] = await db.select({ sub: users.paymentSubdomain }).from(users).where(eq(users.id, userId));
  return row?.sub === subdomain;
}
```

- [ ] **Step 4: Rodar os testes e ver passar**

Run: `npx vitest run src/services/payment-subdomain.test.ts`
Expected: PASS — todos os `it` verdes.

- [ ] **Step 5: Commit**

```bash
git add src/services/payment-subdomain.ts src/services/payment-subdomain.test.ts
git commit -m "feat(services): disponibilidade e troca de payment_subdomain"
```

---

### Task 4: Enforcement de dono no checkout público (via subdomínio)

**Files:**
- Modify: `src/services/checkout-resolver.ts`
- Modify: `src/services/payment-link.ts:409` (`getCheckoutView`)
- Modify: `src/services/checkout-resolver.test.ts`

**Interfaces:**
- Consumes: `ownsPaymentSubdomain` de `@/services/payment-subdomain` (Task 3)
- Produces:
  - `resolveCheckoutBySlug(db: DB, slug: string, hostSubdomain?: string | null): Promise<ResolvedCheckout>` (assinatura estendida, 3º parâmetro opcional — chamadas existentes sem o 3º argumento continuam funcionando)
  - `getCheckoutView(db: DB, slug: string, hostSubdomain?: string | null): Promise<CheckoutView | null>` (idem)

- [ ] **Step 1: Escrever o teste primeiro (adicionar ao arquivo existente)**

Em `src/services/checkout-resolver.test.ts`, adicionar `import` e um novo `describe` ao final do arquivo:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarLink } from './payment-link';
import { alterarPaymentSubdomain } from './payment-subdomain';
import { resolveCheckoutBySlug } from './checkout-resolver';

// ... (describe existente 'checkout-resolver' permanece igual, sem alterar)

describe('resolveCheckoutBySlug com hostSubdomain', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('resolve normalmente quando hostSubdomain é null/undefined (domínio apex)', async () => {
    const { user } = await createUser({});
    const { link } = await criarLink(testDb, {
      userId: user.id, title: 'X',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    const r = await resolveCheckoutBySlug(testDb, link.slug, null);
    expect(r.link.id).toBe(link.id);
  });

  it('resolve quando hostSubdomain bate com o dono do link', async () => {
    const { user } = await createUser({});
    await alterarPaymentSubdomain(testDb, user.id, 'joao');
    const { link } = await criarLink(testDb, {
      userId: user.id, title: 'X',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    const r = await resolveCheckoutBySlug(testDb, link.slug, 'joao');
    expect(r.link.id).toBe(link.id);
  });

  it('404 quando hostSubdomain é de outro usuário', async () => {
    const { user: dono } = await createUser({});
    const { user: outro } = await createUser({});
    await alterarPaymentSubdomain(testDb, outro.id, 'outro-user');
    const { link } = await criarLink(testDb, {
      userId: dono.id, title: 'X',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    await expect(resolveCheckoutBySlug(testDb, link.slug, 'outro-user')).rejects.toThrow('link não encontrado');
  });

  it('404 quando hostSubdomain não pertence a ninguém', async () => {
    const { user } = await createUser({});
    const { link } = await criarLink(testDb, {
      userId: user.id, title: 'X',
      planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    });
    await expect(resolveCheckoutBySlug(testDb, link.slug, 'ninguem-tem')).rejects.toThrow('link não encontrado');
  });
});
```

- [ ] **Step 2: Rodar o teste e ver falhar**

Run: `npx vitest run src/services/checkout-resolver.test.ts`
Expected: FAIL — `Expected 2 arguments, but got 3` (TS) ou `ownsPaymentSubdomain is not a function` / os testes de hostSubdomain retornam sem lançar.

- [ ] **Step 3: Implementar — estender `resolveCheckoutBySlug`**

Em `src/services/checkout-resolver.ts`, substituir o conteúdo inteiro por:

```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { paymentLinks, type PaymentLink } from '@/db/schema';
import { NotFoundError } from '@/lib/errors';
import { ownsPaymentSubdomain } from '@/services/payment-subdomain';

export interface ResolvedCheckout {
  link: PaymentLink;
}

/** Resolve um slug público para o link. O antigo modo `priceMode === 'offer'` (produto+oferta
 *  vinculados diretamente ao link) foi removido junto com as colunas de preço de
 *  `payment_links` (Task 2) — preço agora vive inteiramente em `link_plans` (Task 6).
 *
 *  `hostSubdomain`: subdomínio extraído do host da request (ver domain/payment-subdomain
 *  `extractUserSubdomain`), ou null/undefined quando o acesso é pelo domínio apex — nesse
 *  caso nenhuma checagem extra é feita. Quando presente, o link só resolve se o subdomínio
 *  pertencer ao dono do link (evita `outro-user.laranja.site/pay/slug-do-joao`). */
export async function resolveCheckoutBySlug(db: DB, slug: string, hostSubdomain?: string | null): Promise<ResolvedCheckout> {
  const [link] = await db.select().from(paymentLinks).where(eq(paymentLinks.slug, slug));
  if (!link) throw new NotFoundError('link não encontrado');
  if (hostSubdomain) {
    const owns = await ownsPaymentSubdomain(db, link.userId, hostSubdomain);
    if (!owns) throw new NotFoundError('link não encontrado');
  }
  return { link };
}
```

- [ ] **Step 4: Propagar o parâmetro em `getCheckoutView`**

Em `src/services/payment-link.ts:409`, a assinatura atual é:

```ts
export async function getCheckoutView(db: DB, slug: string): Promise<CheckoutView | null> {
  let resolved;
  try {
    resolved = await resolveCheckoutBySlug(db, slug);
  } catch {
    return null;
  }
```

Trocar por:

```ts
export async function getCheckoutView(db: DB, slug: string, hostSubdomain?: string | null): Promise<CheckoutView | null> {
  let resolved;
  try {
    resolved = await resolveCheckoutBySlug(db, slug, hostSubdomain);
  } catch {
    return null;
  }
```

(o resto da função permanece idêntico — o parâmetro só precisa chegar até a chamada de `resolveCheckoutBySlug`).

- [ ] **Step 5: Rodar os testes e ver passar**

Run: `npx vitest run src/services/checkout-resolver.test.ts`
Expected: PASS — todos os `it` verdes, incluindo os 4 novos de `resolveCheckoutBySlug com hostSubdomain`.

Rodar também a suíte inteira de payment-link pra garantir que nada quebrou com a mudança de assinatura:

Run: `npx vitest run src/services/payment-link.test.ts src/services/payment-link-checkout.test.ts src/services/payment-link-boleto.test.ts`
Expected: PASS — nenhuma regressão (essas suítes chamam `getCheckoutView(db, slug)` só com 2 argumentos, que continua válido pois o 3º é opcional).

- [ ] **Step 6: Commit**

```bash
git add src/services/checkout-resolver.ts src/services/checkout-resolver.test.ts src/services/payment-link.ts
git commit -m "feat(services): resolveCheckoutBySlug 404 quando subdomínio não bate com o dono"
```

---

### Task 5: Server functions — CRUD do subdomínio + wiring no checkout público

**Files:**
- Create: `src/lib/api/payment-subdomain.functions.ts`
- Modify: `src/lib/api/payment-link.functions.ts:130` (`getCheckoutFn`)

**Interfaces:**
- Consumes:
  - `authMiddleware` de `@/lib/auth-middleware`
  - `normalizePaymentSubdomain`, `validatePaymentSubdomain`, `extractUserSubdomain` de `@/domain/payment-subdomain` (Task 2)
  - `paymentSubdomainDisponivelPara`, `alterarPaymentSubdomain` de `@/services/payment-subdomain` (Task 3)
  - `getCheckoutView(db, slug, hostSubdomain?)` de `@/services/payment-link` (Task 4)
- Produces (consumidos pelo frontend na Task 6):
  - `getMyPaymentSubdomainFn(): Promise<{ subdomain: string | null }>`
  - `checkPaymentSubdomainAvailableFn(args: { data: { subdomain: string } }): Promise<{ available: boolean; reason?: string }>`
  - `updatePaymentSubdomainFn(args: { data: { subdomain: string } }): Promise<{ subdomain: string }>`

- [ ] **Step 1: Criar as server functions de subdomínio**

Criar `src/lib/api/payment-subdomain.functions.ts`:

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const getMyPaymentSubdomainFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const [row] = await getDb()
      .select({ subdomain: users.paymentSubdomain })
      .from(users)
      .where(eq(users.id, context.userId));
    return { subdomain: row?.subdomain ?? null };
  });

export const checkPaymentSubdomainAvailableFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ subdomain: z.string().min(1).max(40) }))
  .handler(async ({ context, data }) => {
    const { normalizePaymentSubdomain, validatePaymentSubdomain } = await import('@/domain/payment-subdomain');
    const s = normalizePaymentSubdomain(data.subdomain);
    const v = validatePaymentSubdomain(s);
    if (!v.ok) return { available: false, reason: v.error };

    const { getDb } = await import('@/lib/server/db.server');
    const { paymentSubdomainDisponivelPara } = await import('@/services/payment-subdomain');
    const available = await paymentSubdomainDisponivelPara(getDb(), s, context.userId);
    return { available, reason: available ? undefined : 'subdomínio já em uso' };
  });

export const updatePaymentSubdomainFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ subdomain: z.string().min(1).max(40) }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { alterarPaymentSubdomain } = await import('@/services/payment-subdomain');
    const subdomain = await alterarPaymentSubdomain(getDb(), context.userId, data.subdomain);
    return { subdomain };
  });
```

- [ ] **Step 2: Ligar a extração do host no checkout público**

Em `src/lib/api/payment-link.functions.ts:130`, o handler atual de `getCheckoutFn` começa com:

```ts
export const getCheckoutFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ slug: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCheckoutView } = await import('@/services/payment-link');
    const db = getDb();
    const view = await getCheckoutView(db, data.slug);
```

Trocar por:

```ts
export const getCheckoutFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ slug: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCheckoutView } = await import('@/services/payment-link');
    const { getRequestHeaders } = await import('@tanstack/react-start/server');
    const { extractUserSubdomain } = await import('@/domain/payment-subdomain');
    const headers = getRequestHeaders();
    const host = (headers as unknown as Record<string, string | undefined>)['host'];
    const hostSubdomain = extractUserSubdomain(host);
    const db = getDb();
    const view = await getCheckoutView(db, data.slug, hostSubdomain);
```

(o resto do handler — registro de clique — permanece idêntico, só usa `view` como já usava).

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos relacionados a `payment-subdomain.functions.ts` ou `payment-link.functions.ts`.

- [ ] **Step 4: Rodar a suíte completa de novo (regressão)**

Run: `npx vitest run src/services/payment-link-checkout.test.ts src/services/checkout-resolver.test.ts src/services/payment-subdomain.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/api/payment-subdomain.functions.ts src/lib/api/payment-link.functions.ts
git commit -m "feat(api): server functions de payment_subdomain + host-check no checkout público"
```

---

### Task 6: Componente visual `SubdomainCard`

**Files:**
- Create: `src/painel/components/SubdomainCard.tsx`

**Interfaces:**
- Consumes: `getMyPaymentSubdomainFn`, `checkPaymentSubdomainAvailableFn`, `updatePaymentSubdomainFn` de `@/lib/api/payment-subdomain.functions` (Task 5)
- Produces: `export function SubdomainCard(): JSX.Element` — sem props, usa React Query internamente com `queryKey: ["payment-subdomain"]` (mesma key que a Task 7 reutiliza em `app.links.index.tsx`).

Esse componente não tem lógica de banco/negócio pra testar isoladamente (é puramente apresentação + chamadas às server functions já testadas nas Tasks 3-5) — a verificação é visual/manual, feita na Task 7 depois de plugado na página real.

- [ ] **Step 1: Criar o componente**

Criar `src/painel/components/SubdomainCard.tsx`:

```tsx
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Globe, Check, X, Loader2 } from "lucide-react";
import {
  getMyPaymentSubdomainFn,
  checkPaymentSubdomainAvailableFn,
  updatePaymentSubdomainFn,
} from "@/lib/api/payment-subdomain.functions";

type CheckStatus = "idle" | "checking" | "available" | "unavailable";

export function SubdomainCard() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["payment-subdomain"],
    queryFn: () => getMyPaymentSubdomainFn(),
  });
  const current = data?.subdomain ?? null;

  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<CheckStatus>("idle");
  const [reason, setReason] = useState<string | undefined>();

  const startEditing = () => {
    setValue(current ?? "");
    setStatus("idle");
    setEditing(true);
  };

  useEffect(() => {
    if (!editing) return;
    const v = value.trim().toLowerCase();
    if (!v || v === current) {
      setStatus("idle");
      return;
    }
    setStatus("checking");
    const t = setTimeout(async () => {
      try {
        const r = await checkPaymentSubdomainAvailableFn({ data: { subdomain: v } });
        setStatus(r.available ? "available" : "unavailable");
        setReason(r.reason);
      } catch {
        setStatus("unavailable");
        setReason("erro ao verificar");
      }
    }, 400);
    return () => clearTimeout(t);
  }, [value, editing, current]);

  const save = useMutation({
    mutationFn: (subdomain: string) => updatePaymentSubdomainFn({ data: { subdomain } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-subdomain"] });
      setEditing(false);
    },
  });

  const canSave = status === "available" && value.trim().length > 0;

  const IconBadge = (
    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ff6a00]/10">
      <Globe className="h-5 w-5 text-[#ff6a00]" />
    </div>
  );

  if (!editing && current) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          {IconBadge}
          <div>
            <div className="flex items-center gap-2">
              <p className="font-mono text-[15px] text-white">{current}.laranja.site</p>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-emerald-400">
                Ativo
              </span>
            </div>
            <p className="mt-0.5 text-[13px] text-white/45">Seus links usam esse subdomínio automaticamente.</p>
          </div>
        </div>
        <button
          onClick={startEditing}
          className="text-sm font-medium text-white/60 transition-colors hover:text-white"
        >
          Trocar
        </button>
      </div>
    );
  }

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          {IconBadge}
          <div>
            <p className="text-[15px] font-semibold text-white">Tenha seu próprio subdomínio</p>
            <p className="mt-0.5 text-[13px] text-white/45">
              Troque laranja.site pelo seu nome nos links que você compartilha.
            </p>
          </div>
        </div>
        <button
          onClick={startEditing}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-gradient-brand px-5 text-sm font-semibold text-primary-foreground"
        >
          Configurar
        </button>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      className="space-y-3 rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl"
    >
      <div className="flex items-center gap-3">
        {IconBadge}
        <p className="text-[15px] font-semibold text-white">Escolha seu subdomínio</p>
      </div>

      <div className="flex items-center rounded-xl border border-white/[0.08] bg-white/[0.03] pl-4 pr-3 transition-colors focus-within:border-[#ff6a00]/50">
        <span className="shrink-0 font-mono text-sm text-white/40">https://</span>
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value.toLowerCase())}
          placeholder="seu-nome"
          className="h-11 min-w-0 flex-1 bg-transparent font-mono text-sm text-white outline-none"
        />
        <span className="shrink-0 font-mono text-sm text-white/40">.laranja.site</span>
        <div className="ml-2 grid h-5 w-5 shrink-0 place-items-center">
          {status === "checking" && <Loader2 className="h-4 w-4 animate-spin text-white/40" />}
          {status === "available" && <Check className="h-4 w-4 text-emerald-400" />}
          {status === "unavailable" && <X className="h-4 w-4 text-red-400/80" />}
        </div>
      </div>

      {status === "unavailable" && reason && (
        <p className="text-[12px] text-red-400/80">{reason}</p>
      )}

      <p className="font-mono text-[12px] text-white/50">
        Seu link vai ficar assim: {(value.trim() || "seu-nome").toLowerCase()}.laranja.site/pay/seu-link
      </p>

      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={() => canSave && save.mutate(value.trim().toLowerCase())}
          disabled={!canSave || save.isPending}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-brand px-5 text-sm font-semibold text-primary-foreground disabled:opacity-40"
        >
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Salvar
        </button>
        <button
          onClick={() => setEditing(false)}
          className="h-10 rounded-xl px-4 text-sm font-medium text-white/50 transition-colors hover:text-white"
        >
          Cancelar
        </button>
      </div>
    </motion.div>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros em `SubdomainCard.tsx`.

- [ ] **Step 3: Commit**

```bash
git add src/painel/components/SubdomainCard.tsx
git commit -m "feat(ui): componente SubdomainCard"
```

---

### Task 7: Wiring em `/app/links` — card + URLs com subdomínio

**Files:**
- Modify: `src/routes/app.links.index.tsx`

**Interfaces:**
- Consumes: `SubdomainCard` (Task 6), `getMyPaymentSubdomainFn` de `@/lib/api/payment-subdomain.functions` (Task 5)

- [ ] **Step 1: Importar o card e a query de subdomínio**

Em `src/routes/app.links.index.tsx:1-10`, adicionar aos imports existentes:

```tsx
import { SubdomainCard } from "@/painel/components/SubdomainCard";
import { getMyPaymentSubdomainFn } from "@/lib/api/payment-subdomain.functions";
```

- [ ] **Step 2: Buscar o subdomínio atual e derivar o host de exibição**

Em `LinksPage` (linha 37 em diante), logo depois da linha `const { data: resumo } = useQuery(...)` (linha 42), adicionar:

```tsx
  const { data: subdomainData } = useQuery({
    queryKey: ["payment-subdomain"],
    queryFn: () => getMyPaymentSubdomainFn(),
  });
```

Depois, trocar a linha 48 (`const origin = ...`) e a função `copy` (linhas 48-54) por:

```tsx
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const displayHost = subdomainData?.subdomain ? `https://${subdomainData.subdomain}.laranja.site` : origin;

  const copy = (slug: string) => {
    navigator.clipboard?.writeText(`${displayHost}/pay/${slug}`);
    setCopied(slug);
    setTimeout(() => setCopied(null), 1500);
  };
```

- [ ] **Step 3: Refletir o subdomínio na URL exibida em cada card de link**

Na linha 143 (dentro do `.map` de `filtered`), trocar:

```tsx
                <p className="mt-0.5 truncate font-mono text-[12px] text-white/40">{origin}/pay/{l.slug}</p>
```

por:

```tsx
                <p className="mt-0.5 truncate font-mono text-[12px] text-white/40">{displayHost}/pay/{l.slug}</p>
```

- [ ] **Step 4: Plugar o card na página**

Entre o grid de stats (linhas 84-88, fecha em `</div>` na 88) e o `<Banner ...>` (linha 90), adicionar:

```tsx
      <SubdomainCard />

```

Ou seja, o bloco fica:

```tsx
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((s) => (
          <GlassStat key={s.label} label={s.label} value={s.value} icon={<s.icon className="h-4 w-4" />} />
        ))}
      </div>

      <SubdomainCard />

      <Banner
        src="/images/links-banner.png"
        alt="Pintura de uma máscara de palhaço com losangos azuis, em tons de laranja"
      >
```

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos em `app.links.index.tsx`.

- [ ] **Step 6: Testar manualmente no navegador**

Run: `npm run dev` (ou o comando de dev do projeto), abrir `/app/links` logado.

Verificar visualmente:
1. Card "Tenha seu próprio subdomínio" aparece entre os stats e o banner.
2. Clicar "Configurar" expande o formulário inline (input com `https://` / `.laranja.site`).
3. Digitar um subdomínio válido e disponível → ícone de check verde aparece após ~400ms, botão "Salvar" habilita.
4. Digitar um reservado (ex: `admin`) → ícone `X` vermelho + mensagem "subdomínio reservado".
5. Salvar com sucesso → card colapsa pro estado "Ativo" com o subdomínio + badge verde.
6. URLs dos links na listagem abaixo (e o botão de copiar) passam a usar `{subdomain}.laranja.site`.
7. Clicar "Trocar" reabre o formulário com o subdomínio atual pré-preenchido.

- [ ] **Step 7: Commit**

```bash
git add src/routes/app.links.index.tsx
git commit -m "feat(ui): pluga SubdomainCard e usa subdomínio nas URLs de /app/links"
```

---

## Pós-implementação (infra, fora deste plano)

Antes do card funcionar em produção de verdade (subdomínios resolvendo pro app), alguém precisa, fora do código:

1. Vercel dashboard → Project → Domains → adicionar `*.laranja.site`.
2. DNS do domínio `laranja.site` → registro `CNAME *.laranja.site → cname.vercel-dns.com` (ou o que a tela de adicionar domínio da Vercel instruir).
3. Rodar a migration 0091 em produção pós-deploy: `DATABASE_URL=... npx tsx src/db/migrate.ts`.

Sem os passos 1-2, o card salva o subdomínio normalmente e os links mudam de URL — mas o host `{subdomain}.laranja.site` não resolve pra nada até o DNS/domínio wildcard estar configurado.
