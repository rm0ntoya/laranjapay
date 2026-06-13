# UltraPay — Plano 1: Fundação (Backend + Ledger + Segurança + Auth) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir a fundação técnica do UltraPay — scaffold Next.js, motor de taxa, schema de banco, ledger contábil atômico, processamento idempotente de webhook, autenticação e chave de segurança — com garantias de integridade financeira testadas (não sacar além do saldo, não duplicar depósito, isolamento de conta).

**Architecture:** Monólito Next.js (App Router) full-stack em TypeScript. Lógica de domínio pura (dinheiro, taxa) isolada e 100% testável por unidade. Persistência em Postgres (Neon) via Drizzle ORM com transações ACID; integridade de saldo garantida por `UPDATE ... WHERE saldo >= total` condicional + constraint `CHECK (saldo >= 0)` + ledger append-only. Idempotência de webhook por chave única do evento. Auth com Argon2id + sessão em cookie httpOnly. TDD em toda a camada de domínio e de dados.

**Tech Stack:** Next.js 16 (App Router), TypeScript, Tailwind CSS, shadcn/ui, Drizzle ORM + drizzle-kit, Postgres (Neon / local Docker para testes), `postgres` (postgres-js driver), Vitest, `@node-rs/argon2`, `zod`, pnpm, Node.js 24.

**Pré-requisitos do ambiente:**
- Node.js 24 (`node -v` → v24.x), pnpm (`corepack enable && corepack prepare pnpm@latest --activate`).
- Docker (para Postgres de teste local) **ou** uma branch Neon de teste. Connection string em `DATABASE_URL` (dev) e `DATABASE_URL_TEST` (testes).
- Este plano assume diretório de projeto vazio em `/Users/r.montoya/projetos/ultrapay`.

**Convenções:**
- Dinheiro **sempre** em centavos inteiros (`number` que representa int; validado ≥0 onde aplicável).
- Mensagens de commit em Conventional Commits.
- Caminhos de arquivo sempre relativos à raiz do projeto.
- Após cada Task: `pnpm test` verde antes de commitar.

**Escopo deste plano (Plano 1) vs próximos:**
- **Plano 1 (este):** scaffold, money utils, fee engine, schema, ledger service, webhook idempotente, auth, security key, authorization helper.
- Plano 2: Onboarding/KYC (UI + upload + estados). Plano 3: Receber (cobrança, QR, status). Plano 4: Enviar (cash-out, chave de segurança UI, comprovante). Plano 5: Extrato + Relatórios. Plano 6: Configurações + API de revenda. Integração bspay real entra como adapter nos planos 3/4 (neste plano a bspay é abstraída atrás de uma interface e mockada).

---

## Mapa de arquivos (decisões de decomposição)

```
ultrapay/
  package.json
  tsconfig.json
  vitest.config.ts
  drizzle.config.ts
  .env.local                      # DATABASE_URL, secrets (gitignored)
  .env.test                       # DATABASE_URL_TEST (gitignored)
  app/                            # Next.js App Router (UI nos planos seguintes)
    layout.tsx
    globals.css
  src/
    domain/
      money.ts                    # centavos: parse/format/guards
      money.test.ts
      fee/
        fee-config.ts             # tipos + config de taxa (bps + fixo)
        fee-engine.ts             # fee(), cashIn face/líquido, cashOut, aMax
        fee-engine.test.ts
      cpf.ts                      # validação de CPF (dígito verificador)
      cpf.test.ts
    db/
      schema/
        users.ts
        contas.ts
        transacoes.ts             # transacao + ledger_entry + webhook dedupe
        security.ts               # security_key + audit_log
        index.ts                  # re-export + relations
      client.ts                   # conexão Drizzle (singleton)
      migrate.ts                  # runner de migration programático (testes)
    services/
      ledger.ts                   # creditConfirmed, debitReserve, reverse, getSaldo
      ledger.test.ts
      webhook.ts                  # processBspayEvent (idempotente)
      webhook.test.ts
      auth.ts                     # hashPassword, verifyPassword, signup, login
      auth.test.ts
      security-key.ts             # setSecurityKey, verifySecurityKey (+ lockout)
      security-key.test.ts
      authorization.ts            # assertOwnership / ownedBy (anti-IDOR)
      authorization.test.ts
    lib/
      errors.ts                   # erros de domínio tipados
      bspay/
        types.ts                  # contrato do PSP (interface)
        mock.ts                   # implementação fake para testes/dev
    test/
      db.ts                       # harness: migrate + truncate entre testes
      factories.ts                # criadores de usuário/conta para testes
  migrations/                     # SQL gerado pelo drizzle-kit
```

**Responsabilidades:** `domain/*` é lógica pura sem I/O (testes rápidos, sem DB). `db/*` é schema e conexão. `services/*` orquestra domínio + DB em transações. `lib/*` é infra compartilhada (erros, contrato bspay). `test/*` é harness de teste.

---

## Task 0: Scaffold do projeto Next.js + Tailwind

**Files:**
- Create: `package.json`, `tsconfig.json`, `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `.gitignore`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`

- [ ] **Step 1: Inicializar git e Next.js**

Run:
```bash
cd /Users/r.montoya/projetos/ultrapay
git init
pnpm dlx create-next-app@latest . --ts --tailwind --app --src-dir=false --import-alias "@/*" --use-pnpm --no-eslint --yes
```
Expected: estrutura Next.js criada (`app/`, `package.json`, `tailwind.config.ts`). Se perguntar Turbopack, aceitar default.

- [ ] **Step 2: Garantir `.gitignore` cobre ambientes e artefatos**

Adicionar (append) ao `.gitignore`:
```
.env.local
.env.test
.superpowers/
node_modules
.next
coverage
```

- [ ] **Step 3: Commit do scaffold**

```bash
git add -A
git commit -m "chore: scaffold Next.js app with TypeScript and Tailwind"
```

---

## Task 1: Setup do Vitest

**Files:**
- Create: `vitest.config.ts`, `src/domain/smoke.test.ts`
- Modify: `package.json` (scripts)

- [ ] **Step 1: Instalar Vitest**

Run:
```bash
pnpm add -D vitest @vitest/coverage-v8 dotenv
```
Expected: dependências adicionadas.

- [ ] **Step 2: Criar `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    include: ['src/**/*.test.ts'],
    setupFiles: [],
    pool: 'forks', // isolamento por arquivo (importante para testes de DB)
    poolOptions: { forks: { singleFork: false } },
  },
  resolve: { alias: { '@': resolve(__dirname, '.') } },
});
```

- [ ] **Step 3: Adicionar scripts ao `package.json`**

No campo `"scripts"`, adicionar:
```json
"test": "vitest run",
"test:watch": "vitest",
"test:cov": "vitest run --coverage",
"db:generate": "drizzle-kit generate",
"db:migrate": "tsx src/db/migrate.ts"
```

- [ ] **Step 4: Smoke test**

`src/domain/smoke.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
describe('smoke', () => {
  it('runs vitest', () => { expect(1 + 1).toBe(2); });
});
```

- [ ] **Step 5: Rodar e verificar verde**

Run: `pnpm test`
Expected: PASS — 1 passed.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "test: configure vitest with node environment and aliases"
```

---

## Task 2: Utilitários de dinheiro (centavos)

**Files:**
- Create: `src/domain/money.ts`, `src/domain/money.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

`src/domain/money.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { formatBRL, parseBRLToCents, assertCents, isValidCents } from '@/src/domain/money';

describe('formatBRL', () => {
  it('formats integer cents as BRL currency', () => {
    expect(formatBRL(100000)).toBe('R$ 1.000,00');
    expect(formatBRL(97950)).toBe('R$ 979,50');
    expect(formatBRL(0)).toBe('R$ 0,00');
    expect(formatBRL(5)).toBe('R$ 0,05');
  });
});

describe('parseBRLToCents', () => {
  it('parses masked BRL string to integer cents', () => {
    expect(parseBRLToCents('1.000,00')).toBe(100000);
    expect(parseBRLToCents('R$ 979,50')).toBe(97950);
    expect(parseBRLToCents('0,05')).toBe(5);
    expect(parseBRLToCents('10')).toBe(1000); // "10" => R$10,00
  });
  it('returns 0 for empty/garbage', () => {
    expect(parseBRLToCents('')).toBe(0);
    expect(parseBRLToCents('abc')).toBe(0);
  });
});

describe('isValidCents / assertCents', () => {
  it('accepts non-negative safe integers', () => {
    expect(isValidCents(0)).toBe(true);
    expect(isValidCents(100000)).toBe(true);
  });
  it('rejects negatives, floats, NaN', () => {
    expect(isValidCents(-1)).toBe(false);
    expect(isValidCents(10.5)).toBe(false);
    expect(isValidCents(Number.NaN)).toBe(false);
  });
  it('assertCents throws on invalid', () => {
    expect(() => assertCents(-5)).toThrow();
    expect(() => assertCents(1.5)).toThrow();
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/domain/money.test.ts`
Expected: FAIL — "Failed to resolve import '@/src/domain/money'".

- [ ] **Step 3: Implementar `money.ts`**

`src/domain/money.ts`:
```ts
/** Dinheiro é SEMPRE inteiro de centavos. Nunca float em aritmética financeira. */

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function isValidCents(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

export function assertCents(value: number): void {
  if (!Number.isInteger(value)) throw new Error(`cents must be integer, got ${value}`);
  if (value < 0) throw new Error(`cents must be >= 0, got ${value}`);
  if (value > Number.MAX_SAFE_INTEGER) throw new Error(`cents overflow: ${value}`);
}

export function formatBRL(cents: number): string {
  return brl.format(cents / 100);
}

/** Aceita "1.000,00", "R$ 979,50", "10" (=> 1000). Dígitos => centavos quando há vírgula;
 *  sem vírgula, interpreta como reais inteiros. */
export function parseBRLToCents(input: string): number {
  if (!input) return 0;
  const cleaned = input.replace(/[^\d,]/g, '');
  if (!cleaned) return 0;
  if (cleaned.includes(',')) {
    const [intPart, fracRaw = ''] = cleaned.split(',');
    const frac = (fracRaw + '00').slice(0, 2);
    const cents = Number(intPart || '0') * 100 + Number(frac || '0');
    return Number.isFinite(cents) ? cents : 0;
  }
  const reais = Number(cleaned);
  return Number.isFinite(reais) ? reais * 100 : 0;
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/domain/money.test.ts`
Expected: PASS — all green.

> Nota: `Intl` insere espaço **não separável** (` `) entre "R$" e o número. Os asserts usam ` ` propositalmente. Se o runtime ICU divergir, ajustar os asserts ao output real (`console.log(JSON.stringify(formatBRL(100000)))`).

- [ ] **Step 5: Commit**

```bash
git add src/domain/money.ts src/domain/money.test.ts
git commit -m "feat(domain): integer-cents money utils (formatBRL, parseBRLToCents, guards)"
```

---

## Task 3: Config de taxa e função `fee()`

**Files:**
- Create: `src/domain/fee/fee-config.ts`, `src/domain/fee/fee-engine.ts`, `src/domain/fee/fee-engine.test.ts`

- [ ] **Step 1: Escrever os testes que falham (config + fee base)**

`src/domain/fee/fee-engine.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { fee } from '@/src/domain/fee/fee-engine';
import type { FeeSchedule } from '@/src/domain/fee/fee-config';

const schedule: FeeSchedule = { percentBps: 200, fixedCents: 50 }; // 2% + R$0,50

describe('fee()', () => {
  it('computes percent (ceil) + fixed', () => {
    expect(fee(100000, schedule)).toBe(2050); // ceil(100000*200/10000)=2000 +50
    expect(fee(50000, schedule)).toBe(1050);  // 1000 + 50
  });
  it('rounds the percentage up to the next cent', () => {
    // 333 * 200 / 10000 = 6.66 -> ceil 7 ; +50 = 57
    expect(fee(333, { percentBps: 200, fixedCents: 50 })).toBe(57);
  });
  it('is never below the fixed component', () => {
    expect(fee(1, { percentBps: 0, fixedCents: 50 })).toBe(50);
  });
  it('throws on invalid base', () => {
    expect(() => fee(-1, schedule)).toThrow();
    expect(() => fee(1.5, schedule)).toThrow();
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/domain/fee/fee-engine.test.ts`
Expected: FAIL — imports não resolvem.

- [ ] **Step 3: Implementar `fee-config.ts`**

`src/domain/fee/fee-config.ts`:
```ts
/** Tabela de taxa para UMA direção (cash-in OU cash-out). */
export interface FeeSchedule {
  /** parte percentual em basis points (1% = 100 bps). */
  percentBps: number;
  /** parte fixa em centavos. */
  fixedCents: number;
}

/** Config completa, lida do admin (ver spec §4.1). */
export interface FeeConfig {
  cashIn: FeeSchedule;
  cashOut: FeeSchedule;
}

/** Default operacional até o admin definir (calibrar com custo bspay real — spec §18.1). */
export const DEFAULT_FEE_CONFIG: FeeConfig = {
  cashIn: { percentBps: 200, fixedCents: 50 },
  cashOut: { percentBps: 200, fixedCents: 50 },
};
```

- [ ] **Step 4: Implementar `fee()` em `fee-engine.ts`**

`src/domain/fee/fee-engine.ts`:
```ts
import { assertCents } from '@/src/domain/money';
import type { FeeSchedule } from '@/src/domain/fee/fee-config';

/** fee(V) = ceil(V * bps / 10000) + fixed. Percentual arredonda PARA CIMA (favorece a casa). */
export function fee(baseCents: number, s: FeeSchedule): number {
  assertCents(baseCents);
  if (!Number.isInteger(s.percentBps) || s.percentBps < 0) throw new Error('invalid percentBps');
  assertCents(s.fixedCents);
  const pct = Math.ceil((baseCents * s.percentBps) / 10000);
  return pct + s.fixedCents;
}
```

- [ ] **Step 5: Rodar e verificar verde**

Run: `pnpm test src/domain/fee/fee-engine.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/domain/fee/
git commit -m "feat(fee): fee schedule config and ceil percent + fixed fee()"
```

---

## Task 4: Cash-in — modo valor de face

**Files:**
- Modify: `src/domain/fee/fee-engine.ts`, `src/domain/fee/fee-engine.test.ts`

- [ ] **Step 1: Adicionar testes que falham**

Append em `src/domain/fee/fee-engine.test.ts`:
```ts
import { cashInFace, MIN_CASH_IN_INVALID } from '@/src/domain/fee/fee-engine';

describe('cashInFace()', () => {
  it('payer pays V, user is credited V - fee', () => {
    const r = cashInFace(100000, schedule);
    expect(r.payerPaysCents).toBe(100000);
    expect(r.feeCents).toBe(2050);
    expect(r.netCreditCents).toBe(97950);
  });
  it('rejects when fee >= value (net would be <= 0)', () => {
    expect(() => cashInFace(50, schedule)).toThrow(MIN_CASH_IN_INVALID);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/domain/fee/fee-engine.test.ts`
Expected: FAIL — `cashInFace` não exportado.

- [ ] **Step 3: Implementar `cashInFace`**

Append em `src/domain/fee/fee-engine.ts`:
```ts
export const MIN_CASH_IN_INVALID = 'cash-in value too low: net credit would be <= 0';

export interface CashInResult {
  payerPaysCents: number;
  feeCents: number;
  netCreditCents: number;
}

/** Modo "valor de face": usuário digita V que o pagador paga; recebe V - fee. */
export function cashInFace(valueCents: number, s: FeeSchedule): CashInResult {
  assertCents(valueCents);
  const feeCents = fee(valueCents, s);
  const netCreditCents = valueCents - feeCents;
  if (netCreditCents <= 0) throw new Error(MIN_CASH_IN_INVALID);
  return { payerPaysCents: valueCents, feeCents, netCreditCents };
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/domain/fee/fee-engine.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/fee/
git commit -m "feat(fee): cash-in face-value computation with min-value guard"
```

---

## Task 5: Cash-in — modo líquido desejado (gross-up)

**Files:**
- Modify: `src/domain/fee/fee-engine.ts`, `src/domain/fee/fee-engine.test.ts`

- [ ] **Step 1: Adicionar testes que falham**

Append:
```ts
import { cashInNet } from '@/src/domain/fee/fee-engine';

describe('cashInNet() gross-up', () => {
  it('grosses up so user nets exactly N', () => {
    const r = cashInNet(100000, schedule); // 2% + R$0,50
    // espera face ~102092, fee 2092, net 100000
    expect(r.netCreditCents).toBe(100000);
    expect(r.payerPaysCents - r.feeCents).toBe(100000);
    expect(r.payerPaysCents).toBe(102092);
    expect(r.feeCents).toBe(2092);
  });
  it('exact invariant: face - fee(face) === desired net', () => {
    for (const net of [1, 99, 12345, 500000]) {
      const r = cashInNet(net, schedule);
      expect(r.payerPaysCents - r.feeCents).toBe(net);
    }
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/domain/fee/fee-engine.test.ts`
Expected: FAIL — `cashInNet` não exportado.

- [ ] **Step 3: Implementar `cashInNet`**

Append em `fee-engine.ts`:
```ts
/** Modo "líquido desejado": usuário quer receber N; calcula face G tal que G - fee(G) = N.
 *  Estimativa fechada + correção do arredondamento (ceil) por incremento. */
export function cashInNet(desiredNetCents: number, s: FeeSchedule): CashInResult {
  assertCents(desiredNetCents);
  if (desiredNetCents <= 0) throw new Error('desired net must be > 0');
  const denom = 1 - s.percentBps / 10000;
  if (denom <= 0) throw new Error('percentBps >= 100% is not invertible');
  let face = Math.ceil((desiredNetCents + s.fixedCents) / denom);
  // corrige para garantir net >= desejado (ajuste de no máx alguns centavos)
  while (face - fee(face, s) < desiredNetCents) face += 1;
  // garante que não pagamos a mais do que o necessário (mínimo face)
  while (face - 1 - fee(face - 1, s) >= desiredNetCents) face -= 1;
  const feeCents = fee(face, s);
  return { payerPaysCents: face, feeCents, netCreditCents: face - feeCents };
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/domain/fee/fee-engine.test.ts`
Expected: PASS (incluindo o invariante no laço).

- [ ] **Step 5: Commit**

```bash
git add src/domain/fee/
git commit -m "feat(fee): cash-in net gross-up with exact rounding correction"
```

---

## Task 6: Cash-out + "sacar máximo" (`aMax`)

**Files:**
- Modify: `src/domain/fee/fee-engine.ts`, `src/domain/fee/fee-engine.test.ts`

- [ ] **Step 1: Adicionar testes que falham**

Append:
```ts
import { cashOut, aMax } from '@/src/domain/fee/fee-engine';

describe('cashOut()', () => {
  it('debits amount + fee from balance', () => {
    const r = cashOut(50000, schedule); // R$500 + (2% + 0,50)
    expect(r.amountCents).toBe(50000);
    expect(r.feeCents).toBe(1050);
    expect(r.totalDebitCents).toBe(51050);
  });
});

describe('aMax()', () => {
  it('returns the largest A such that A + fee(A) <= balance', () => {
    const balance = 51050;
    const a = aMax(balance, schedule);
    expect(a).toBe(50000);
    expect(a + fee(a, schedule)).toBeLessThanOrEqual(balance);
    expect((a + 1) + fee(a + 1, schedule)).toBeGreaterThan(balance);
  });
  it('returns 0 when balance cannot cover even the fixed fee', () => {
    expect(aMax(40, schedule)).toBe(0); // fixed 50 > 40
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/domain/fee/fee-engine.test.ts`
Expected: FAIL — `cashOut`/`aMax` não exportados.

- [ ] **Step 3: Implementar `cashOut` e `aMax`**

Append em `fee-engine.ts`:
```ts
export interface CashOutResult {
  amountCents: number;
  feeCents: number;
  totalDebitCents: number;
}

/** Usuário informa A (o recebedor recebe A). Debita A + fee(A). */
export function cashOut(amountCents: number, s: FeeSchedule): CashOutResult {
  assertCents(amountCents);
  if (amountCents <= 0) throw new Error('amount must be > 0');
  const feeCents = fee(amountCents, s);
  return { amountCents, feeCents, totalDebitCents: amountCents + feeCents };
}

/** Maior A tal que A + fee(A) <= balance. Fórmula fechada + ajuste fino do ceil. */
export function aMax(balanceCents: number, s: FeeSchedule): number {
  assertCents(balanceCents);
  const raw = Math.floor(((balanceCents - s.fixedCents) * 10000) / (10000 + s.percentBps));
  let a = Math.max(0, raw);
  while (a > 0 && a + fee(a, s) > balanceCents) a -= 1;
  while (a + 1 + fee(a + 1, s) <= balanceCents) a += 1;
  return a;
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/domain/fee/fee-engine.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/fee/
git commit -m "feat(fee): cash-out total debit and aMax (max withdrawable)"
```

---

## Task 7: Validação de CPF

**Files:**
- Create: `src/domain/cpf.ts`, `src/domain/cpf.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

`src/domain/cpf.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { isValidCPF, normalizeCPF } from '@/src/domain/cpf';

describe('isValidCPF', () => {
  it('accepts valid CPFs (with and without mask)', () => {
    expect(isValidCPF('529.982.247-25')).toBe(true);
    expect(isValidCPF('52998224725')).toBe(true);
  });
  it('rejects invalid check digits', () => {
    expect(isValidCPF('529.982.247-24')).toBe(false);
  });
  it('rejects all-equal and wrong length', () => {
    expect(isValidCPF('111.111.111-11')).toBe(false);
    expect(isValidCPF('123')).toBe(false);
  });
});

describe('normalizeCPF', () => {
  it('strips non-digits', () => {
    expect(normalizeCPF('529.982.247-25')).toBe('52998224725');
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/domain/cpf.test.ts`
Expected: FAIL — import não resolve.

- [ ] **Step 3: Implementar `cpf.ts`**

`src/domain/cpf.ts`:
```ts
export function normalizeCPF(cpf: string): string {
  return (cpf || '').replace(/\D/g, '');
}

export function isValidCPF(input: string): boolean {
  const cpf = normalizeCPF(input);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false; // todos iguais
  const calcDigit = (len: number): number => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return calcDigit(9) === Number(cpf[9]) && calcDigit(10) === Number(cpf[10]);
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/domain/cpf.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/cpf.ts src/domain/cpf.test.ts
git commit -m "feat(domain): CPF validation with check digits"
```

---

## Task 8: Erros de domínio tipados

**Files:**
- Create: `src/lib/errors.ts`

- [ ] **Step 1: Implementar erros (sem teste dedicado — usados nas próximas tasks)**

`src/lib/errors.ts`:
```ts
export class DomainError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = 'DomainError';
  }
}
export class InsufficientFundsError extends DomainError {
  constructor() { super('saldo insuficiente', 'INSUFFICIENT_FUNDS'); }
}
export class DailyLimitExceededError extends DomainError {
  constructor() { super('limite diário excedido', 'DAILY_LIMIT_EXCEEDED'); }
}
export class NotVerifiedError extends DomainError {
  constructor() { super('conta não verificada', 'NOT_VERIFIED'); }
}
export class SecurityKeyError extends DomainError {
  constructor(message = 'chave de segurança inválida') { super(message, 'SECURITY_KEY_INVALID'); }
}
export class SecurityKeyLockedError extends DomainError {
  constructor() { super('chave de segurança bloqueada temporariamente', 'SECURITY_KEY_LOCKED'); }
}
export class ForbiddenError extends DomainError {
  constructor() { super('acesso negado', 'FORBIDDEN'); }
}
export class ConflictError extends DomainError {
  constructor(message: string) { super(message, 'CONFLICT'); }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/errors.ts
git commit -m "feat(lib): typed domain errors"
```

---

## Task 9: Drizzle + conexão + config

**Files:**
- Create: `drizzle.config.ts`, `src/db/client.ts`, `.env.local` (manual, gitignored), `.env.test` (manual, gitignored)
- Modify: `package.json`

- [ ] **Step 1: Instalar Drizzle e driver**

Run:
```bash
pnpm add drizzle-orm postgres
pnpm add -D drizzle-kit tsx
```

- [ ] **Step 2: Criar `.env.local` e `.env.test`** (manual — NÃO commitar)

`.env.local`:
```
DATABASE_URL=postgresql://USER:PASS@HOST/db?sslmode=require
```
`.env.test` (Postgres de teste; ex.: container local):
```
DATABASE_URL_TEST=postgresql://postgres:postgres@localhost:5432/ultrapay_test
```
Para Postgres de teste local via Docker:
```bash
docker run --name ultrapay-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=ultrapay_test -p 5432:5432 -d postgres:16
```

- [ ] **Step 3: Criar `drizzle.config.ts`**

```ts
import { defineConfig } from 'drizzle-kit';
import 'dotenv/config';

export default defineConfig({
  schema: './src/db/schema/index.ts',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL! },
});
```

- [ ] **Step 4: Criar conexão `src/db/client.ts`**

```ts
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/src/db/schema';

const url = process.env.DATABASE_URL ?? process.env.DATABASE_URL_TEST;
if (!url) throw new Error('DATABASE_URL not set');

// max:1 em teste evita corridas entre pools; em produção, ajustar.
export const queryClient = postgres(url, { max: process.env.NODE_ENV === 'test' ? 1 : 10 });
export const db = drizzle(queryClient, { schema });
export type DB = typeof db;
```

- [ ] **Step 5: Commit**

```bash
git add drizzle.config.ts src/db/client.ts package.json pnpm-lock.yaml
git commit -m "chore(db): add drizzle orm, postgres driver and connection client"
```

---

## Task 10: Schema — `users`

**Files:**
- Create: `src/db/schema/users.ts`, `src/db/schema/index.ts`

- [ ] **Step 1: Implementar schema `users`**

`src/db/schema/users.ts`:
```ts
import { pgTable, uuid, text, timestamp, pgEnum } from 'drizzle-orm/pg-core';

export const kycStatus = pgEnum('kyc_status', ['pending', 'in_review', 'approved', 'rejected']);
export const userStatus = pgEnum('user_status', ['active', 'suspended']);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  cpf: text('cpf').notNull().unique(),          // normalizado (11 dígitos)
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name'),
  kycStatus: kycStatus('kyc_status').notNull().default('pending'),
  status: userStatus('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
```

- [ ] **Step 2: Criar `index.ts` re-export**

`src/db/schema/index.ts`:
```ts
export * from './users';
```

- [ ] **Step 3: Commit**

```bash
git add src/db/schema/
git commit -m "feat(db): users schema with kyc and account status enums"
```

---

## Task 11: Schema — `contas` (saldo) com `CHECK (saldo >= 0)`

**Files:**
- Create: `src/db/schema/contas.ts`
- Modify: `src/db/schema/index.ts`

- [ ] **Step 1: Implementar schema `contas`**

`src/db/schema/contas.ts`:
```ts
import { pgTable, uuid, bigint, timestamp, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const contas = pgTable('contas', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id).unique(),
  // saldo em centavos. bigint em modo number (valores cabem em MAX_SAFE_INTEGER).
  saldoDisponivelCents: bigint('saldo_disponivel_cents', { mode: 'number' }).notNull().default(0),
  saldoALiberarCents: bigint('saldo_a_liberar_cents', { mode: 'number' }).notNull().default(0),
  dailyLimitCents: bigint('daily_limit_cents', { mode: 'number' }).notNull().default(500000), // R$5000 default
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  saldoNonNegative: check('saldo_disponivel_non_negative', sql`${t.saldoDisponivelCents} >= 0`),
  aLiberarNonNegative: check('saldo_a_liberar_non_negative', sql`${t.saldoALiberarCents} >= 0`),
}));

export type Conta = typeof contas.$inferSelect;
```

- [ ] **Step 2: Adicionar ao `index.ts`**

`src/db/schema/index.ts`:
```ts
export * from './users';
export * from './contas';
```

- [ ] **Step 3: Commit**

```bash
git add src/db/schema/
git commit -m "feat(db): contas schema with non-negative balance CHECK constraints"
```

---

## Task 12: Schema — transações, ledger, dedupe de webhook

**Files:**
- Create: `src/db/schema/transacoes.ts`
- Modify: `src/db/schema/index.ts`

- [ ] **Step 1: Implementar schema**

`src/db/schema/transacoes.ts`:
```ts
import { pgTable, uuid, bigint, text, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { contas } from './contas';

export const direcao = pgEnum('direcao', ['cash_in', 'cash_out']);
export const txEstado = pgEnum('tx_estado', [
  'pending_payment', 'processing', 'confirmed', 'completed', 'failed', 'rejected', 'expired',
]);
export const ledgerCategoria = pgEnum('ledger_categoria', ['bruto', 'taxa', 'estorno']);

export const transacoes = pgTable('transacoes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  direcao: direcao('direcao').notNull(),
  estado: txEstado('estado').notNull(),
  valorBaseCents: bigint('valor_base_cents', { mode: 'number' }).notNull(),
  taxaCents: bigint('taxa_cents', { mode: 'number' }).notNull(),
  custoBspayCents: bigint('custo_bspay_cents', { mode: 'number' }).notNull().default(0),
  liquidoCents: bigint('liquido_cents', { mode: 'number' }).notNull(),
  contraparte: text('contraparte'),
  bspayRef: text('bspay_ref'),
  // idempotency key determinística por intenção do cliente (cash-out) ou cobrança (cash-in)
  idempotencyKey: text('idempotency_key').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('tx_user_idx').on(t.userId, t.createdAt),
}));

export const ledgerEntries = pgTable('ledger_entries', {
  id: uuid('id').defaultRandom().primaryKey(),
  contaId: uuid('conta_id').notNull().references(() => contas.id),
  transacaoId: uuid('transacao_id').notNull().references(() => transacoes.id),
  categoria: ledgerCategoria('categoria').notNull(),
  // valor assinado em centavos: positivo credita, negativo debita.
  valorCents: bigint('valor_cents', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byConta: index('ledger_conta_idx').on(t.contaId),
  byTx: index('ledger_tx_idx').on(t.transacaoId),
}));

// dedupe de eventos de webhook do PSP (idempotência — spec §10.1)
export const webhookEventos = pgTable('webhook_eventos', {
  providerEventId: text('provider_event_id').primaryKey(),
  transacaoId: uuid('transacao_id').references(() => transacoes.id),
  processedAt: timestamp('processed_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Transacao = typeof transacoes.$inferSelect;
export type LedgerEntry = typeof ledgerEntries.$inferSelect;
```

- [ ] **Step 2: Adicionar ao `index.ts`**

`src/db/schema/index.ts`:
```ts
export * from './users';
export * from './contas';
export * from './transacoes';
```

- [ ] **Step 3: Commit**

```bash
git add src/db/schema/
git commit -m "feat(db): transacoes, ledger_entries (append-only), webhook dedupe schemas"
```

---

## Task 13: Schema — chave de segurança e audit log

**Files:**
- Create: `src/db/schema/security.ts`
- Modify: `src/db/schema/index.ts`

- [ ] **Step 1: Implementar schema**

`src/db/schema/security.ts`:
```ts
import { pgTable, uuid, text, integer, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

export const securityKeys = pgTable('security_keys', {
  userId: uuid('user_id').notNull().references(() => users.id).primaryKey(),
  keyHash: text('key_hash').notNull(),              // Argon2id hash do PIN de 6 dígitos
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLog = pgTable('audit_log', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorUserId: uuid('actor_user_id'),
  action: text('action').notNull(),
  resource: text('resource'),
  ip: text('ip'),
  userAgent: text('user_agent'),
  result: text('result').notNull(),                 // 'success' | 'failure'
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
```

- [ ] **Step 2: Adicionar ao `index.ts`**

```ts
export * from './users';
export * from './contas';
export * from './transacoes';
export * from './security';
```

- [ ] **Step 3: Gerar a migration inicial**

Run: `pnpm db:generate`
Expected: arquivo SQL criado em `migrations/0000_*.sql` contendo enums, tabelas, constraints CHECK, índices e uniques.

- [ ] **Step 4: Commit**

```bash
git add src/db/schema/ migrations/
git commit -m "feat(db): security_keys, audit_log schemas and initial migration"
```

---

## Task 14: Migration runner + harness de teste de DB

**Files:**
- Create: `src/db/migrate.ts`, `src/test/db.ts`, `src/test/factories.ts`

- [ ] **Step 1: Migration runner programático**

`src/db/migrate.ts`:
```ts
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

export async function runMigrations(url: string) {
  const sql = postgres(url, { max: 1 });
  const db = drizzle(sql);
  await migrate(db, { migrationsFolder: './migrations' });
  await sql.end();
}

if (require.main === module) {
  const url = process.env.DATABASE_URL!;
  runMigrations(url).then(() => { console.log('migrated'); process.exit(0); });
}
```

- [ ] **Step 2: Harness de teste**

`src/test/db.ts`:
```ts
import 'dotenv/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { sql } from 'drizzle-orm';
import * as schema from '@/src/db/schema';

const url = process.env.DATABASE_URL_TEST;
if (!url) throw new Error('DATABASE_URL_TEST not set');

export const testSql = postgres(url, { max: 1 });
export const testDb = drizzle(testSql, { schema });

let migrated = false;
export async function ensureMigrated() {
  if (migrated) return;
  await migrate(testDb, { migrationsFolder: './migrations' });
  migrated = true;
}

/** Limpa todas as tabelas entre testes (ordem segura com CASCADE). */
export async function truncateAll() {
  await testDb.execute(sql`
    TRUNCATE TABLE
      audit_log, webhook_eventos, ledger_entries, transacoes,
      security_keys, contas, users
    RESTART IDENTITY CASCADE;
  `);
}
```

- [ ] **Step 3: Factories de teste**

`src/test/factories.ts`:
```ts
import { testDb } from './db';
import { users, contas } from '@/src/db/schema';

let n = 0;
export async function createUser(overrides: Partial<{ kycStatus: 'pending' | 'approved'; status: 'active' | 'suspended'; saldo: number; dailyLimit: number }> = {}) {
  n += 1;
  const [u] = await testDb.insert(users).values({
    email: `user${n}@test.com`,
    cpf: String(10000000000 + n),
    passwordHash: 'x',
    kycStatus: overrides.kycStatus ?? 'approved',
    status: overrides.status ?? 'active',
  }).returning();
  const [c] = await testDb.insert(contas).values({
    userId: u.id,
    saldoDisponivelCents: overrides.saldo ?? 0,
    dailyLimitCents: overrides.dailyLimit ?? 500000,
  }).returning();
  return { user: u, conta: c };
}
```

- [ ] **Step 4: Verificar harness com teste de fumaça de DB**

Criar `src/test/db.smoke.test.ts`:
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll } from './db';
import { createUser } from './factories';

describe('db harness', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });
  it('creates a user and conta', async () => {
    const { user, conta } = await createUser({ saldo: 1000 });
    expect(user.id).toBeTruthy();
    expect(conta.saldoDisponivelCents).toBe(1000);
  });
});
```

Run: `pnpm test src/test/db.smoke.test.ts`
Expected: PASS (requer Postgres de teste no ar e `migrations/` gerado).

- [ ] **Step 5: Commit**

```bash
git add src/db/migrate.ts src/test/
git commit -m "test(db): migration runner and test harness (migrate + truncate + factories)"
```

---

## Task 15: Ledger — crédito confirmado de cash-in (idempotente)

**Files:**
- Create: `src/services/ledger.ts`, `src/services/ledger.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

`src/services/ledger.test.ts`:
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { creditCashIn, getSaldo } from '@/src/services/ledger';
import { transacoes, ledgerEntries } from '@/src/db/schema';
import { eq } from 'drizzle-orm';

describe('creditCashIn', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credits net amount to available balance and writes ledger rows', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditCashIn(testDb, {
      userId: user.id, idempotencyKey: 'qr-1',
      valorBaseCents: 100000, taxaCents: 2050, custoBspayCents: 1000,
      contraparte: 'João',
    });
    expect(await getSaldo(testDb, user.id)).toBe(97950);
    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(1);
    expect(txs[0].estado).toBe('completed');
    const entries = await testDb.select().from(ledgerEntries).where(eq(ledgerEntries.transacaoId, txs[0].id));
    // bruto +100000, taxa -2050  => net 97950
    expect(entries.reduce((s, e) => s + e.valorCents, 0)).toBe(97950);
  });

  it('is idempotent on repeated idempotencyKey (no double credit)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const args = { userId: user.id, idempotencyKey: 'qr-dup', valorBaseCents: 100000, taxaCents: 2050, custoBspayCents: 1000, contraparte: 'João' };
    await creditCashIn(testDb, args);
    await creditCashIn(testDb, args); // segunda vez: no-op
    expect(await getSaldo(testDb, user.id)).toBe(97950);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/ledger.test.ts`
Expected: FAIL — `creditCashIn`/`getSaldo` não existem.

- [ ] **Step 3: Implementar `creditCashIn` e `getSaldo`**

`src/services/ledger.ts`:
```ts
import { sql, eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { contas, transacoes, ledgerEntries } from '@/src/db/schema';

type AnyDb = DB | Parameters<Parameters<DB['transaction']>[0]>[0];

export async function getSaldo(db: AnyDb, userId: string): Promise<number> {
  const [c] = await db.select({ s: contas.saldoDisponivelCents })
    .from(contas).where(eq(contas.userId, userId));
  return c?.s ?? 0;
}

export interface CreditCashInArgs {
  userId: string;
  idempotencyKey: string;
  valorBaseCents: number;
  taxaCents: number;
  custoBspayCents: number;
  contraparte?: string;
  bspayRef?: string;
}

/** Credita líquido (bruto - taxa) no saldo disponível. Idempotente via unique(idempotencyKey). */
export async function creditCashIn(db: DB, args: CreditCashInArgs): Promise<{ created: boolean }> {
  const liquido = args.valorBaseCents - args.taxaCents;
  return db.transaction(async (tx) => {
    // tenta inserir a transação; se a idempotencyKey já existe, é no-op
    const inserted = await tx.insert(transacoes).values({
      userId: args.userId, direcao: 'cash_in', estado: 'completed',
      valorBaseCents: args.valorBaseCents, taxaCents: args.taxaCents,
      custoBspayCents: args.custoBspayCents, liquidoCents: liquido,
      contraparte: args.contraparte, bspayRef: args.bspayRef,
      idempotencyKey: args.idempotencyKey,
    }).onConflictDoNothing({ target: transacoes.idempotencyKey }).returning();

    if (inserted.length === 0) return { created: false }; // já processado

    const txRow = inserted[0];
    const [conta] = await tx.select().from(contas).where(eq(contas.userId, args.userId));

    await tx.insert(ledgerEntries).values([
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'bruto', valorCents: args.valorBaseCents },
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'taxa', valorCents: -args.taxaCents },
    ]);

    await tx.update(contas)
      .set({ saldoDisponivelCents: sql`${contas.saldoDisponivelCents} + ${liquido}`, updatedAt: new Date() })
      .where(eq(contas.userId, args.userId));

    return { created: true };
  });
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/ledger.test.ts`
Expected: PASS (ambos os testes).

- [ ] **Step 5: Commit**

```bash
git add src/services/ledger.ts src/services/ledger.test.ts
git commit -m "feat(ledger): idempotent cash-in credit with double-entry ledger rows"
```

---

## Task 16: Ledger — débito atômico de cash-out (sem overdraft, com limite diário)

**Files:**
- Modify: `src/services/ledger.ts`, `src/services/ledger.test.ts`

- [ ] **Step 1: Adicionar testes que falham**

Append em `src/services/ledger.test.ts`:
```ts
import { debitCashOut } from '@/src/services/ledger';
import { InsufficientFundsError, DailyLimitExceededError } from '@/src/lib/errors';

describe('debitCashOut', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('debits amount + fee atomically', async () => {
    const { user } = await createUser({ saldo: 100000 });
    await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'send-1', amountCents: 50000, taxaCents: 1050, custoBspayCents: 500, contraparte: 'Maria' });
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('rejects overdraft (total > balance) and does not change balance', async () => {
    const { user } = await createUser({ saldo: 10000 });
    await expect(debitCashOut(testDb, { userId: user.id, idempotencyKey: 'send-2', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 }))
      .rejects.toBeInstanceOf(InsufficientFundsError);
    expect(await getSaldo(testDb, user.id)).toBe(10000);
  });

  it('prevents two concurrent debits from both succeeding on tight balance', async () => {
    const { user } = await createUser({ saldo: 51050 }); // cabe só UM débito de 51050
    const op = () => debitCashOut(testDb, { userId: user.id, idempotencyKey: `c-${Math.random()}`, amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    const results = await Promise.allSettled([op(), op()]);
    const ok = results.filter(r => r.status === 'fulfilled').length;
    expect(ok).toBe(1); // exatamente um passou
    expect(await getSaldo(testDb, user.id)).toBe(0);
  });

  it('enforces daily limit', async () => {
    const { user } = await createUser({ saldo: 1000000, dailyLimit: 60000 });
    await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'd-1', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    await expect(debitCashOut(testDb, { userId: user.id, idempotencyKey: 'd-2', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 }))
      .rejects.toBeInstanceOf(DailyLimitExceededError);
  });

  it('is idempotent on repeated idempotencyKey: no double debit, returns same tx, duplicate flag', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const args = { userId: user.id, idempotencyKey: 'send-dup', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 };
    const first = await debitCashOut(testDb, args);
    const second = await debitCashOut(testDb, args); // retry/duplo-submit: no-op gracioso
    expect(second.transacaoId).toBe(first.transacaoId);
    expect(second.duplicate).toBe(true);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050); // debitou UMA vez só
  });

  it('does not leave an orphan debit when daily limit fails (full rollback)', async () => {
    const { user } = await createUser({ saldo: 1000000, dailyLimit: 40000 });
    await expect(debitCashOut(testDb, { userId: user.id, idempotencyKey: 'orphan-1', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 }))
      .rejects.toBeInstanceOf(DailyLimitExceededError);
    // saldo intacto E nenhuma transação criada (rollback removeu a inserção)
    expect(await getSaldo(testDb, user.id)).toBe(1000000);
    const txs = await testDb.select().from(transacoes).where(eq(transacoes.userId, user.id));
    expect(txs).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/ledger.test.ts`
Expected: FAIL — `debitCashOut` não existe.

- [ ] **Step 3: Implementar `debitCashOut`**

Append em `src/services/ledger.ts`:
```ts
import { and, gte, sql as dsql } from 'drizzle-orm';
import { InsufficientFundsError, DailyLimitExceededError } from '@/src/lib/errors';

export interface DebitCashOutArgs {
  userId: string;
  idempotencyKey: string;
  amountCents: number;
  taxaCents: number;
  custoBspayCents: number;
  contraparte?: string;
}

/** Débito atômico de cash-out. ORDEM CRÍTICA (idempotência explícita antes de mutar saldo):
 *  1. INSERT da transação com onConflictDoNothing(idempotencyKey) — se já existe, retorna a
 *     transação existente SEM debitar (no-op gracioso para retry/duplo-submit).
 *  2. Checa limite diário (excluindo a própria linha recém-inserida).
 *  3. UPDATE condicional `saldo >= total` (atômico: sem overdraft, serializa concorrentes).
 *  4. Insere as linhas de ledger.
 *  Qualquer throw (limite/saldo) faz ROLLBACK de TODA a transação — incluindo a linha
 *  inserida no passo 1 — então nunca há débito órfão nem transação órfã.
 *
 *  Por que inserir primeiro: torna a idempotência uma garantia explícita (não um efeito
 *  colateral do rollback-on-throw) e detecta duplicata ANTES de qualquer mutação de saldo. */
export async function debitCashOut(
  db: DB, args: DebitCashOutArgs,
): Promise<{ transacaoId: string; duplicate: boolean }> {
  const total = args.amountCents + args.taxaCents;
  return db.transaction(async (tx) => {
    // 1) idempotência primeiro: insere a transação; se a chave já existe, no-op gracioso
    const inserted = await tx.insert(transacoes).values({
      userId: args.userId, direcao: 'cash_out', estado: 'processing',
      valorBaseCents: args.amountCents, taxaCents: args.taxaCents,
      custoBspayCents: args.custoBspayCents, liquidoCents: -total,
      contraparte: args.contraparte, idempotencyKey: args.idempotencyKey,
    }).onConflictDoNothing({ target: transacoes.idempotencyKey }).returning();

    if (inserted.length === 0) {
      // duplicata: retorna a transação existente, sem tocar no saldo
      const [existing] = await tx.select({ id: transacoes.id })
        .from(transacoes).where(eq(transacoes.idempotencyKey, args.idempotencyKey));
      return { transacaoId: existing.id, duplicate: true };
    }
    const txRow = inserted[0];

    const [conta] = await tx.select().from(contas).where(eq(contas.userId, args.userId));

    // 2) limite diário: soma dos cash_out de hoje (America/Sao_Paulo), EXCLUINDO esta linha
    const sumRows = await tx.execute<{ sum: number }>(dsql`
      SELECT COALESCE(SUM(valor_base_cents + taxa_cents), 0)::bigint AS sum
      FROM transacoes
      WHERE user_id = ${args.userId} AND direcao = 'cash_out'
        AND estado IN ('processing','completed')
        AND id <> ${txRow.id}
        AND (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date
    `) as unknown as Array<{ sum: number }>;
    const dayTotal = Number(sumRows[0]?.sum ?? 0);
    if (dayTotal + total > conta.dailyLimitCents) throw new DailyLimitExceededError(); // -> ROLLBACK remove txRow

    // 3) débito condicional: só atualiza se o saldo cobre o total (sem overdraft, atômico)
    const updated = await tx.update(contas)
      .set({ saldoDisponivelCents: dsql`${contas.saldoDisponivelCents} - ${total}`, updatedAt: new Date() })
      .where(and(eq(contas.userId, args.userId), gte(contas.saldoDisponivelCents, total)))
      .returning({ id: contas.id });
    if (updated.length === 0) throw new InsufficientFundsError(); // -> ROLLBACK remove txRow

    // 4) ledger (dupla entrada)
    await tx.insert(ledgerEntries).values([
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'bruto', valorCents: -args.amountCents },
      { contaId: conta.id, transacaoId: txRow.id, categoria: 'taxa', valorCents: -args.taxaCents },
    ]);

    return { transacaoId: txRow.id, duplicate: false };
  });
}
```

> Nota de robustez: o débito fica em `processing` (reserva) antes da chamada externa à bspay (Plano 4). Se a bspay falhar, usar `reverseCashOut` (Task 17) para estornar.
>
> **Garantia de não-órfão (revisão de design):** débito e inserção da transação vivem na MESMA transação de banco; qualquer exceção (limite, saldo, falha de insert) dispara ROLLBACK total. A inserção idempotente em primeiro lugar elimina o caminho em que um retry com a mesma `idempotencyKey` debitaria de novo ou lançaria unique-violation — agora é um no-op explícito que devolve a transação existente.

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/ledger.test.ts`
Expected: PASS — incluindo o teste de concorrência (exatamente 1 sucesso).

- [ ] **Step 5: Commit**

```bash
git add src/services/ledger.ts src/services/ledger.test.ts
git commit -m "feat(ledger): atomic cash-out debit (no overdraft, concurrency-safe, daily limit)"
```

---

## Task 17: Ledger — estorno (reversal) e transições de estado

**Files:**
- Modify: `src/services/ledger.ts`, `src/services/ledger.test.ts`

- [ ] **Step 1: Adicionar testes que falham**

Append:
```ts
import { reverseCashOut, completeCashOut } from '@/src/services/ledger';
import { transacoes as txTable } from '@/src/db/schema';
import { eq as eqx } from 'drizzle-orm';

describe('reverseCashOut / completeCashOut', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('reversal restores balance and marks tx failed', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'rev-1', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    await reverseCashOut(testDb, transacaoId);
    expect(await getSaldo(testDb, user.id)).toBe(100000);
    const [t] = await testDb.select().from(txTable).where(eqx(txTable.id, transacaoId));
    expect(t.estado).toBe('failed');
  });

  it('complete marks tx completed without changing balance again', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'cmp-1', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    await completeCashOut(testDb, transacaoId, 'bspay-xyz');
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
    const [t] = await testDb.select().from(txTable).where(eqx(txTable.id, transacaoId));
    expect(t.estado).toBe('completed');
    expect(t.bspayRef).toBe('bspay-xyz');
  });

  it('reversal is idempotent (does not double-credit on second call)', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'rev-2', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    await reverseCashOut(testDb, transacaoId);
    await reverseCashOut(testDb, transacaoId); // segunda vez: no-op
    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/ledger.test.ts`
Expected: FAIL — funções não existem.

- [ ] **Step 3: Implementar `reverseCashOut` e `completeCashOut`**

Append em `src/services/ledger.ts`:
```ts
/** Estorna um cash-out em 'processing': devolve valor+taxa ao saldo e marca 'failed'.
 *  Idempotente: só age se a transação ainda estiver 'processing'. */
export async function reverseCashOut(db: DB, transacaoId: string): Promise<{ reversed: boolean }> {
  return db.transaction(async (tx) => {
    const moved = await tx.update(transacoes)
      .set({ estado: 'failed' })
      .where(and(eq(transacoes.id, transacaoId), eq(transacoes.estado, 'processing')))
      .returning();
    if (moved.length === 0) return { reversed: false }; // já tratado

    const t = moved[0];
    const total = t.valorBaseCents + t.taxaCents;
    const [conta] = await tx.select().from(contas).where(eq(contas.userId, t.userId));

    await tx.insert(ledgerEntries).values({
      contaId: conta.id, transacaoId: t.id, categoria: 'estorno', valorCents: total,
    });
    await tx.update(contas)
      .set({ saldoDisponivelCents: dsql`${contas.saldoDisponivelCents} + ${total}`, updatedAt: new Date() })
      .where(eq(contas.userId, t.userId));

    return { reversed: true };
  });
}

/** Confirma um cash-out: 'processing' -> 'completed'. Não altera saldo (já foi debitado). */
export async function completeCashOut(db: DB, transacaoId: string, bspayRef: string): Promise<{ completed: boolean }> {
  const moved = await db.update(transacoes)
    .set({ estado: 'completed', bspayRef })
    .where(and(eq(transacoes.id, transacaoId), eq(transacoes.estado, 'processing')))
    .returning();
  return { completed: moved.length > 0 };
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/ledger.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/ledger.ts src/services/ledger.test.ts
git commit -m "feat(ledger): idempotent cash-out reversal and completion state transitions"
```

---

## Task 18: Contrato bspay (interface) + mock

**Files:**
- Create: `src/lib/bspay/types.ts`, `src/lib/bspay/mock.ts`

- [ ] **Step 1: Definir interface do PSP**

`src/lib/bspay/types.ts`:
```ts
export interface CreateQrCodeInput { amountCents: number; externalId: string; description?: string; }
export interface CreateQrCodeResult { bspayRef: string; qrCode: string; copyPaste: string; }

export interface MakePaymentInput {
  amountCents: number; externalId: string;
  creditParty: { pixKey: string; pixKeyType: string; name: string };
}
export interface MakePaymentResult { bspayRef: string; status: 'accepted' | 'rejected'; }

/** Contrato que o adapter real (Plano 3/4) implementa contra https://bspay.readme.io/. */
export interface BspayClient {
  createQrCode(input: CreateQrCodeInput): Promise<CreateQrCodeResult>;
  makePayment(input: MakePaymentInput): Promise<MakePaymentResult>;
}
```

- [ ] **Step 2: Implementar mock determinístico**

`src/lib/bspay/mock.ts`:
```ts
import type { BspayClient } from './types';

export function createMockBspay(opts: { rejectPayment?: boolean } = {}): BspayClient {
  let seq = 0;
  return {
    async createQrCode(input) {
      seq += 1;
      return { bspayRef: `mock-qr-${seq}`, qrCode: `QR(${input.amountCents})`, copyPaste: `000201...${input.externalId}` };
    },
    async makePayment(input) {
      seq += 1;
      return { bspayRef: `mock-pay-${seq}`, status: opts.rejectPayment ? 'rejected' : 'accepted' };
    },
  };
}
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/bspay/
git commit -m "feat(bspay): PSP client interface and deterministic mock"
```

---

## Task 19: Processador idempotente de webhook

**Files:**
- Create: `src/services/webhook.ts`, `src/services/webhook.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

`src/services/webhook.test.ts`:
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { getSaldo, debitCashOut } from '@/src/services/ledger';
import { processPaymentEvent, processTransferEvent } from '@/src/services/webhook';

describe('processPaymentEvent (cash-in via webhook)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credits once and dedupes repeated events', async () => {
    const { user } = await createUser({ saldo: 0 });
    const ev = { providerEventId: 'evt-1', idempotencyKey: 'qr-7', userId: user.id, valorBaseCents: 100000, taxaCents: 2050, custoBspayCents: 1000, contraparte: 'João' };
    await processPaymentEvent(testDb, ev);
    await processPaymentEvent(testDb, ev); // duplicado: ignorado
    expect(await getSaldo(testDb, user.id)).toBe(97950);
  });
});

describe('processTransferEvent (cash-out confirmation)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('completes on success', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-1', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    await processTransferEvent(testDb, { providerEventId: 'evt-2', transacaoId, status: 'success', bspayRef: 'b-1' });
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('reverses on failure', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-2', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    await processTransferEvent(testDb, { providerEventId: 'evt-3', transacaoId, status: 'failed' });
    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/webhook.test.ts`
Expected: FAIL — funções não existem.

- [ ] **Step 3: Implementar `webhook.ts`**

`src/services/webhook.ts`:
```ts
import type { DB } from '@/src/db/client';
import { webhookEventos } from '@/src/db/schema';
import { creditCashIn, completeCashOut, reverseCashOut } from '@/src/services/ledger';

export interface PaymentEvent {
  providerEventId: string; idempotencyKey: string; userId: string;
  valorBaseCents: number; taxaCents: number; custoBspayCents: number; contraparte?: string; bspayRef?: string;
}

/** Cash-in confirmado pelo PSP. Idempotente em dois níveis: dedupe do evento + unique da transação. */
export async function processPaymentEvent(db: DB, ev: PaymentEvent): Promise<{ processed: boolean }> {
  const dedupe = await db.insert(webhookEventos)
    .values({ providerEventId: ev.providerEventId })
    .onConflictDoNothing({ target: webhookEventos.providerEventId })
    .returning();
  if (dedupe.length === 0) return { processed: false }; // evento já visto

  await creditCashIn(db, {
    userId: ev.userId, idempotencyKey: ev.idempotencyKey,
    valorBaseCents: ev.valorBaseCents, taxaCents: ev.taxaCents,
    custoBspayCents: ev.custoBspayCents, contraparte: ev.contraparte, bspayRef: ev.bspayRef,
  });
  return { processed: true };
}

export interface TransferEvent {
  providerEventId: string; transacaoId: string; status: 'success' | 'failed'; bspayRef?: string;
}

/** Confirmação de cash-out. Idempotente via dedupe do evento. */
export async function processTransferEvent(db: DB, ev: TransferEvent): Promise<{ processed: boolean }> {
  const dedupe = await db.insert(webhookEventos)
    .values({ providerEventId: ev.providerEventId, transacaoId: ev.transacaoId })
    .onConflictDoNothing({ target: webhookEventos.providerEventId })
    .returning();
  if (dedupe.length === 0) return { processed: false };

  if (ev.status === 'success') await completeCashOut(db, ev.transacaoId, ev.bspayRef ?? '');
  else await reverseCashOut(db, ev.transacaoId);
  return { processed: true };
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/webhook.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/webhook.ts src/services/webhook.test.ts
git commit -m "feat(webhook): idempotent payment and transfer event processing"
```

---

## Task 20: Auth — hash de senha (Argon2id)

**Files:**
- Create: `src/services/auth.ts`, `src/services/auth.test.ts`

- [ ] **Step 1: Instalar Argon2 e zod**

Run:
```bash
pnpm add @node-rs/argon2 zod
```

- [ ] **Step 2: Escrever os testes que falham**

`src/services/auth.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword } from '@/src/services/auth';

describe('password hashing', () => {
  it('hashes and verifies a correct password', async () => {
    const hash = await hashPassword('s3nh4-Forte!');
    expect(hash).not.toContain('s3nh4'); // não armazena texto puro
    expect(await verifyPassword(hash, 's3nh4-Forte!')).toBe(true);
  });
  it('rejects a wrong password', async () => {
    const hash = await hashPassword('s3nh4-Forte!');
    expect(await verifyPassword(hash, 'errada')).toBe(false);
  });
});
```

- [ ] **Step 3: Rodar para ver falhar**

Run: `pnpm test src/services/auth.test.ts`
Expected: FAIL — funções não existem.

- [ ] **Step 4: Implementar hashing**

`src/services/auth.ts`:
```ts
import { hash, verify } from '@node-rs/argon2';

// Parâmetros Argon2id recomendados (OWASP): memória 19MiB, 2 iterações, paralelismo 1.
const ARGON_OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export async function hashPassword(plain: string): Promise<string> {
  return hash(plain, ARGON_OPTS);
}
export async function verifyPassword(hashStr: string, plain: string): Promise<boolean> {
  try { return await verify(hashStr, plain); } catch { return false; }
}
```

- [ ] **Step 5: Rodar e verificar verde**

Run: `pnpm test src/services/auth.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/services/auth.ts src/services/auth.test.ts package.json pnpm-lock.yaml
git commit -m "feat(auth): Argon2id password hashing and verification"
```

---

## Task 21: Auth — signup (validação CPF/email, conta criada, unicidade)

**Files:**
- Modify: `src/services/auth.ts`, `src/services/auth.test.ts`

- [ ] **Step 1: Adicionar testes que falham**

Append em `src/services/auth.test.ts`:
```ts
import { describe as d2, it as i2, expect as e2, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { signup } from '@/src/services/auth';
import { ConflictError, DomainError } from '@/src/lib/errors';
import { contas } from '@/src/db/schema';
import { eq } from 'drizzle-orm';

d2('signup', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  i2('creates user (kyc=pending) and a zero-balance conta', async () => {
    const u = await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123' });
    e2(u.kycStatus).toBe('pending');
    const [c] = await testDb.select().from(contas).where(eq(contas.userId, u.id));
    e2(c.saldoDisponivelCents).toBe(0);
  });

  i2('rejects invalid CPF', async () => {
    await e2(signup(testDb, { email: 'x@y.com', cpf: '111.111.111-11', password: 'Forte!123' }))
      .rejects.toBeInstanceOf(DomainError);
  });

  i2('rejects duplicate email or cpf', async () => {
    await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123' });
    await e2(signup(testDb, { email: 'a@b.com', cpf: '390.533.447-05', password: 'Forte!123' }))
      .rejects.toBeInstanceOf(ConflictError);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/auth.test.ts`
Expected: FAIL — `signup` não existe.

- [ ] **Step 3: Implementar `signup`**

Append em `src/services/auth.ts`:
```ts
import { z } from 'zod';
import { eq, or } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { users, contas, type User } from '@/src/db/schema';
import { isValidCPF, normalizeCPF } from '@/src/domain/cpf';
import { ConflictError, DomainError } from '@/src/lib/errors';

const signupSchema = z.object({
  email: z.string().email(),
  cpf: z.string(),
  password: z.string().min(8),
});

export async function signup(db: DB, input: z.infer<typeof signupSchema>): Promise<User> {
  const parsed = signupSchema.parse(input);
  if (!isValidCPF(parsed.cpf)) throw new DomainError('CPF inválido', 'INVALID_CPF');
  const cpf = normalizeCPF(parsed.cpf);
  const email = parsed.email.toLowerCase();

  const existing = await db.select({ id: users.id }).from(users)
    .where(or(eq(users.email, email), eq(users.cpf, cpf)));
  if (existing.length > 0) throw new ConflictError('email ou CPF já cadastrado');

  const passwordHash = await hashPassword(parsed.password);
  return db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({ email, cpf, passwordHash }).returning();
    await tx.insert(contas).values({ userId: u.id });
    return u;
  });
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/auth.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/auth.ts src/services/auth.test.ts
git commit -m "feat(auth): signup with CPF/email validation, uniqueness and conta creation"
```

---

## Task 22: Auth — login (verifica credenciais)

**Files:**
- Modify: `src/services/auth.ts`, `src/services/auth.test.ts`

- [ ] **Step 1: Adicionar testes que falham**

Append:
```ts
import { login } from '@/src/services/auth';

d2('login', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  i2('returns the user on correct credentials', async () => {
    await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123' });
    const u = await login(testDb, 'a@b.com', 'Forte!123');
    e2(u?.email).toBe('a@b.com');
  });
  i2('returns null on wrong password or unknown email', async () => {
    await signup(testDb, { email: 'a@b.com', cpf: '529.982.247-25', password: 'Forte!123' });
    e2(await login(testDb, 'a@b.com', 'errada')).toBeNull();
    e2(await login(testDb, 'nao@existe.com', 'qualquer')).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/auth.test.ts`
Expected: FAIL — `login` não existe.

- [ ] **Step 3: Implementar `login`**

Append em `src/services/auth.ts`:
```ts
/** Retorna o usuário se as credenciais conferem; senão null. Não revela qual parte falhou. */
export async function login(db: DB, email: string, password: string): Promise<User | null> {
  const [u] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
  if (!u) {
    await hashPassword('dummy-to-equalize-timing'); // mitiga user-enumeration por timing
    return null;
  }
  const ok = await verifyPassword(u.passwordHash, password);
  return ok ? u : null;
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/auth.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/auth.ts src/services/auth.test.ts
git commit -m "feat(auth): login with constant-ish timing and no user enumeration"
```

---

## Task 23: Chave de segurança — set + verify com lockout

**Files:**
- Create: `src/services/security-key.ts`, `src/services/security-key.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

`src/services/security-key.test.ts`:
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { setSecurityKey, verifySecurityKey, MAX_KEY_ATTEMPTS } from '@/src/services/security-key';
import { SecurityKeyLockedError } from '@/src/lib/errors';

describe('security key', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sets and verifies a 6-digit key', async () => {
    const { user } = await createUser();
    await setSecurityKey(testDb, user.id, '246810');
    expect(await verifySecurityKey(testDb, user.id, '246810')).toBe(true);
  });

  it('rejects wrong key and counts attempts', async () => {
    const { user } = await createUser();
    await setSecurityKey(testDb, user.id, '246810');
    expect(await verifySecurityKey(testDb, user.id, '000000')).toBe(false);
  });

  it('rejects non 6-digit keys and trivial sequences on set', async () => {
    const { user } = await createUser();
    await expect(setSecurityKey(testDb, user.id, '123')).rejects.toThrow();
    await expect(setSecurityKey(testDb, user.id, '123456')).rejects.toThrow();
    await expect(setSecurityKey(testDb, user.id, '000000')).rejects.toThrow();
  });

  it('locks out after MAX attempts', async () => {
    const { user } = await createUser();
    await setSecurityKey(testDb, user.id, '246810');
    for (let i = 0; i < MAX_KEY_ATTEMPTS; i++) await verifySecurityKey(testDb, user.id, '999999');
    await expect(verifySecurityKey(testDb, user.id, '246810')).rejects.toBeInstanceOf(SecurityKeyLockedError);
  });

  it('resets attempts after a successful verify', async () => {
    const { user } = await createUser();
    await setSecurityKey(testDb, user.id, '246810');
    await verifySecurityKey(testDb, user.id, '999999');
    expect(await verifySecurityKey(testDb, user.id, '246810')).toBe(true);
    // após sucesso, contador zera: erro seguinte não está bloqueado
    expect(await verifySecurityKey(testDb, user.id, '999999')).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/security-key.test.ts`
Expected: FAIL — módulo não existe.

- [ ] **Step 3: Implementar `security-key.ts`**

`src/services/security-key.ts`:
```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { securityKeys } from '@/src/db/schema';
import { hashPassword, verifyPassword } from '@/src/services/auth';
import { DomainError, SecurityKeyLockedError } from '@/src/lib/errors';

export const MAX_KEY_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

const TRIVIAL = new Set(['000000','111111','222222','333333','444444','555555','666666','777777','888888','999999','123456','654321','012345']);

function assertValidKey(key: string) {
  if (!/^\d{6}$/.test(key)) throw new DomainError('chave deve ter 6 dígitos', 'INVALID_KEY_FORMAT');
  if (TRIVIAL.has(key)) throw new DomainError('chave muito fraca', 'WEAK_KEY');
}

/** Define/atualiza a chave de segurança (PIN de 6 dígitos), armazenada como hash Argon2id. */
export async function setSecurityKey(db: DB, userId: string, key: string): Promise<void> {
  assertValidKey(key);
  const keyHash = await hashPassword(key);
  await db.insert(securityKeys)
    .values({ userId, keyHash, failedAttempts: 0, lockedUntil: null, updatedAt: new Date() })
    .onConflictDoUpdate({ target: securityKeys.userId, set: { keyHash, failedAttempts: 0, lockedUntil: null, updatedAt: new Date() } });
}

/** Verifica a chave. Conta tentativas; bloqueia por LOCK_MINUTES após MAX. Zera no sucesso.
 *  Lança SecurityKeyLockedError quando bloqueada. */
export async function verifySecurityKey(db: DB, userId: string, key: string): Promise<boolean> {
  const [row] = await db.select().from(securityKeys).where(eq(securityKeys.userId, userId));
  if (!row) throw new DomainError('chave de segurança não configurada', 'KEY_NOT_SET');

  if (row.lockedUntil && row.lockedUntil > new Date()) throw new SecurityKeyLockedError();

  const ok = await verifyPassword(row.keyHash, key);
  if (ok) {
    await db.update(securityKeys).set({ failedAttempts: 0, lockedUntil: null }).where(eq(securityKeys.userId, userId));
    return true;
  }
  const attempts = row.failedAttempts + 1;
  const lockedUntil = attempts >= MAX_KEY_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null;
  await db.update(securityKeys).set({ failedAttempts: attempts, lockedUntil }).where(eq(securityKeys.userId, userId));
  return false;
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/security-key.test.ts`
Expected: PASS.

> Nota: o teste "locks out after MAX" faz MAX verificações erradas (na MAX-ésima, `lockedUntil` é setado) e a verificação seguinte lança `SecurityKeyLockedError`. Confere com a implementação.

- [ ] **Step 5: Commit**

```bash
git add src/services/security-key.ts src/services/security-key.test.ts
git commit -m "feat(security-key): hashed 6-digit PIN with weak-key rejection and lockout"
```

---

## Task 24: Authorization — posse de recurso (anti-IDOR)

**Files:**
- Create: `src/services/authorization.ts`, `src/services/authorization.test.ts`

- [ ] **Step 1: Escrever os testes que falham**

`src/services/authorization.test.ts`:
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { debitCashOut } from '@/src/services/ledger';
import { getOwnedTransacao } from '@/src/services/authorization';
import { ForbiddenError } from '@/src/lib/errors';

describe('getOwnedTransacao (anti-IDOR)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns the transaction when owned by the user', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 'o-1', amountCents: 1000, taxaCents: 70, custoBspayCents: 0 });
    const t = await getOwnedTransacao(testDb, user.id, transacaoId);
    expect(t.id).toBe(transacaoId);
  });

  it('throws ForbiddenError when the transaction belongs to another user', async () => {
    const a = await createUser({ saldo: 100000 });
    const b = await createUser({ saldo: 0 });
    const { transacaoId } = await debitCashOut(testDb, { userId: a.user.id, idempotencyKey: 'o-2', amountCents: 1000, taxaCents: 70, custoBspayCents: 0 });
    await expect(getOwnedTransacao(testDb, b.user.id, transacaoId)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('throws ForbiddenError (not found-leaking) for unknown id', async () => {
    const { user } = await createUser();
    await expect(getOwnedTransacao(testDb, user.id, '00000000-0000-0000-0000-000000000000'))
      .rejects.toBeInstanceOf(ForbiddenError);
  });
});
```

- [ ] **Step 2: Rodar para ver falhar**

Run: `pnpm test src/services/authorization.test.ts`
Expected: FAIL — `getOwnedTransacao` não existe.

- [ ] **Step 3: Implementar `authorization.ts`**

`src/services/authorization.ts`:
```ts
import { and, eq } from 'drizzle-orm';
import type { DB } from '@/src/db/client';
import { transacoes, type Transacao } from '@/src/db/schema';
import { ForbiddenError } from '@/src/lib/errors';

/** Busca uma transação SOMENTE se pertencer ao userId da sessão. Recurso de outro dono ou
 *  inexistente => ForbiddenError (resposta indistinguível, evita oráculo de existência). */
export async function getOwnedTransacao(db: DB, userId: string, transacaoId: string): Promise<Transacao> {
  const [t] = await db.select().from(transacoes)
    .where(and(eq(transacoes.id, transacaoId), eq(transacoes.userId, userId)));
  if (!t) throw new ForbiddenError();
  return t;
}
```

- [ ] **Step 4: Rodar e verificar verde**

Run: `pnpm test src/services/authorization.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/authorization.ts src/services/authorization.test.ts
git commit -m "feat(authz): ownership-scoped resource lookup (anti-IDOR)"
```

---

## Task 25: Suíte completa + cobertura + tag de marco

**Files:** nenhum novo (validação)

- [ ] **Step 1: Rodar a suíte inteira**

Run: `pnpm test`
Expected: PASS — todos os arquivos (`money`, `fee-engine`, `cpf`, `ledger`, `webhook`, `auth`, `security-key`, `authorization`, harness de DB).

- [ ] **Step 2: Conferir cobertura da camada de domínio/serviços**

Run: `pnpm test:cov`
Expected: relatório com `src/domain/**` e `src/services/**` ≥ 90% de linhas. Se algum ramo crítico (overdraft, idempotência, lockout) não estiver coberto, voltar e adicionar o teste.

- [ ] **Step 3: Tag do marco de fundação**

```bash
git tag -a v0.1.0-foundation -m "Plano 1: fundação backend, ledger, segurança e auth"
```

---

## Self-Review (cobertura do spec por este plano)

| Requisito do spec | Task(s) | Status |
|---|---|---|
| §3.1 Dinheiro em centavos inteiros | 2 (money) | ✓ |
| §4.1–4.2 Config de taxa + fee() ceil+fixo | 3 | ✓ |
| §4.3 Cash-in face | 4 | ✓ |
| §4.3 Cash-in líquido (gross-up) | 5 | ✓ |
| §4.4 Cash-out + aMax | 6 | ✓ |
| §4.5 Custo bspay separado (campo `custoBspayCents`) | 12, 15, 16 | ✓ |
| §7 State machine (estados de transação) | 12, 16, 17 | ✓ |
| §8.1 Débito atômico sem overdraft | 16 | ✓ |
| §8.2 CHECK saldo >= 0 | 11 | ✓ |
| §8.3 Reserva antes da bspay (estado processing) | 16, 17 | ✓ |
| §8.4 Limite diário | 16 | ✓ |
| §9 Ledger append-only de dupla entrada | 12, 15, 16, 17 | ✓ |
| §10.1 Idempotência de webhook (dedupe evento) | 19 | ✓ |
| §10.2 Idempotência na origem (unique idempotencyKey) | 12, 15, 16 | ✓ |
| §11.1 Hash de senha Argon2id | 20 | ✓ |
| §11.1 Login sem enumeração de usuário | 22 | ✓ |
| §11.2 Isolamento de conta (anti-IDOR) | 24 | ✓ |
| §11.3 Chave de 6 dígitos: hash + lockout + PIN trivial | 23 | ✓ |
| §11.4 KYC gating (campo kycStatus; enforcement nos endpoints) | 10 (campo) | parcial — enforcement de rota nos Planos 3/4 |
| §11.9 Audit log (tabela) | 13 (tabela) | parcial — gravação nos endpoints (Planos 2–6) |
| Contrato bspay abstraído + mock | 18 | ✓ |
| Validação de CPF | 7 | ✓ |

**Lacunas conscientes (delegadas a planos seguintes, não a este):**
- Sessão em cookie httpOnly e CSRF: implementado na camada de rota/Next no Plano 2 (auth UI).
- Enforcement de KYC e gravação de audit log: nos handlers de rota dos Planos 2–6 (este plano entrega os blocos de domínio que eles chamam).
- Rate limit de login e API keys: Plano 6 (API de revenda) e middleware de rota.

**Placeholder scan:** sem "TBD"/"TODO"/"add error handling" genérico — todos os passos têm código real.

**Type consistency:** nomes conferem entre tasks — `creditCashIn`, `debitCashOut`, `reverseCashOut`, `completeCashOut`, `getSaldo`, `processPaymentEvent`, `processTransferEvent`, `signup`, `login`, `setSecurityKey`, `verifySecurityKey`, `getOwnedTransacao`. Campos `saldoDisponivelCents`, `idempotencyKey`, `valorBaseCents`, `taxaCents`, `liquidoCents`, `custoBspayCents` usados de forma consistente.
```
