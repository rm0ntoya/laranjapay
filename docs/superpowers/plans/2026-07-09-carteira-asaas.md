# Carteira Asaas + Toggle Global de Carteiras — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar a Asaas como terceira carteira PIX (cash-in + cash-out) com sistema de customers dedupado, modo "Cliente Fixo", e toggle admin global que ativa/desativa qualquer uma das 3 carteiras.

**Architecture:** Adapter `PixProvider` novo em `src/lib/payments/asaas/` (padrão idêntico a ggpix/onlyup: real + mock, escolhido por env var). Resolução de customer num serviço próprio (`src/services/asaas-customer.ts`) com cache local em tabela nova. Toggles em `platform_settings` (padrão `kycEnabled`), com enforcement nos serviços (choke point) e filtragem na UI.

**Tech Stack:** TanStack Start (server functions + file routes), Drizzle ORM/Postgres (Neon), zod, vitest.

**Spec:** `docs/superpowers/specs/2026-07-09-carteira-asaas-design.md` — ler antes de começar.

## Global Constraints

- Gerenciador de pacotes: **pnpm**. Testes: `pnpm test` (vitest run) ou `npx vitest run <arquivo>`.
- **Baseline de testes pré-existente (2026-07-09): 17 falhas e 825 skips SEM nenhuma mudança.** Skips = suites que precisam de `DATABASE_URL`. Não confundir com regressão. Testes de DB rodam com `.env.test` carregado pelo vitest.
- Toda quantia monetária interna em **centavos inteiros** (sem float). A API da Asaas usa reais decimais — converter só na borda do adapter.
- Mensagens de erro voltadas ao usuário em **PT-BR**. Códigos de erro em SCREAMING_SNAKE.
- Server functions usam **dynamic import** dentro do handler (padrão do repo — ver `admin-platform.functions.ts`).
- Testes de DB: `ensureMigrated()` no `beforeAll`, `truncateAll()` no `beforeEach` (ver `src/test/db.ts`). Após `truncateAll()`, settings globais somem — setar explicitamente o que o teste precisa (mesma pegadinha do `setKycEnabled(true)`).
- **Prod não roda migrations no deploy** (Vercel). Migration nova exige rodar manualmente `DATABASE_URL=... npx tsx src/db/migrate.ts` pós-deploy. O plano só gera o arquivo; o deploy é responsabilidade do usuário.
- Commits: conventional commits em PT-BR, mensagem curta. Sufixo `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.
- Env vars novas (documentar no task 6, valores reais são do usuário): `ASAAS_API_KEY`, `ASAAS_BASE_URL` (default `https://api.asaas.com/v3`), `ASAAS_WEBHOOK_TOKEN`.
- União de carteiras: usar o tipo `WalletId` (Task 3) em vez de repetir `'onlyup' | 'ggpix' | 'asaas'`.

---

### Task 1: Schema Drizzle + migration 0063

**Files:**
- Modify: `src/db/schema/platform-settings.ts`
- Modify: `src/db/schema/users.ts` (adicionar 1 coluna)
- Create: `src/db/schema/asaas-customers.ts`
- Modify: `src/db/schema/index.ts` (exportar tabela nova)
- Create: `migrations/0063_asaas_wallet.sql`

**Interfaces:**
- Produces: tabela `asaasCustomers` (drizzle), colunas `platformSettings.walletOnlyupEnabled/walletGgpixEnabled/walletAsaasEnabled/asaasClienteFixoEnabled`, coluna `users.asaasCustomerId`.

- [ ] **Step 1: Atualizar `src/db/schema/platform-settings.ts`**

```ts
import { pgTable, text, boolean, timestamp } from 'drizzle-orm/pg-core';

export const platformSettings = pgTable('platform_settings', {
  id: text('id').primaryKey().default('global'),
  kycEnabled: boolean('kyc_enabled').notNull().default(false),
  // Toggles globais de carteira (spec 2026-07-09-carteira-asaas): desativada some
  // do seletor da dashboard e é recusada com WALLET_DISABLED em toda criação nova.
  walletOnlyupEnabled: boolean('wallet_onlyup_enabled').notNull().default(true),
  walletGgpixEnabled: boolean('wallet_ggpix_enabled').notNull().default(true),
  walletAsaasEnabled: boolean('wallet_asaas_enabled').notNull().default(false),
  // Cliente Fixo (Asaas): sem payer informado, cobrança usa o customer do próprio usuário.
  asaasClienteFixoEnabled: boolean('asaas_cliente_fixo_enabled').notNull().default(true),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type PlatformSettingsRow = typeof platformSettings.$inferSelect;
```

- [ ] **Step 2: Adicionar coluna em `src/db/schema/users.ts`**

Dentro do `pgTable('users', {...})`, junto dos outros campos de identidade (depois de `cpf`):

```ts
  // Customer do próprio usuário na Asaas (cus_...), grupo ClienteLaranjaPay.
  // Criado best-effort no signup; null = backfill lazy na primeira cobrança Asaas.
  asaasCustomerId: text('asaas_customer_id'),
```

- [ ] **Step 3: Criar `src/db/schema/asaas-customers.ts`**

```ts
import { pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

/**
 * Cache local de customers Asaas por pagador (spec §4.3). Evita recriar/duplicar
 * customer na Asaas a cada cobrança: chave (owner_user_id, cpf_cnpj).
 * cpf_cnpj SEMPRE normalizado (só dígitos) antes de ler/gravar.
 */
export const asaasCustomers = pgTable(
  'asaas_customers',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    ownerUserId: uuid('owner_user_id').notNull().references(() => users.id),
    cpfCnpj: text('cpf_cnpj').notNull(),
    asaasCustomerId: text('asaas_customer_id').notNull(),
    name: text('name').notNull(),
    email: text('email'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('asaas_customers_owner_cpf_uq').on(t.ownerUserId, t.cpfCnpj)],
);

export type AsaasCustomerRow = typeof asaasCustomers.$inferSelect;
```

> Nota: confira em outro arquivo de schema (ex.: `users.ts`) se o `id` PK usa `uuid` + `gen_random_uuid()` ou outro default — replicar o padrão do repo se divergir do exemplo acima.

- [ ] **Step 4: Exportar em `src/db/schema/index.ts`**

Adicionar linha (em ordem alfabética junto das outras):

```ts
export * from './asaas-customers';
```

- [ ] **Step 5: Criar `migrations/0063_asaas_wallet.sql`**

Antes, confira o último número: `ls migrations | tail -3` (na escrita deste plano o último era `0062_partner_accounts.sql`; se surgiu 0063, use 0064 e ajuste o nome em todo o plano).

```sql
ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS wallet_onlyup_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS wallet_ggpix_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS wallet_asaas_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS asaas_cliente_fixo_enabled boolean NOT NULL DEFAULT true;

ALTER TABLE users ADD COLUMN IF NOT EXISTS asaas_customer_id text;

CREATE TABLE IF NOT EXISTS asaas_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users(id),
  cpf_cnpj text NOT NULL,
  asaas_customer_id text NOT NULL,
  name text NOT NULL,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS asaas_customers_owner_cpf_uq
  ON asaas_customers (owner_user_id, cpf_cnpj);
```

> Confira como as migrations existentes são registradas: abra `migrations/0062_partner_accounts.sql` e o journal (`migrations/meta/_journal.json` se existir). Se o repo usa journal do drizzle-kit, rode `pnpm db:generate` em vez de escrever o SQL na mão e compare o resultado com o SQL acima (mesmas colunas/tabela). Se o repo usa SQL manual + `src/db/migrate.ts` que varre a pasta, o arquivo acima basta.

- [ ] **Step 6: Rodar typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 7: Validar migration no banco de teste**

Run: `npx vitest run src/lib/server/db.server.test.ts`
Expected: PASS (o `ensureMigrated` do setup aplica a migration nova; se falhar com SQL inválido, o erro aparece aqui)

- [ ] **Step 8: Commit**

```bash
git add src/db/schema migrations/0063_asaas_wallet.sql
git commit -m "feat(asaas): schema de carteiras + asaas_customers (migration 0063)"
```

---

### Task 2: Serviço de settings de carteira + assertWalletEnabled

**Files:**
- Modify: `src/services/platform-settings.ts`
- Test: `src/services/platform-settings.test.ts` (adicionar casos)

**Interfaces:**
- Consumes: colunas novas de `platformSettings` (Task 1).
- Produces:
  - `interface WalletSettings { onlyupEnabled: boolean; ggpixEnabled: boolean; asaasEnabled: boolean; asaasClienteFixoEnabled: boolean }`
  - `getWalletSettings(db: DB): Promise<WalletSettings>` — sem linha global: defaults (true/true/false/true)
  - `setWalletSettings(db: DB, patch: Partial<WalletSettings>): Promise<void>` — upsert parcial
  - `isWalletEnabled(db: DB, wallet: 'onlyup' | 'ggpix' | 'asaas'): Promise<boolean>`
  - `assertWalletEnabled(db: DB, wallet: 'onlyup' | 'ggpix' | 'asaas'): Promise<void>` — lança `DomainError('Esta carteira está temporariamente indisponível.', 'WALLET_DISABLED')`

- [ ] **Step 1: Escrever testes que falham** (adicionar ao `src/services/platform-settings.test.ts` existente — ler o arquivo antes pra seguir o setup dele; se não existir bloco de DB, seguir o padrão de `src/services/kyc.test.ts`)

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import {
  getWalletSettings,
  setWalletSettings,
  isWalletEnabled,
  assertWalletEnabled,
} from './platform-settings';
import { DomainError } from '@/lib/errors';

describe('wallet settings', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('sem linha global retorna defaults (onlyup/ggpix on, asaas off, cliente fixo on)', async () => {
    expect(await getWalletSettings(testDb)).toEqual({
      onlyupEnabled: true,
      ggpixEnabled: true,
      asaasEnabled: false,
      asaasClienteFixoEnabled: true,
    });
  });

  it('setWalletSettings faz upsert parcial sem tocar os outros campos', async () => {
    await setWalletSettings(testDb, { asaasEnabled: true });
    await setWalletSettings(testDb, { ggpixEnabled: false });
    expect(await getWalletSettings(testDb)).toEqual({
      onlyupEnabled: true,
      ggpixEnabled: false,
      asaasEnabled: true,
      asaasClienteFixoEnabled: true,
    });
  });

  it('isWalletEnabled reflete o toggle', async () => {
    expect(await isWalletEnabled(testDb, 'asaas')).toBe(false);
    await setWalletSettings(testDb, { asaasEnabled: true });
    expect(await isWalletEnabled(testDb, 'asaas')).toBe(true);
  });

  it('assertWalletEnabled lança WALLET_DISABLED para carteira off', async () => {
    await expect(assertWalletEnabled(testDb, 'asaas')).rejects.toMatchObject({
      code: 'WALLET_DISABLED',
    });
    await setWalletSettings(testDb, { asaasEnabled: true });
    await expect(assertWalletEnabled(testDb, 'asaas')).resolves.toBeUndefined();
  });

  it('assertWalletEnabled passa para onlyup/ggpix por default', async () => {
    await expect(assertWalletEnabled(testDb, 'onlyup')).resolves.toBeUndefined();
    await expect(assertWalletEnabled(testDb, 'ggpix')).resolves.toBeUndefined();
  });
});
```

> Se o import de `DomainError` ficar sem uso no teste final, remova-o.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/platform-settings.test.ts`
Expected: FAIL — `getWalletSettings is not a function` (ou import inexistente)

- [ ] **Step 3: Implementar em `src/services/platform-settings.ts`** (adicionar ao arquivo, mantendo `isKycEnabled`/`setKycEnabled` intactos)

```ts
import { DomainError } from '@/lib/errors';

export interface WalletSettings {
  onlyupEnabled: boolean;
  ggpixEnabled: boolean;
  asaasEnabled: boolean;
  asaasClienteFixoEnabled: boolean;
}

const WALLET_DEFAULTS: WalletSettings = {
  onlyupEnabled: true,
  ggpixEnabled: true,
  asaasEnabled: false,
  asaasClienteFixoEnabled: true,
};

/** Sem linha 'global' ainda = defaults (onlyup/ggpix ligadas, asaas desligada). */
export async function getWalletSettings(db: DB): Promise<WalletSettings> {
  const [r] = await db
    .select({
      onlyupEnabled: platformSettings.walletOnlyupEnabled,
      ggpixEnabled: platformSettings.walletGgpixEnabled,
      asaasEnabled: platformSettings.walletAsaasEnabled,
      asaasClienteFixoEnabled: platformSettings.asaasClienteFixoEnabled,
    })
    .from(platformSettings)
    .where(eq(platformSettings.id, 'global'));
  return r ?? WALLET_DEFAULTS;
}

export async function setWalletSettings(db: DB, patch: Partial<WalletSettings>): Promise<void> {
  const current = await getWalletSettings(db);
  const next = { ...current, ...patch };
  const values = {
    id: 'global' as const,
    walletOnlyupEnabled: next.onlyupEnabled,
    walletGgpixEnabled: next.ggpixEnabled,
    walletAsaasEnabled: next.asaasEnabled,
    asaasClienteFixoEnabled: next.asaasClienteFixoEnabled,
    updatedAt: new Date(),
  };
  await db.insert(platformSettings).values(values).onConflictDoUpdate({ target: platformSettings.id, set: values });
}

export async function isWalletEnabled(db: DB, wallet: 'onlyup' | 'ggpix' | 'asaas'): Promise<boolean> {
  const s = await getWalletSettings(db);
  if (wallet === 'onlyup') return s.onlyupEnabled;
  if (wallet === 'ggpix') return s.ggpixEnabled;
  return s.asaasEnabled;
}

/** Choke point do toggle: chamado por TODO caminho que cria cobrança/saque novo. */
export async function assertWalletEnabled(db: DB, wallet: 'onlyup' | 'ggpix' | 'asaas'): Promise<void> {
  if (!(await isWalletEnabled(db, wallet))) {
    throw new DomainError('Esta carteira está temporariamente indisponível.', 'WALLET_DISABLED');
  }
}
```

> ATENÇÃO: `setKycEnabled` existente faz upsert com objeto `values` completo contendo só `kycEnabled` — como as colunas novas têm DEFAULT, o insert funciona; mas o `onConflictDoUpdate` dele com `set: values` NÃO toca as colunas de wallet (values não as inclui). Confirmar lendo o arquivo; se o `set` sobrescrever colunas de wallet, ajustar `setKycEnabled` pra setar só `kycEnabled` + `updatedAt`.
> Conferir a assinatura do construtor de `DomainError` em `src/lib/errors.ts` — no repo é `new DomainError(message, code)`. Usar essa ordem.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/platform-settings.test.ts`
Expected: PASS (todos)

- [ ] **Step 5: Commit**

```bash
git add src/services/platform-settings.ts src/services/platform-settings.test.ts
git commit -m "feat(asaas): settings de carteira + assertWalletEnabled"
```

---

### Task 3: Tipo WalletId + asaasCustomerId na porta + widening dos unions

**Files:**
- Modify: `src/lib/payments/types.ts`
- Modify: `src/services/fee.ts` (tipo do parâmetro `wallet`)
- Modify: `src/lib/payments/instance.ts` (assinatura `getPixProvider`)

**Interfaces:**
- Produces:
  - `export type WalletId = 'onlyup' | 'ggpix' | 'asaas'` (em `types.ts`)
  - `CashInInput.asaasCustomerId?: string`
  - `PixProvider.providerName: WalletId`
  - `getPixProvider(name: WalletId): PixProvider` (implementação do caso 'asaas' vem na Task 6; até lá, 'asaas' cai no mock — ver Step 3)

- [ ] **Step 1: Editar `src/lib/payments/types.ts`**

No topo (junto dos outros tipos):

```ts
export type WalletId = 'onlyup' | 'ggpix' | 'asaas';
```

Em `CashInInput`, adicionar campo:

```ts
export interface CashInInput {
  amountCents: number;
  externalId: string;
  description: string;
  payer: { name: string; document: string; email?: string; phone?: string };
  /** Só carteira Asaas: id do customer (cus_...) já resolvido pelo serviço.
   *  OnlyUp/GGPix ignoram. Adapter Asaas exige (lança se ausente). */
  asaasCustomerId?: string;
}
```

Em `PixProvider`:

```ts
export interface PixProvider {
  providerName: WalletId;
  // ... resto igual
}
```

- [ ] **Step 2: Alargar tipos em `src/services/fee.ts`**

Trocar TODAS as ocorrências de `wallet: 'onlyup' | 'ggpix'` por `wallet: WalletId` com import:

```ts
import type { WalletId } from '@/lib/payments/types';
```

(São as assinaturas de `getUserFees`, `setUserFees` — se existir — e `resolveFeeConfig`. Grep: `grep -n "'onlyup' | 'ggpix'" src/services/fee.ts`.)

- [ ] **Step 3: Alargar `getPixProvider` em `src/lib/payments/instance.ts`** (implementação provisória; Task 6 troca)

```ts
import type { PixProvider, TreasuryProvider, WalletId } from './types';

export function getPixProvider(name: WalletId): PixProvider {
  if (name === 'ggpix') return ggpix;
  // 'asaas' passa a resolver de verdade na Task 6 (buildAsaas). Até lá, lança
  // pra ninguém usar sem querer.
  if (name === 'asaas') throw new Error('asaas: provider ainda não configurado');
  return onlyup;
}
```

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`. Se aparecerem erros de union em call sites (zod enums etc. ainda com 2 valores), está OK — union de 2 valores é atribuível a `WalletId`. Erros no sentido contrário (algum lugar recebendo `WalletId` e exigindo 2 valores) devem ser corrigidos alargando o receptor.

- [ ] **Step 5: Rodar testes de fee (regressão)**

Run: `npx vitest run src/services/fee.test.ts src/domain/fee`
Expected: PASS (mesmo resultado de antes)

- [ ] **Step 6: Commit**

```bash
git add src/lib/payments/types.ts src/services/fee.ts src/lib/payments/instance.ts
git commit -m "feat(asaas): tipo WalletId + asaasCustomerId na porta PixProvider"
```

---

### Task 3b: Saldo segregado por carteira Asaas (ledger.ts + migration 0064)

> **Adicionada após revisão do Task 3.** O plano original não previu que `contas` já segrega
> saldo por carteira em colunas dedicadas (`saldoOnlyupCents`/`saldoGgpixCents`), com CHECK
> constraint `saldo_wallets_sum_total` garantindo `onlyup + ggpix = saldoDisponivelCents`, e que
> `src/services/ledger.ts` (`creditCashIn`, `debitCashOut`, `reverseCashOut`, `getSaldoPorCarteira`)
> resolve a carteira certa via ternário `args.provider === 'onlyup' ? ... : ...` — hardwired pra
> exatamente 2 carteiras. Sem uma coluna `saldoAsaasCents` e sem generalizar esses ternários,
> cash-in/cash-out via Asaas ou creditaria/debitaria a coluna errada (ggpix) ou violaria a CHECK
> constraint. Esta task fecha o gap antes de qualquer task posterior mexer com dinheiro de verdade.

**Files:**
- Modify: `src/db/schema/contas.ts`
- Create: `migrations/0064_saldo_asaas.sql`
- Modify: `src/services/ledger.ts`
- Test: `src/services/ledger.test.ts` (adicionar casos — ler o arquivo antes pra seguir setup/factories existentes)

**Interfaces:**
- Consumes: `WalletId` (Task 3, `src/lib/payments/types.ts`).
- Produces:
  - `contas.saldoAsaasCents` (bigint, default 0, CHECK >= 0)
  - CHECK constraint `saldo_wallets_sum_total` passa a exigir `onlyup + ggpix + asaas = saldoDisponivelCents`
  - `ledger.ts`: `export type Wallet = WalletId` (ou substituir todo uso de `Wallet` por `WalletId` importado — escolher UMA forma e aplicar consistentemente); `getSaldoPorCarteira` retorna `Record<WalletId, number>` incluindo `asaas`; `creditCashIn`/`debitCashOut`/`reverseCashOut` resolvem a coluna certa das 3 via lookup (não ternário binário)

- [ ] **Step 1: Escrever testes que falham** (adicionar ao `src/services/ledger.test.ts` existente — reusar as factories/helpers de usuário e conta já usados pelos testes de onlyup/ggpix no arquivo)

```ts
describe('ledger com carteira asaas', () => {
  it('creditCashIn credita saldoAsaasCents e saldoDisponivelCents, não mexe nas outras', async () => {
    const u = await criarUsuarioComConta(); // helper do arquivo
    await creditCashIn(testDb, {
      userId: u.id, idempotencyKey: 'k1', valorBaseCents: 10_000, taxaCents: 500,
      custoGatewayCents: 100, provider: 'asaas',
    });
    const saldo = await getSaldoPorCarteira(testDb, u.id);
    expect(saldo).toEqual({ onlyup: 0, ggpix: 0, asaas: 9_500 });
    expect(await getSaldo(testDb, u.id)).toBe(9_500);
  });

  it('debitCashOut só saca do saldo asaas se a carteira for asaas (isolamento entre carteiras)', async () => {
    const u = await criarUsuarioComConta();
    await creditCashIn(testDb, {
      userId: u.id, idempotencyKey: 'k1', valorBaseCents: 10_000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'onlyup',
    });
    // saldo asaas é 0 — débito via asaas deve falhar mesmo com saldo total > 0
    await expect(
      debitCashOut(testDb, {
        userId: u.id, idempotencyKey: 'k2', amountCents: 1_000, taxaCents: 0,
        custoGatewayCents: 0, provider: 'asaas',
      }),
    ).rejects.toThrow();
  });

  it('debitCashOut debita saldoAsaasCents quando há saldo suficiente na carteira asaas', async () => {
    const u = await criarUsuarioComConta();
    await creditCashIn(testDb, {
      userId: u.id, idempotencyKey: 'k1', valorBaseCents: 10_000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'asaas',
    });
    await debitCashOut(testDb, {
      userId: u.id, idempotencyKey: 'k2', amountCents: 3_000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'asaas',
    });
    const saldo = await getSaldoPorCarteira(testDb, u.id);
    expect(saldo.asaas).toBe(7_000);
    expect(saldo.onlyup).toBe(0);
    expect(saldo.ggpix).toBe(0);
  });

  it('reverseCashOut devolve ao saldoAsaasCents quando transacoes.provider é asaas', async () => {
    const u = await criarUsuarioComConta();
    await creditCashIn(testDb, {
      userId: u.id, idempotencyKey: 'k1', valorBaseCents: 10_000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'asaas',
    });
    const { transacaoId } = await debitCashOut(testDb, {
      userId: u.id, idempotencyKey: 'k2', amountCents: 4_000, taxaCents: 0,
      custoGatewayCents: 0, provider: 'asaas',
    });
    await reverseCashOut(testDb, transacaoId);
    const saldo = await getSaldoPorCarteira(testDb, u.id);
    expect(saldo.asaas).toBe(10_000);
  });
});
```

> Adaptar nomes de helpers (`criarUsuarioComConta` etc.) ao que já existe em `ledger.test.ts` — ler o arquivo primeiro. Se os testes de onlyup/ggpix usam outro padrão de setup (ex.: inserir `contas` manualmente), seguir o mesmo padrão em vez do pseudocódigo acima.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/ledger.test.ts -t "asaas"`
Expected: FAIL — `provider: 'asaas'` não compila contra `Wallet = 'onlyup' | 'ggpix'`, ou (após ajuste de tipo) falha em runtime por falta da coluna/lookup

- [ ] **Step 3: Migration 0064 — `migrations/0064_saldo_asaas.sql`**

```sql
ALTER TABLE contas ADD COLUMN IF NOT EXISTS saldo_asaas_cents bigint NOT NULL DEFAULT 0;

ALTER TABLE contas DROP CONSTRAINT IF EXISTS saldo_wallets_sum_total;

ALTER TABLE contas ADD CONSTRAINT saldo_wallets_sum_total
  CHECK (saldo_onlyup_cents + saldo_ggpix_cents + saldo_asaas_cents = saldo_disponivel_cents);

ALTER TABLE contas ADD CONSTRAINT saldo_asaas_non_negative CHECK (saldo_asaas_cents >= 0);
```

Registrar no journal (`migrations/meta/_journal.json`) seguindo EXATAMENTE o padrão usado pela entrada `0063_asaas_wallet` (Task 1) — mesma estrutura idx/version/when/tag/breakpoints, idx sequencial, `when` maior que o da entrada anterior.

- [ ] **Step 4: Atualizar `src/db/schema/contas.ts`**

```ts
export const contas = pgTable('contas', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id).unique(),
  saldoDisponivelCents: bigint('saldo_disponivel_cents', { mode: 'number' }).notNull().default(0),
  saldoOnlyupCents: bigint('saldo_onlyup_cents', { mode: 'number' }).notNull().default(0),
  saldoGgpixCents: bigint('saldo_ggpix_cents', { mode: 'number' }).notNull().default(0),
  saldoAsaasCents: bigint('saldo_asaas_cents', { mode: 'number' }).notNull().default(0),
  saldoALiberarCents: bigint('saldo_a_liberar_cents', { mode: 'number' }).notNull().default(0),
  dailyLimitCents: bigint('daily_limit_cents', { mode: 'number' }).notNull().default(500000),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  saldoNonNegative: check('saldo_disponivel_non_negative', sql`${t.saldoDisponivelCents} >= 0`),
  saldoOnlyupNonNegative: check('saldo_onlyup_non_negative', sql`${t.saldoOnlyupCents} >= 0`),
  saldoGgpixNonNegative: check('saldo_ggpix_non_negative', sql`${t.saldoGgpixCents} >= 0`),
  saldoAsaasNonNegative: check('saldo_asaas_non_negative', sql`${t.saldoAsaasCents} >= 0`),
  saldoSumMatchesTotal: check('saldo_wallets_sum_total', sql`${t.saldoOnlyupCents} + ${t.saldoGgpixCents} + ${t.saldoAsaasCents} = ${t.saldoDisponivelCents}`),
  aLiberarNonNegative: check('saldo_a_liberar_non_negative', sql`${t.saldoALiberarCents} >= 0`),
}));
```

> Nomes exatos de constraint (`saldo_asaas_non_negative`, `saldo_wallets_sum_total` redefinida) devem bater 1:1 entre este arquivo e a migration do Step 3 — Drizzle não gera a migration aqui (é manual, mesmo padrão da Task 1), então divergência entre schema.ts e o SQL real não seria pega pelo typecheck.

- [ ] **Step 5: Generalizar `src/services/ledger.ts`**

Trocar `export type Wallet = 'onlyup' | 'ggpix';` por:

```ts
import type { WalletId } from '@/lib/payments/types';
export type Wallet = WalletId;
```

(Mantém o nome `Wallet` pra não forçar rename em todos os call sites já existentes — só o tipo subjacente muda.)

`getSaldoPorCarteira`:

```ts
export async function getSaldoPorCarteira(db: AnyDb, userId: string): Promise<Record<Wallet, number>> {
  const [c] = await db.select({
    onlyup: contas.saldoOnlyupCents, ggpix: contas.saldoGgpixCents, asaas: contas.saldoAsaasCents,
  }).from(contas).where(eq(contas.userId, userId));
  return { onlyup: c?.onlyup ?? 0, ggpix: c?.ggpix ?? 0, asaas: c?.asaas ?? 0 };
}
```

Helper interno pra resolver a coluna certa (substitui os 4 ternários binários espalhados no arquivo):

```ts
const WALLET_BALANCE_COLUMN = {
  onlyup: contas.saldoOnlyupCents,
  ggpix: contas.saldoGgpixCents,
  asaas: contas.saldoAsaasCents,
} as const;
```

Em `creditCashIn`, trocar o bloco:

```ts
        ...(args.provider === 'onlyup'
          ? { saldoOnlyupCents: sql`${contas.saldoOnlyupCents} + ${liquido}` }
          : { saldoGgpixCents: sql`${contas.saldoGgpixCents} + ${liquido}` }),
```

por:

```ts
        ...(args.provider === 'onlyup'
          ? { saldoOnlyupCents: sql`${contas.saldoOnlyupCents} + ${liquido}` }
          : args.provider === 'ggpix'
            ? { saldoGgpixCents: sql`${contas.saldoGgpixCents} + ${liquido}` }
            : { saldoAsaasCents: sql`${contas.saldoAsaasCents} + ${liquido}` }),
```

Em `debitCashOut`, trocar `walletFilter`:

```ts
    const walletFilter =
      args.provider === 'onlyup' ? gte(contas.saldoOnlyupCents, total)
      : args.provider === 'ggpix' ? gte(contas.saldoGgpixCents, total)
      : gte(contas.saldoAsaasCents, total);
```

e o bloco de update análogo ao de `creditCashIn` (mesmo padrão 3-way acima, com `dsql` no lugar de `sql` e `- total` no lugar de `+ liquido`).

Em `reverseCashOut`, trocar:

```ts
        ...(t.provider === 'ggpix'
          ? { saldoGgpixCents: dsql`${contas.saldoGgpixCents} + ${total}` }
          : { saldoOnlyupCents: dsql`${contas.saldoOnlyupCents} + ${total}` }),
```

por:

```ts
        ...(t.provider === 'ggpix'
          ? { saldoGgpixCents: dsql`${contas.saldoGgpixCents} + ${total}` }
          : t.provider === 'asaas'
            ? { saldoAsaasCents: dsql`${contas.saldoAsaasCents} + ${total}` }
            : { saldoOnlyupCents: dsql`${contas.saldoOnlyupCents} + ${total}` }),
```

> `t.provider` vem de `transacoes.provider` (coluna `text`, não tipada como `WalletId` no schema) — confirmar que o valor gravado em `creditCashIn`/`debitCashOut` (`args.provider`) já é sempre um `WalletId` válido (é, via `CreditCashInArgs.provider: Wallet`), então o `t.provider === 'asaas'` runtime check é seguro mesmo sem tipagem estrita na leitura.

- [ ] **Step 6: Rodar e ver passar**

Run: `npx vitest run src/services/ledger.test.ts`
Expected: PASS (todos, incluindo os 4 novos + os pré-existentes de onlyup/ggpix intactos — nenhuma regressão nos ternários antigos)

- [ ] **Step 7: Typecheck + regressão dos 3 call sites afetados**

Run: `npx tsc --noEmit`
Expected: limpo — isso deve resolver os 3 erros que a Task 3 reportou como fora de escopo (`src/services/api-cashout.ts`, `src/services/auto-withdrawal.ts`, `src/services/envio.ts`), já que `Wallet` e `WalletId` agora são o mesmo tipo.

Run: `npx vitest run src/services/api-cashout.test.ts src/services/auto-withdrawal.test.ts src/services/envio.test.ts`
Expected: PASS (regressão — nenhum desses arquivos foi editado nesta task, só o tipo de que dependem)

- [ ] **Step 8: Commit**

```bash
git add src/db/schema/contas.ts migrations/0064_saldo_asaas.sql src/services/ledger.ts src/services/ledger.test.ts
git commit -m "feat(asaas): saldo segregado por carteira (migration 0064) + generaliza ledger.ts pra 3 carteiras"
```

---

### Task 4: Cliente HTTP Asaas + módulo de customers (real)

**Files:**
- Create: `src/lib/payments/asaas/http.ts`
- Create: `src/lib/payments/asaas/customers.ts`
- Test: `src/lib/payments/asaas/customers.test.ts`

**Interfaces:**
- Produces:
  - `interface AsaasHttpConfig { baseUrl: string; apiKey: string; fetchImpl?: typeof fetch }`
  - `createAsaasHttp(cfg): { get(path: string): Promise<Record<string, unknown>>; post(path: string, body: unknown): Promise<Record<string, unknown>> }` — lança `Error` com mensagem `asaas: <METHOD> <path> falhou (<status>): <primeira description dos errors>` em não-2xx
  - `interface AsaasPayer { name: string; cpfCnpj: string; email?: string; phone?: string }`
  - `interface AsaasCustomersClient { create(payer: AsaasPayer, groupName: string, externalReference?: string): Promise<string>; find(filter: { cpfCnpj?: string; groupName?: string; externalReference?: string }): Promise<string | null> }`
  - `createAsaasCustomers(cfg: AsaasHttpConfig): AsaasCustomersClient`

- [ ] **Step 1: Escrever testes que falham** (`src/lib/payments/asaas/customers.test.ts`)

```ts
import { describe, it, expect, vi } from 'vitest';
import { createAsaasCustomers } from './customers';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const CFG = { baseUrl: 'https://api-sandbox.asaas.com/v3', apiKey: 'test-key' };

describe('asaas customers client', () => {
  it('create envia POST /customers com groupName, notificationDisabled e retorna id', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { id: 'cus_123' }));
    const client = createAsaasCustomers({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });

    const id = await client.create(
      { name: 'Fulano', cpfCnpj: '12345678909', email: 'f@x.com', phone: '47999999999' },
      'rmontoya',
      'ext-1',
    );

    expect(id).toBe('cus_123');
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe('https://api-sandbox.asaas.com/v3/customers');
    expect(init.method).toBe('POST');
    expect(init.headers['access_token']).toBe('test-key');
    const body = JSON.parse(init.body);
    expect(body).toEqual({
      name: 'Fulano',
      cpfCnpj: '12345678909',
      email: 'f@x.com',
      mobilePhone: '47999999999',
      groupName: 'rmontoya',
      externalReference: 'ext-1',
      notificationDisabled: true,
    });
  });

  it('create omite campos opcionais ausentes', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { id: 'cus_9' }));
    const client = createAsaasCustomers({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await client.create({ name: 'Fulano', cpfCnpj: '12345678909' }, 'ClienteLaranjaPay');
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body).not.toHaveProperty('email');
    expect(body).not.toHaveProperty('mobilePhone');
    expect(body).not.toHaveProperty('externalReference');
  });

  it('find retorna primeiro customer não-deletado', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        data: [
          { id: 'cus_del', deleted: true },
          { id: 'cus_ok', deleted: false },
        ],
      }),
    );
    const client = createAsaasCustomers({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const id = await client.find({ cpfCnpj: '12345678909', groupName: 'rmontoya' });
    expect(id).toBe('cus_ok');
    const url = String(fetchImpl.mock.calls[0][0]);
    expect(url).toContain('/customers?');
    expect(url).toContain('cpfCnpj=12345678909');
    expect(url).toContain('groupName=rmontoya');
  });

  it('find retorna null quando lista vazia', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { data: [] }));
    const client = createAsaasCustomers({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(await client.find({ externalReference: 'user-1' })).toBeNull();
  });

  it('erro da Asaas vira Error com a description', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(400, { errors: [{ code: 'invalid_cpfCnpj', description: 'CPF inválido.' }] }),
    );
    const client = createAsaasCustomers({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.create({ name: 'X', cpfCnpj: '1' }, 'g')).rejects.toThrow(/CPF inválido/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/payments/asaas/customers.test.ts`
Expected: FAIL — módulo `./customers` não existe

- [ ] **Step 3: Implementar `src/lib/payments/asaas/http.ts`**

```ts
/**
 * HTTP mínimo da Asaas: header access_token, JSON, tradução de erro.
 * Asaas não tem whitelist de IP — egress direto, sem proxy (diferente de GGPix/OnlyUp).
 */
export interface AsaasHttpConfig {
  baseUrl: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
}

interface AsaasErrorBody {
  errors?: Array<{ code?: string; description?: string }>;
}

function firstErrorDescription(text: string): string {
  try {
    const parsed = JSON.parse(text) as AsaasErrorBody;
    const d = parsed.errors?.[0]?.description;
    if (d) return d;
  } catch {
    /* corpo não-JSON: cai no truncado */
  }
  return text.slice(0, 300);
}

export function createAsaasHttp(cfg: AsaasHttpConfig) {
  const doFetch = cfg.fetchImpl ?? fetch;
  const headers = { access_token: cfg.apiKey, 'content-type': 'application/json' };

  async function run(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Record<string, unknown>> {
    const res = await doFetch(`${cfg.baseUrl}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    if (res.status < 200 || res.status >= 300) {
      // NUNCA logar a apiKey. Corpo truncado é seguro (Asaas não ecoa a chave).
      console.error('[asaas] request falhou', { method, path, status: res.status, body: text.slice(0, 300) });
      throw new Error(`asaas: ${method} ${path} falhou (${res.status}): ${firstErrorDescription(text)}`);
    }
    return (text ? JSON.parse(text) : {}) as Record<string, unknown>;
  }

  return {
    get: (path: string) => run('GET', path),
    post: (path: string, body: unknown) => run('POST', path, body),
  };
}

export type AsaasHttp = ReturnType<typeof createAsaasHttp>;
```

- [ ] **Step 4: Implementar `src/lib/payments/asaas/customers.ts`**

```ts
import { createAsaasHttp, type AsaasHttpConfig } from './http';

export interface AsaasPayer {
  name: string;
  /** Normalizado: só dígitos (11 ou 14). */
  cpfCnpj: string;
  email?: string;
  phone?: string;
}

export interface AsaasCustomersClient {
  /** POST /customers. Retorna o id (cus_...). Sempre notificationDisabled: quem fala com o pagador é o LaranjaPay. */
  create(payer: AsaasPayer, groupName: string, externalReference?: string): Promise<string>;
  /** GET /customers com filtros. Primeiro resultado não-deletado ou null. */
  find(filter: { cpfCnpj?: string; groupName?: string; externalReference?: string }): Promise<string | null>;
}

export function createAsaasCustomers(cfg: AsaasHttpConfig): AsaasCustomersClient {
  const http = createAsaasHttp(cfg);
  return {
    async create(payer, groupName, externalReference) {
      const json = await http.post('/customers', {
        name: payer.name,
        cpfCnpj: payer.cpfCnpj,
        ...(payer.email ? { email: payer.email } : {}),
        ...(payer.phone ? { mobilePhone: payer.phone } : {}),
        groupName,
        ...(externalReference ? { externalReference } : {}),
        notificationDisabled: true,
      });
      const id = String(json.id ?? '');
      if (!id) throw new Error('asaas: POST /customers sem id na resposta');
      return id;
    },

    async find(filter) {
      const params = new URLSearchParams({ limit: '10' });
      if (filter.cpfCnpj) params.set('cpfCnpj', filter.cpfCnpj);
      if (filter.groupName) params.set('groupName', filter.groupName);
      if (filter.externalReference) params.set('externalReference', filter.externalReference);
      const json = await http.get(`/customers?${params.toString()}`);
      const data = Array.isArray(json.data) ? (json.data as Array<Record<string, unknown>>) : [];
      const hit = data.find((c) => !c.deleted);
      return hit ? String(hit.id) : null;
    },
  };
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run src/lib/payments/asaas/customers.test.ts`
Expected: PASS (5 testes)

- [ ] **Step 6: Commit**

```bash
git add src/lib/payments/asaas
git commit -m "feat(asaas): cliente http + módulo de customers"
```

---

### Task 5: Adapter Asaas real (PixProvider)

**Files:**
- Create: `src/lib/payments/asaas/real.ts`
- Test: `src/lib/payments/asaas/real.test.ts`

**Interfaces:**
- Consumes: `createAsaasHttp` (Task 4), tipos da porta (Task 3).
- Produces: `createRealAsaas(cfg: RealAsaasConfig): PixProvider` com `RealAsaasConfig = { baseUrl: string; apiKey: string; fetchImpl?: typeof fetch }`.

Mapeamentos (spec §6.2):
- `cashIn`: `POST /payments` `{ customer, billingType: 'PIX', value: reais, dueDate: 'YYYY-MM-DD' (hoje UTC), description, externalReference: externalId }` → `GET /payments/{id}/pixQrCode` → `{ providerRef: payment.id, copyPaste: qr.payload, gatewayFeeCents: null }`. `input.asaasCustomerId` ausente → lança `Error('asaas: cashIn requer asaasCustomerId')`.
- `cashOut`: `POST /transfers` `{ operationType: 'PIX', pixAddressKey, pixAddressKeyType, value: reais, description?, externalReference: externalId }` → `{ providerRef: transfer.id, status: mapeado }`.
- `getBalance`: `GET /finance/balance` → `{ availableCents: Math.round(balance * 100) }`.
- `decode`: `POST /pix/qrCodes/decode` `{ payload }`.
- `getTransaction`: prefixo `pay_` → `GET /payments/{id}`; `tra_` → `GET /transfers/{id}`.
- Status Asaas → `TxStatus`: `RECEIVED|CONFIRMED|RECEIVED_IN_CASH|DONE → 'paid'`; `FAILED → 'failed'`; `CANCELLED|REFUNDED → 'canceled'`; resto → `'pending'`.
- `PixKeyType` porta → Asaas `pixAddressKeyType`: `CPF→CPF, CNPJ→CNPJ, EMAIL→EMAIL, PHONE→PHONE, EVP→EVP`. `COPIAECOLA` não é chave — lançar `Error('asaas: cashOut por copia-e-cola não suportado; use decode + chave')` (paridade: conferir o que onlyup/real.ts faz com COPIAECOLA e replicar a semântica).

- [ ] **Step 1: Escrever testes que falham** (`src/lib/payments/asaas/real.test.ts`)

```ts
import { describe, it, expect, vi } from 'vitest';
import { createRealAsaas } from './real';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const CFG = { baseUrl: 'https://api-sandbox.asaas.com/v3', apiKey: 'k' };

describe('asaas adapter (real)', () => {
  it('cashIn cria payment e busca pixQrCode (2 chamadas)', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { id: 'pay_1', status: 'PENDING' }))
      .mockResolvedValueOnce(jsonResponse(200, { payload: '00020126copiaecola', encodedImage: 'b64' }));
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });

    const r = await asaas.cashIn({
      amountCents: 12345,
      externalId: 'cob-1',
      description: 'Cobrança LaranjaPay',
      payer: { name: 'ignorado', document: '0' },
      asaasCustomerId: 'cus_1',
    });

    expect(r).toEqual({ providerRef: 'pay_1', copyPaste: '00020126copiaecola', gatewayFeeCents: null });
    const createBody = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(createBody.customer).toBe('cus_1');
    expect(createBody.billingType).toBe('PIX');
    expect(createBody.value).toBe(123.45);
    expect(createBody.externalReference).toBe('cob-1');
    expect(createBody.dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(String(fetchImpl.mock.calls[1][0])).toContain('/payments/pay_1/pixQrCode');
  });

  it('cashIn sem asaasCustomerId lança', async () => {
    const asaas = createRealAsaas({ ...CFG, fetchImpl: vi.fn() as unknown as typeof fetch });
    await expect(
      asaas.cashIn({ amountCents: 100, externalId: 'x', description: 'd', payer: { name: 'a', document: 'b' } }),
    ).rejects.toThrow(/asaasCustomerId/);
  });

  it('cashOut cria transfer PIX', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(jsonResponse(200, { id: 'tra_1', status: 'PENDING' }));
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await asaas.cashOut({
      amountCents: 5000,
      externalId: 'tx-1',
      pixKey: 'f@x.com',
      pixKeyType: 'EMAIL',
    });
    expect(r).toEqual({ providerRef: 'tra_1', status: 'pending' });
    const body = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(body).toMatchObject({
      operationType: 'PIX',
      pixAddressKey: 'f@x.com',
      pixAddressKeyType: 'EMAIL',
      value: 50,
      externalReference: 'tx-1',
    });
  });

  it('cashOut COPIAECOLA lança não suportado', async () => {
    const asaas = createRealAsaas({ ...CFG, fetchImpl: vi.fn() as unknown as typeof fetch });
    await expect(
      asaas.cashOut({ amountCents: 100, externalId: 'x', pixKey: '000201...', pixKeyType: 'COPIAECOLA' }),
    ).rejects.toThrow(/copia-e-cola/);
  });

  it('getBalance converte reais para centavos', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(jsonResponse(200, { balance: 1234.56 }));
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(await asaas.getBalance()).toEqual({ availableCents: 123456 });
  });

  it('decode mapeia campos', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      jsonResponse(200, { payment: { name: 'Loja X', city: 'SAO PAULO', value: 10.5, pixKey: 'k@x.com' } }),
    );
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const d = await asaas.decode('000201...');
    expect(d.beneficiaryName).toBe('Loja X');
    expect(d.amountCents).toBe(1050);
  });

  it('getTransaction por prefixo: pay_ consulta /payments, tra_ consulta /transfers', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(200, { id: 'pay_1', status: 'RECEIVED', value: 10, netValue: 9.5 }))
      .mockResolvedValueOnce(jsonResponse(200, { id: 'tra_1', status: 'DONE', value: 20 }));
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });

    const pIn = await asaas.getTransaction('pay_1');
    expect(pIn.type).toBe('PIX_IN');
    expect(pIn.status).toBe('paid');
    expect(pIn.amountCents).toBe(1000);
    expect(pIn.netAmountCents).toBe(950);

    const pOut = await asaas.getTransaction('tra_1');
    expect(pOut.type).toBe('PIX_OUT');
    expect(pOut.status).toBe('paid');
    expect(String(fetchImpl.mock.calls[1][0])).toContain('/transfers/tra_1');
  });

  it('erro Asaas em cashIn propaga com description legível', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(
      jsonResponse(400, { errors: [{ code: 'invalid_customer', description: 'Cliente inválido.' }] }),
    );
    const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(
      asaas.cashIn({
        amountCents: 100, externalId: 'x', description: 'd',
        payer: { name: 'a', document: 'b' }, asaasCustomerId: 'cus_bad',
      }),
    ).rejects.toThrow(/Cliente inválido/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/payments/asaas/real.test.ts`
Expected: FAIL — `./real` não existe

- [ ] **Step 3: Implementar `src/lib/payments/asaas/real.ts`**

```ts
import type {
  BalanceResult,
  CashInInput,
  CashInResult,
  CashOutInput,
  CashOutResult,
  DecodeResult,
  PixProvider,
  ProviderTx,
  TxStatus,
} from '../types';
import { createAsaasHttp, type AsaasHttpConfig } from './http';

export type RealAsaasConfig = AsaasHttpConfig;

/** Status Asaas (payments e transfers) → TxStatus da porta. */
function mapStatus(raw: unknown): TxStatus {
  switch (String(raw).toUpperCase()) {
    case 'RECEIVED':
    case 'CONFIRMED':
    case 'RECEIVED_IN_CASH':
    case 'DONE':
      return 'paid';
    case 'FAILED':
      return 'failed';
    case 'CANCELLED':
    case 'REFUNDED':
      return 'canceled';
    default:
      return 'pending';
  }
}

function toCents(reais: unknown): number {
  return Math.round(Number(reais ?? 0) * 100);
}

function toReais(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

/** Data de hoje (UTC) em YYYY-MM-DD — dueDate mínimo aceito pela Asaas. */
function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createRealAsaas(cfg: RealAsaasConfig): PixProvider {
  const http = createAsaasHttp(cfg);

  return {
    providerName: 'asaas',

    async cashIn(input: CashInInput): Promise<CashInResult> {
      if (!input.asaasCustomerId) {
        throw new Error('asaas: cashIn requer asaasCustomerId (resolver customer antes do adapter)');
      }
      const payment = await http.post('/payments', {
        customer: input.asaasCustomerId,
        billingType: 'PIX',
        value: toReais(input.amountCents),
        dueDate: todayISO(),
        description: input.description,
        externalReference: input.externalId,
      });
      const providerRef = String(payment.id ?? '');
      if (!providerRef) throw new Error('asaas: POST /payments sem id na resposta');

      const qr = await http.get(`/payments/${encodeURIComponent(providerRef)}/pixQrCode`);
      const copyPaste = String(qr.payload ?? '');
      if (!copyPaste) throw new Error('asaas: pixQrCode sem payload');

      // Asaas não retorna a taxa do gateway na criação; netValue chega no webhook.
      return { providerRef, copyPaste, gatewayFeeCents: null };
    },

    async cashOut(input: CashOutInput): Promise<CashOutResult> {
      if (input.pixKeyType === 'COPIAECOLA') {
        throw new Error('asaas: cashOut por copia-e-cola não suportado; use decode + chave');
      }
      const transfer = await http.post('/transfers', {
        operationType: 'PIX',
        pixAddressKey: input.pixKey,
        pixAddressKeyType: input.pixKeyType,
        value: toReais(input.amountCents),
        externalReference: input.externalId,
        ...(input.description ? { description: input.description } : {}),
      });
      const providerRef = String(transfer.id ?? '');
      const status = mapStatus(transfer.status);
      if (status === 'failed') {
        return { providerRef, status, failureReason: transfer.failReason ? String(transfer.failReason) : undefined };
      }
      return { providerRef, status };
    },

    async getBalance(): Promise<BalanceResult> {
      const json = await http.get('/finance/balance');
      return { availableCents: toCents(json.balance) };
    },

    async decode(copyPaste: string): Promise<DecodeResult> {
      const json = await http.post('/pix/qrCodes/decode', { payload: copyPaste });
      // Resposta traz os dados do recebedor em `payment` (conferir na sandbox; se vier
      // achatado na raiz, o fallback `json` cobre).
      const p = (json.payment ?? json) as Record<string, unknown>;
      return {
        beneficiaryName: String(p.name ?? p.beneficiaryName ?? ''),
        city: p.city != null ? String(p.city) : null,
        amountCents: p.value != null ? toCents(p.value) : null,
        pixKey: p.pixKey != null ? String(p.pixKey) : null,
        institution: p.bankName != null ? String(p.bankName) : null,
      };
    },

    async getTransaction(providerRef: string): Promise<ProviderTx> {
      const isTransfer = providerRef.startsWith('tra_');
      const json = await http.get(
        isTransfer
          ? `/transfers/${encodeURIComponent(providerRef)}`
          : `/payments/${encodeURIComponent(providerRef)}`,
      );
      return {
        providerRef: String(json.id ?? providerRef),
        type: isTransfer ? 'PIX_OUT' : 'PIX_IN',
        status: mapStatus(json.status),
        amountCents: toCents(json.value),
        gatewayFeeCents: null,
        netAmountCents: json.netValue != null ? toCents(json.netValue) : null,
        endToEndId: json.endToEndIdentifier != null ? String(json.endToEndIdentifier) : null,
        paidAt: json.paymentDate != null ? String(json.paymentDate) : null,
        counterparty: null,
      };
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/lib/payments/asaas/real.test.ts`
Expected: PASS (8 testes)

- [ ] **Step 5: Commit**

```bash
git add src/lib/payments/asaas
git commit -m "feat(asaas): adapter PixProvider real"
```

---

### Task 6: Mock do adapter + instance.ts (buildAsaas)

**Files:**
- Create: `src/lib/payments/asaas/mock.ts`
- Modify: `src/lib/payments/instance.ts`
- Test: typecheck + teste manual de import (sem teste novo de arquivo — mock é coberto pelos testes de serviço nas tasks seguintes)

**Interfaces:**
- Produces:
  - `createMockAsaas(): PixProvider` — determinístico, sem rede (padrão `ggpix/mock.ts`)
  - `export const asaas: PixProvider` em `instance.ts`
  - `getPixProvider('asaas')` retorna o `asaas`
  - `getAsaasCustomers(): AsaasCustomersClient` em `instance.ts` — real com `ASAAS_API_KEY`, senão mock in-memory

- [ ] **Step 1: Criar `src/lib/payments/asaas/mock.ts`**

```ts
import type { PixProvider } from '../types';
import type { AsaasCustomersClient, AsaasPayer } from './customers';

/** Mock determinístico do adapter Asaas. Sem rede. Usado quando ASAAS_API_KEY não está definido. */
export function createMockAsaas(): PixProvider {
  let seq = 0;
  return {
    providerName: 'asaas',
    async cashIn(input) {
      seq += 1;
      return {
        providerRef: `pay_mock${seq}`,
        copyPaste: `00020126asaas...${input.externalId}`,
        gatewayFeeCents: null,
      };
    },
    async cashOut() {
      seq += 1;
      return { providerRef: `tra_mock${seq}`, status: 'pending' };
    },
    async getBalance() {
      return { availableCents: 1_000_000 };
    },
    async decode() {
      return {
        beneficiaryName: 'Mock Asaas Beneficiário',
        city: 'SAO PAULO',
        amountCents: null,
        pixKey: 'mock@asaas.com',
        institution: 'Asaas Mock',
      };
    },
    async getTransaction(providerRef) {
      return {
        providerRef,
        type: providerRef.startsWith('tra_') ? 'PIX_OUT' : 'PIX_IN',
        status: 'pending',
        amountCents: 10_000,
        gatewayFeeCents: null,
        netAmountCents: null,
        endToEndId: null,
        paidAt: null,
        counterparty: null,
      };
    },
  };
}

/** Mock in-memory do client de customers: dedupe por (groupName, cpfCnpj), igual ao real. */
export function createMockAsaasCustomers(): AsaasCustomersClient {
  let seq = 0;
  const byKey = new Map<string, string>();
  const byExtRef = new Map<string, string>();
  return {
    async create(payer: AsaasPayer, groupName: string, externalReference?: string) {
      seq += 1;
      const id = `cus_mock${seq}`;
      byKey.set(`${groupName}:${payer.cpfCnpj}`, id);
      if (externalReference) byExtRef.set(externalReference, id);
      return id;
    },
    async find(filter) {
      if (filter.externalReference) return byExtRef.get(filter.externalReference) ?? null;
      if (filter.cpfCnpj) return byKey.get(`${filter.groupName ?? ''}:${filter.cpfCnpj}`) ?? null;
      return null;
    },
  };
}
```

- [ ] **Step 2: Editar `src/lib/payments/instance.ts`**

Adicionar imports e o builder (depois de `buildOnlyUp`):

```ts
import { createRealAsaas } from './asaas/real';
import { createMockAsaas, createMockAsaasCustomers } from './asaas/mock';
import { createAsaasCustomers, type AsaasCustomersClient } from './asaas/customers';

const ASAAS_DEFAULT_BASE_URL = 'https://api.asaas.com/v3';

function asaasConfig(): { baseUrl: string; apiKey: string } | null {
  const apiKey = process.env.ASAAS_API_KEY;
  if (!apiKey) return null;
  return { baseUrl: process.env.ASAAS_BASE_URL ?? ASAAS_DEFAULT_BASE_URL, apiKey };
}

function buildAsaas(): PixProvider {
  const cfg = asaasConfig();
  if (!cfg) return createMockAsaas();
  return createRealAsaas(cfg);
}

function buildAsaasCustomers(): AsaasCustomersClient {
  const cfg = asaasConfig();
  if (!cfg) return createMockAsaasCustomers();
  return createAsaasCustomers(cfg);
}

export const asaas: PixProvider = buildAsaas();

/** Client de customers Asaas (real ou mock in-memory). Usado por src/services/asaas-customer.ts. */
export const asaasCustomers: AsaasCustomersClient = buildAsaasCustomers();
```

E trocar a implementação provisória de `getPixProvider` (Task 3) por:

```ts
export function getPixProvider(name: WalletId): PixProvider {
  if (name === 'ggpix') return ggpix;
  if (name === 'asaas') return asaas;
  return onlyup;
}
```

- [ ] **Step 3: Typecheck + regressão rápida**

Run: `npx tsc --noEmit && npx vitest run src/lib/payments`
Expected: tsc limpo; testes de payments PASS (asaas 13, ggpix/onlyup no baseline)

- [ ] **Step 4: Commit**

```bash
git add src/lib/payments
git commit -m "feat(asaas): mock do adapter + wiring no instance.ts"
```

---

### Task 7: Serviço de resolução de customer (`asaas-customer.ts`)

**Files:**
- Create: `src/services/asaas-customer.ts`
- Test: `src/services/asaas-customer.test.ts`

**Interfaces:**
- Consumes: `asaasCustomers` client (Task 6 — mas nos testes SEMPRE injetado, ver assinaturas), tabela `asaasCustomers` (Task 1), `getWalletSettings` (Task 2).
- Produces:
  - `interface AsaasPayerInput { name: string; cpfCnpj: string; email?: string; phone?: string }` (re-export de `AsaasPayer` do adapter)
  - `ensureAsaasCustomer(db: DB, client: AsaasCustomersClient, ownerUserId: string, payer: AsaasPayerInput): Promise<string>`
  - `ensureOwnAsaasCustomer(db: DB, client: AsaasCustomersClient, userId: string): Promise<string>` — Cliente Fixo com backfill lazy; lança `DomainError('...', 'ASAAS_CUSTOMER_UNAVAILABLE')` se não conseguir criar
  - `resolveAsaasCustomerId(db: DB, client: AsaasCustomersClient, ownerUserId: string, payer: AsaasPayerInput | undefined): Promise<string>` — árvore de decisão da spec §7.3 (payer vence; fallback Cliente Fixo; `ASAAS_PAYER_REQUIRED` se Cliente Fixo off e sem payer)
  - `provisionAsaasCustomerOnSignup(db: DB, client: AsaasCustomersClient, user: { id: string; fullName: string | null; cpf: string; email: string }): Promise<void>` — best-effort, nunca lança
  - Constante `ASAAS_FIXED_GROUP = 'ClienteLaranjaPay'`

O client é parâmetro (injeção) pra testabilidade — os call sites de produção passam `asaasCustomers` do instance.ts.

- [ ] **Step 1: Escrever testes que falham** (`src/services/asaas-customer.test.ts`)

```ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { users, asaasCustomers as asaasCustomersTable } from '@/db/schema';
import { setWalletSettings } from './platform-settings';
import {
  ensureAsaasCustomer,
  ensureOwnAsaasCustomer,
  resolveAsaasCustomerId,
  provisionAsaasCustomerOnSignup,
} from './asaas-customer';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';

async function criarUsuario(overrides: Partial<typeof users.$inferInsert> = {}) {
  const [u] = await testDb
    .insert(users)
    .values({
      email: `u${Math.random().toString(36).slice(2)}@x.com`,
      cpf: String(Math.floor(Math.random() * 1e11)).padStart(11, '0'),
      passwordHash: 'x',
      username: `user${Math.random().toString(36).slice(2, 8)}`,
      fullName: 'Usuário Teste',
      ...overrides,
    })
    .returning();
  return u;
}

function fakeClient(): AsaasCustomersClient & { create: ReturnType<typeof vi.fn>; find: ReturnType<typeof vi.fn> } {
  return {
    create: vi.fn().mockResolvedValue('cus_created'),
    find: vi.fn().mockResolvedValue(null),
  };
}

const PAYER = { name: 'Fulano Pagador', cpfCnpj: '12345678909', email: 'f@x.com' };

describe('ensureAsaasCustomer', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('cache hit: retorna sem chamar a Asaas', async () => {
    const u = await criarUsuario();
    await testDb.insert(asaasCustomersTable).values({
      ownerUserId: u.id, cpfCnpj: '12345678909', asaasCustomerId: 'cus_cached', name: 'Fulano',
    });
    const client = fakeClient();
    expect(await ensureAsaasCustomer(testDb, client, u.id, PAYER)).toBe('cus_cached');
    expect(client.find).not.toHaveBeenCalled();
    expect(client.create).not.toHaveBeenCalled();
  });

  it('cache miss + achou na Asaas: grava cache e retorna', async () => {
    const u = await criarUsuario({ username: 'rmontoya' });
    const client = fakeClient();
    client.find.mockResolvedValue('cus_remote');
    expect(await ensureAsaasCustomer(testDb, client, u.id, PAYER)).toBe('cus_remote');
    expect(client.find).toHaveBeenCalledWith({ cpfCnpj: '12345678909', groupName: 'rmontoya' });
    expect(client.create).not.toHaveBeenCalled();
    const [row] = await testDb.select().from(asaasCustomersTable).where(eq(asaasCustomersTable.ownerUserId, u.id));
    expect(row.asaasCustomerId).toBe('cus_remote');
  });

  it('cache miss + não existe: cria no grupo do username e grava cache', async () => {
    const u = await criarUsuario({ username: 'rmontoya' });
    const client = fakeClient();
    expect(await ensureAsaasCustomer(testDb, client, u.id, PAYER)).toBe('cus_created');
    expect(client.create).toHaveBeenCalledWith(PAYER, 'rmontoya', undefined);
  });

  it('username null usa grupo fallback user-<8 primeiros do id>', async () => {
    const u = await criarUsuario({ username: null });
    const client = fakeClient();
    await ensureAsaasCustomer(testDb, client, u.id, PAYER);
    expect(client.create).toHaveBeenCalledWith(PAYER, `user-${u.id.slice(0, 8)}`, undefined);
  });

  it('cpfCnpj é normalizado (pontuação removida) antes do cache e da Asaas', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    await ensureAsaasCustomer(testDb, client, u.id, { ...PAYER, cpfCnpj: '123.456.789-09' });
    const [row] = await testDb.select().from(asaasCustomersTable).where(eq(asaasCustomersTable.ownerUserId, u.id));
    expect(row.cpfCnpj).toBe('12345678909');
  });

  it('corrida: segundo insert conflitante não explode e converge pro mesmo id', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    // simula corrida: duas execuções em sequência com cache vazio na primeira leitura
    const [a, b] = await Promise.all([
      ensureAsaasCustomer(testDb, client, u.id, PAYER),
      ensureAsaasCustomer(testDb, client, u.id, PAYER),
    ]);
    // ambas retornam um id válido e o cache tem UMA linha
    expect(a).toBeTruthy();
    expect(b).toBeTruthy();
    const rows = await testDb.select().from(asaasCustomersTable).where(eq(asaasCustomersTable.ownerUserId, u.id));
    expect(rows).toHaveLength(1);
  });
});

describe('ensureOwnAsaasCustomer (Cliente Fixo)', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('retorna direto quando users.asaas_customer_id já existe', async () => {
    const u = await criarUsuario({ asaasCustomerId: 'cus_own' });
    const client = fakeClient();
    expect(await ensureOwnAsaasCustomer(testDb, client, u.id)).toBe('cus_own');
    expect(client.find).not.toHaveBeenCalled();
  });

  it('backfill lazy: busca por externalReference, senão cria no grupo ClienteLaranjaPay e grava coluna', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    expect(await ensureOwnAsaasCustomer(testDb, client, u.id)).toBe('cus_created');
    expect(client.find).toHaveBeenCalledWith({ externalReference: u.id });
    expect(client.create).toHaveBeenCalledWith(
      { name: 'Usuário Teste', cpfCnpj: u.cpf, email: u.email },
      'ClienteLaranjaPay',
      u.id,
    );
    const [row] = await testDb.select({ id: users.asaasCustomerId }).from(users).where(eq(users.id, u.id));
    expect(row.id).toBe('cus_created');
  });
});

describe('resolveAsaasCustomerId (árvore de decisão)', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('payer informado vence mesmo com Cliente Fixo on', async () => {
    const u = await criarUsuario({ asaasCustomerId: 'cus_own' });
    const client = fakeClient();
    expect(await resolveAsaasCustomerId(testDb, client, u.id, PAYER)).toBe('cus_created');
  });

  it('sem payer + Cliente Fixo on (default): usa customer próprio', async () => {
    const u = await criarUsuario({ asaasCustomerId: 'cus_own' });
    const client = fakeClient();
    expect(await resolveAsaasCustomerId(testDb, client, u.id, undefined)).toBe('cus_own');
  });

  it('sem payer + Cliente Fixo off: ASAAS_PAYER_REQUIRED', async () => {
    const u = await criarUsuario();
    await setWalletSettings(testDb, { asaasClienteFixoEnabled: false });
    const client = fakeClient();
    await expect(resolveAsaasCustomerId(testDb, client, u.id, undefined)).rejects.toMatchObject({
      code: 'ASAAS_PAYER_REQUIRED',
    });
  });
});

describe('provisionAsaasCustomerOnSignup', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('cria customer no grupo fixo e grava a coluna', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    await provisionAsaasCustomerOnSignup(testDb, client, u);
    const [row] = await testDb.select({ id: users.asaasCustomerId }).from(users).where(eq(users.id, u.id));
    expect(row.id).toBe('cus_created');
  });

  it('falha da Asaas não propaga (best-effort)', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    client.create.mockRejectedValue(new Error('asaas fora do ar'));
    client.find.mockRejectedValue(new Error('asaas fora do ar'));
    await expect(provisionAsaasCustomerOnSignup(testDb, client, u)).resolves.toBeUndefined();
    const [row] = await testDb.select({ id: users.asaasCustomerId }).from(users).where(eq(users.id, u.id));
    expect(row.id).toBeNull();
  });
});
```

> Conferir o insert de usuário de teste: se `src/test/db.ts` (ou algum helper de factory existente, grep `criarUsuario\|createUser` nos testes) já tem factory, usar a do repo em vez da local acima.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/asaas-customer.test.ts`
Expected: FAIL — módulo `./asaas-customer` não existe

- [ ] **Step 3: Implementar `src/services/asaas-customer.ts`**

```ts
import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { asaasCustomers as asaasCustomersTable, users } from '@/db/schema';
import type { AsaasCustomersClient, AsaasPayer } from '@/lib/payments/asaas/customers';
import { getWalletSettings } from '@/services/platform-settings';
import { DomainError, NotFoundError } from '@/lib/errors';

export type AsaasPayerInput = AsaasPayer;

/** Grupo Asaas dos customers "Cliente Fixo" (o próprio usuário LaranjaPay). */
export const ASAAS_FIXED_GROUP = 'ClienteLaranjaPay';

function normalizeDoc(raw: string): string {
  return raw.replace(/\D/g, '');
}

async function getOwner(db: DB, userId: string) {
  const [u] = await db
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      cpf: users.cpf,
      email: users.email,
      asaasCustomerId: users.asaasCustomerId,
    })
    .from(users)
    .where(eq(users.id, userId));
  if (!u) throw new NotFoundError('usuário não encontrado');
  return u;
}

function groupNameFor(owner: { id: string; username: string | null }): string {
  return owner.username ?? `user-${owner.id.slice(0, 8)}`;
}

/** Grava no cache; corrida com outra execução é resolvida com ON CONFLICT DO NOTHING + re-select. */
async function cacheCustomer(
  db: DB,
  ownerUserId: string,
  payer: AsaasPayerInput,
  cpfCnpj: string,
  asaasCustomerId: string,
): Promise<string> {
  await db
    .insert(asaasCustomersTable)
    .values({ ownerUserId, cpfCnpj, asaasCustomerId, name: payer.name, email: payer.email ?? null })
    .onConflictDoNothing();
  const [row] = await db
    .select({ id: asaasCustomersTable.asaasCustomerId })
    .from(asaasCustomersTable)
    .where(and(eq(asaasCustomersTable.ownerUserId, ownerUserId), eq(asaasCustomersTable.cpfCnpj, cpfCnpj)));
  return row?.id ?? asaasCustomerId;
}

/**
 * Resolve o customer Asaas de um pagador (spec §7.1 — abordagem A):
 * cache local → busca na Asaas por (cpfCnpj, grupo) → cria. Nunca duplica no cache.
 */
export async function ensureAsaasCustomer(
  db: DB,
  client: AsaasCustomersClient,
  ownerUserId: string,
  payer: AsaasPayerInput,
): Promise<string> {
  const cpfCnpj = normalizeDoc(payer.cpfCnpj);

  const [cached] = await db
    .select({ id: asaasCustomersTable.asaasCustomerId })
    .from(asaasCustomersTable)
    .where(and(eq(asaasCustomersTable.ownerUserId, ownerUserId), eq(asaasCustomersTable.cpfCnpj, cpfCnpj)));
  if (cached) return cached.id;

  const owner = await getOwner(db, ownerUserId);
  const groupName = groupNameFor(owner);

  const found = await client.find({ cpfCnpj, groupName });
  if (found) return cacheCustomer(db, ownerUserId, payer, cpfCnpj, found);

  const created = await client.create({ ...payer, cpfCnpj }, groupName, undefined);
  return cacheCustomer(db, ownerUserId, payer, cpfCnpj, created);
}

/**
 * Customer do PRÓPRIO usuário (Cliente Fixo). Backfill lazy (spec §7.2): coluna null →
 * busca por externalReference (user.id) → cria no grupo fixo → grava coluna.
 */
export async function ensureOwnAsaasCustomer(
  db: DB,
  client: AsaasCustomersClient,
  userId: string,
): Promise<string> {
  const owner = await getOwner(db, userId);
  if (owner.asaasCustomerId) return owner.asaasCustomerId;

  let customerId: string | null = null;
  try {
    customerId = await client.find({ externalReference: owner.id });
    if (!customerId) {
      customerId = await client.create(
        { name: owner.fullName ?? 'Cliente LaranjaPay', cpfCnpj: owner.cpf, email: owner.email },
        ASAAS_FIXED_GROUP,
        owner.id,
      );
    }
  } catch (err) {
    console.error('[asaas] backfill de customer próprio falhou', { userId, err: String(err) });
    throw new DomainError(
      'Não foi possível preparar sua conta na carteira Asaas. Tente novamente em instantes.',
      'ASAAS_CUSTOMER_UNAVAILABLE',
    );
  }

  await db.update(users).set({ asaasCustomerId: customerId }).where(eq(users.id, userId));
  return customerId;
}

/**
 * Árvore de decisão da cobrança Asaas (spec §7.3): payer informado sempre vence;
 * sem payer, Cliente Fixo (se habilitado); senão ASAAS_PAYER_REQUIRED.
 */
export async function resolveAsaasCustomerId(
  db: DB,
  client: AsaasCustomersClient,
  ownerUserId: string,
  payer: AsaasPayerInput | undefined,
): Promise<string> {
  if (payer) return ensureAsaasCustomer(db, client, ownerUserId, payer);

  const settings = await getWalletSettings(db);
  if (!settings.asaasClienteFixoEnabled) {
    throw new DomainError(
      'Esta carteira exige os dados do pagador: envie name e cpf_cnpj (email e phone opcionais).',
      'ASAAS_PAYER_REQUIRED',
    );
  }
  return ensureOwnAsaasCustomer(db, client, ownerUserId);
}

/**
 * Provisão best-effort no signup (spec §7.2). NUNCA lança: falha vira log e a
 * coluna fica null (backfill lazy resolve depois). Sem ASAAS_API_KEY o client
 * é o mock — cria id fake, inofensivo em dev.
 */
export async function provisionAsaasCustomerOnSignup(
  db: DB,
  client: AsaasCustomersClient,
  user: { id: string; fullName: string | null; cpf: string; email: string },
): Promise<void> {
  try {
    const existing = await client.find({ externalReference: user.id });
    const customerId =
      existing ??
      (await client.create(
        { name: user.fullName ?? 'Cliente LaranjaPay', cpfCnpj: user.cpf, email: user.email },
        ASAAS_FIXED_GROUP,
        user.id,
      ));
    await db.update(users).set({ asaasCustomerId: customerId }).where(eq(users.id, user.id));
  } catch (err) {
    console.error('[asaas] signup customer falhou (segue sem bloquear)', { userId: user.id, err: String(err) });
  }
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/asaas-customer.test.ts`
Expected: PASS (13 testes)

- [ ] **Step 5: Commit**

```bash
git add src/services/asaas-customer.ts src/services/asaas-customer.test.ts
git commit -m "feat(asaas): resolução de customer com cache + Cliente Fixo"
```

---

### Task 7b: Cobertura de teste — isolamento cross-owner + branch de erro

> **Adicionada após revisão do Task 7.** O reviewer achou 2 lacunas de cobertura reais
> (herdadas do brief, não erro do implementer): (1) nenhum teste prova que dois DONOS de
> carteira diferentes com o MESMO CPF de pagador resolvem pra dois customers Asaas
> DIFERENTES (a garantia central do cache ser escopado por `(owner_user_id, cpf_cnpj)` —
> uma falha aqui vazaria dados de pagador entre contas LaranjaPay); (2) `ensureOwnAsaasCustomer`
> tem um branch de erro (`ASAAS_CUSTOMER_UNAVAILABLE`) sem nenhum teste cobrindo.
> Esta task só ADICIONA testes — nenhuma mudança de comportamento em `asaas-customer.ts`.
>
> **Nota sobre a 3ª lacuna do reviewer (corrida signup-vs-backfill):** o reviewer também
> apontou que `ensureOwnAsaasCustomer` e `provisionAsaasCustomerOnSignup` fazem
> check-then-create-then-update sem trava — duas chamadas concorrentes pro mesmo usuário
> novo (ex.: signup + primeira cobrança quase simultâneos) podem criar 2 customers na
> Asaas, com 1 órfão. Decisão do usuário (2026-07-10): **não é bug de dinheiro/segurança**
> (nenhum dos dois ids é usado incorretamente — só um fica persistido e é o único usado
> daí em diante; o órfão nunca é referenciado). Documentado aqui como limitação conhecida
> de baixo risco, não corrigido nesta task — revisitar na revisão final do branch (Task 14)
> se um SLA de zero-duplicação na Asaas se tornar necessário.

**Files:**
- Test: `src/services/asaas-customer.test.ts` (adicionar 2 casos ao arquivo existente — não criar arquivo novo)

**Interfaces:**
- Consumes: `ensureAsaasCustomer`, `ensureOwnAsaasCustomer` (Task 7, `src/services/asaas-customer.ts`) — sem mudança de assinatura.

- [ ] **Step 1: Escrever os 2 testes novos** (adicionar aos describes existentes correspondentes no arquivo — usar a mesma factory `criarUsuario` e o mesmo `fakeClient()` já presentes no arquivo do Task 7)

```ts
describe('ensureAsaasCustomer', () => {
  // ... casos existentes do Task 7 permanecem ...

  it('isolamento cross-owner: mesmo cpf, donos diferentes, cada um com seu próprio customer', async () => {
    const ownerA = await criarUsuario({ username: 'lojaA' });
    const ownerB = await criarUsuario({ username: 'lojaB' });
    const clientA = fakeClient();
    clientA.create.mockResolvedValue('cus_a');
    const clientB = fakeClient();
    clientB.create.mockResolvedValue('cus_b');

    const idA = await ensureAsaasCustomer(testDb, clientA, ownerA.id, PAYER);
    const idB = await ensureAsaasCustomer(testDb, clientB, ownerB.id, PAYER);

    expect(idA).toBe('cus_a');
    expect(idB).toBe('cus_b');
    expect(idA).not.toBe(idB);

    const rows = await testDb.select().from(asaasCustomersTable).where(eq(asaasCustomersTable.cpfCnpj, '12345678909'));
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.ownerUserId).sort()).toEqual([ownerA.id, ownerB.id].sort());
    expect(clientA.create).toHaveBeenCalledWith(PAYER, 'lojaA', undefined);
    expect(clientB.create).toHaveBeenCalledWith(PAYER, 'lojaB', undefined);
  });
});

describe('ensureOwnAsaasCustomer (Cliente Fixo)', () => {
  // ... casos existentes do Task 7 permanecem ...

  it('erro do client (find e create falham) vira ASAAS_CUSTOMER_UNAVAILABLE, não grava coluna', async () => {
    const u = await criarUsuario();
    const client = fakeClient();
    client.find.mockRejectedValue(new Error('asaas fora do ar'));
    client.create.mockRejectedValue(new Error('asaas fora do ar'));

    await expect(ensureOwnAsaasCustomer(testDb, client, u.id)).rejects.toMatchObject({
      code: 'ASAAS_CUSTOMER_UNAVAILABLE',
    });

    const [row] = await testDb.select({ id: users.asaasCustomerId }).from(users).where(eq(users.id, u.id));
    expect(row.id).toBeNull();
  });
});
```

> Adaptar exatamente ao nome real da factory/helpers já usados no arquivo (`criarUsuario`, `fakeClient`, `PAYER`) — não reintroduzir duplicatas se esses helpers já existem no topo do arquivo do Task 7. Se `PAYER.cpfCnpj` no arquivo já for `'12345678909'`, reusar a constante em vez de repetir o literal.

- [ ] **Step 2: Rodar e ver falhar** (ou, no sandbox sem Postgres, documentar a tentativa + tracear manualmente, mesmo padrão das tasks anteriores)

Run: `npx vitest run src/services/asaas-customer.test.ts -t "isolamento cross-owner|ASAAS_CUSTOMER_UNAVAILABLE"`
Expected: se rodar contra DB real, os testes devem passar já com a implementação atual do Task 7 (nenhuma mudança de código é esperada — são testes de comportamento já existente). Se o sandbox não tiver Postgres, tracear manualmente: `ensureAsaasCustomer` filtra por `and(eq(ownerUserId,...), eq(cpfCnpj,...))` (linha ~71 do arquivo) — dois owners diferentes nunca colidem no cache nem no `client.find`/`client.create` (que recebem `groupName` distinto por dono); `ensureOwnAsaasCustomer` propaga qualquer erro do `try/catch` (linhas ~97-112) como `DomainError('...", 'ASAAS_CUSTOMER_UNAVAILABLE')` e nunca chega ao `db.update` seguinte.

- [ ] **Step 3: Rodar suite completa do arquivo**

Run: `npx vitest run src/services/asaas-customer.test.ts`
Expected: PASS (15 testes — 13 do Task 7 + 2 novos), ou mesma limitação de sandbox documentada

- [ ] **Step 4: Commit**

```bash
git add src/services/asaas-customer.test.ts
git commit -m "test(asaas): cobertura de isolamento cross-owner + branch de erro do cliente fixo"
```

---

### Task 8: Hook de signup (provisão do customer próprio)

**Files:**
- Modify: `src/services/auth.ts` (função `register`, ~linha 95, depois do bloco do welcome email)
- Test: `src/services/auth.test.ts` (adicionar 1 caso; ler o arquivo antes pra seguir o setup)

**Interfaces:**
- Consumes: `provisionAsaasCustomerOnSignup` (Task 7), `asaasCustomers` (Task 6).

- [ ] **Step 1: Escrever teste que falha** (adicionar em `src/services/auth.test.ts`, no describe do register)

```ts
it('signup provisiona customer Asaas best-effort (coluna preenchida com mock client)', async () => {
  const user = await register(testDb, {
    email: 'asaas-signup@x.com',
    cpf: '52998224725', // CPF válido de teste
    password: 'senha-forte-123',
    username: 'asaassignup',
    fullName: 'Novo Usuário',
  } as Parameters<typeof register>[1]);
  const [row] = await testDb
    .select({ asaasCustomerId: users.asaasCustomerId })
    .from(users)
    .where(eq(users.id, user.id));
  expect(row.asaasCustomerId).toMatch(/^cus_/);
});
```

> Ajustar o shape do input ao zod real do `register` (ler o schema no topo de `auth.ts` — pode exigir `whatsapp`, `ramoAtuacao` etc.). Copiar de um teste de register existente no arquivo.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/auth.test.ts -t "provisiona customer Asaas"`
Expected: FAIL — `asaasCustomerId` é null

- [ ] **Step 3: Implementar em `src/services/auth.ts`**

No `register`, logo APÓS o bloco try/catch do welcome email (mesmo padrão best-effort, fora da transação):

```ts
  // Customer Asaas do próprio usuário (Cliente Fixo) — best-effort, nunca segura o signup.
  try {
    const { provisionAsaasCustomerOnSignup } = await import('@/services/asaas-customer');
    const { asaasCustomers } = await import('@/lib/payments/instance');
    await provisionAsaasCustomerOnSignup(db, asaasCustomers, {
      id: user.id,
      fullName: user.fullName,
      cpf: user.cpf,
      email: user.email,
    });
  } catch (err) {
    console.error('[signup] provisão de customer Asaas falhou', String(err));
  }
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/auth.test.ts`
Expected: PASS (incluindo os pré-existentes do arquivo)

- [ ] **Step 5: Commit**

```bash
git add src/services/auth.ts src/services/auth.test.ts
git commit -m "feat(asaas): cria customer Cliente Fixo no signup (best-effort)"
```

---

### Task 9: Integração nos serviços de cobrança + toggle enforcement

**Files:**
- Modify: `src/services/cobranca.ts` (`CriarCobrancaInput` + `criarCobranca`)
- Modify: `src/services/api-cashin.ts` (`ApiCashinInput` + `handleApiCashin`)
- Modify: `src/lib/api/cobranca.functions.ts` (zod + `WALLET_MIN_CENTS`)
- Modify: `src/lib/api/envio.functions.ts` (zod + assert)
- Test: `src/services/cobranca.test.ts` e `src/services/api-cashin.test.ts` (adicionar casos)

**Interfaces:**
- Consumes: `resolveAsaasCustomerId` (Task 7), `assertWalletEnabled` (Task 2), `WalletId` (Task 3), `asaas` provider (Task 6).
- Produces:
  - `CriarCobrancaInput.wallet?: WalletId` e `CriarCobrancaInput.asaasPayer?: AsaasPayerInput`
  - `ApiCashinInput.wallet?: WalletId` e `ApiCashinInput.asaasPayer?: AsaasPayerInput`
  - `criarCobranca`/`handleApiCashin` chamam `assertWalletEnabled` sempre e resolvem `asaasCustomerId` quando `wallet === 'asaas'`

- [ ] **Step 1: Escrever testes que falham** (adicionar em `src/services/cobranca.test.ts` — reusar factories/mocks do arquivo; o `pix` fake dos testes existentes vira base)

```ts
describe('criarCobranca com carteira asaas', () => {
  // usar o beforeAll/beforeEach do arquivo; lembrar: truncateAll zera settings,
  // então habilitar asaas explicitamente em cada teste.

  it('carteira desativada → WALLET_DISABLED', async () => {
    const u = await criarUsuario(); // factory do arquivo
    const fakeAsaas = { ...fakePix, providerName: 'asaas' as const };
    await expect(
      criarCobranca(testDb, fakeAsaas, {
        userId: u.id, valorCents: 10_000, postbackUrl: 'https://x.com', wallet: 'asaas',
      }),
    ).rejects.toMatchObject({ code: 'WALLET_DISABLED' });
  });

  it('asaas habilitada + Cliente Fixo: resolve customer próprio e passa asaasCustomerId pro cashIn', async () => {
    const u = await criarUsuario();
    await setWalletSettings(testDb, { asaasEnabled: true });
    await testDb.update(users).set({ asaasCustomerId: 'cus_own' }).where(eq(users.id, u.id));
    const cashInSpy = vi.fn().mockResolvedValue({ providerRef: 'pay_1', copyPaste: 'qr', gatewayFeeCents: null });
    const fakeAsaas = { ...fakePix, providerName: 'asaas' as const, cashIn: cashInSpy };

    const cob = await criarCobranca(testDb, fakeAsaas, {
      userId: u.id, valorCents: 10_000, postbackUrl: 'https://x.com', wallet: 'asaas',
    });

    expect(cob.provider).toBe('asaas');
    expect(cashInSpy).toHaveBeenCalledWith(expect.objectContaining({ asaasCustomerId: 'cus_own' }));
  });

  it('asaas com asaasPayer: cria customer no grupo do usuário e usa o id', async () => {
    const u = await criarUsuario();
    await setWalletSettings(testDb, { asaasEnabled: true });
    const cashInSpy = vi.fn().mockResolvedValue({ providerRef: 'pay_2', copyPaste: 'qr', gatewayFeeCents: null });
    const fakeAsaas = { ...fakePix, providerName: 'asaas' as const, cashIn: cashInSpy };

    await criarCobranca(testDb, fakeAsaas, {
      userId: u.id, valorCents: 10_000, postbackUrl: 'https://x.com', wallet: 'asaas',
      asaasPayer: { name: 'Pagador X', cpfCnpj: '12345678909' },
    });

    expect(cashInSpy).toHaveBeenCalledWith(
      expect.objectContaining({ asaasCustomerId: expect.stringMatching(/^cus_/) }),
    );
  });

  it('onlyup continua passando sem asaasCustomerId (regressão)', async () => {
    const u = await criarUsuario();
    const cashInSpy = vi.fn().mockResolvedValue({ providerRef: 'ou_1', copyPaste: 'qr', gatewayFeeCents: null });
    await criarCobranca(testDb, { ...fakePix, cashIn: cashInSpy }, {
      userId: u.id, valorCents: 10_000, postbackUrl: 'https://x.com',
    });
    expect(cashInSpy).toHaveBeenCalledWith(expect.not.objectContaining({ asaasCustomerId: expect.anything() }));
  });
});
```

> O nome real da factory (`criarUsuario`) e do provider fake (`fakePix`) variam — ler o topo de `src/services/cobranca.test.ts` e usar os existentes. O último expect pode precisar virar checagem manual (`cashInSpy.mock.calls[0][0].asaasCustomerId === undefined`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/cobranca.test.ts -t "asaas"`
Expected: FAIL — `wallet: 'asaas'` não compila / WALLET_DISABLED não lançado

- [ ] **Step 3: Implementar em `src/services/cobranca.ts`**

No `CriarCobrancaInput`, trocar o campo `wallet` e adicionar `asaasPayer`:

```ts
import type { WalletId } from "@/lib/payments/types";
import type { AsaasPayerInput } from "@/services/asaas-customer";

  /** Carteira de recebimento: 'onlyup' (padrão), 'ggpix' ou 'asaas'. */
  wallet?: WalletId;
  /** Só carteira Asaas: pagador informado (vence o Cliente Fixo). Validação de
   *  completude (name+cpfCnpj) é responsabilidade da borda (zod/route). */
  asaasPayer?: AsaasPayerInput;
```

Em `criarCobranca`, logo após `const wallet = input.wallet ?? 'onlyup';`:

```ts
  const { assertWalletEnabled } = await import("@/services/platform-settings");
  await assertWalletEnabled(db, wallet);

  let asaasCustomerId: string | undefined;
  if (wallet === 'asaas') {
    const { resolveAsaasCustomerId } = await import("@/services/asaas-customer");
    const { asaasCustomers } = await import("@/lib/payments/instance");
    asaasCustomerId = await resolveAsaasCustomerId(db, asaasCustomers, input.userId, input.asaasPayer);
  }
```

E no `pix.cashIn({...})` adicionar:

```ts
    ...(asaasCustomerId ? { asaasCustomerId } : {}),
```

> IMPORTANTE: resolver o customer ANTES do `db.insert(cobrancas)` (colocar o bloco acima antes do insert) — se a Asaas falhar, não fica cobrança órfã no banco.

- [ ] **Step 4: Implementar em `src/services/api-cashin.ts`** (mesma receita)

`ApiCashinInput`:

```ts
  /** Carteira usada pro cash-in (fee config + provider). Default: onlyup. */
  wallet?: WalletId;
  /** Só carteira Asaas: pagador informado (vence o Cliente Fixo). */
  asaasPayer?: AsaasPayerInput;
```

Em `handleApiCashin`, após `const wallet = input.wallet ?? "onlyup";`:

```ts
  const { assertWalletEnabled } = await import("@/services/platform-settings");
  await assertWalletEnabled(db, wallet);

  let asaasCustomerId: string | undefined;
  if (wallet === 'asaas') {
    const { resolveAsaasCustomerId } = await import("@/services/asaas-customer");
    const { asaasCustomers } = await import("@/lib/payments/instance");
    asaasCustomerId = await resolveAsaasCustomerId(db, asaasCustomers, input.userId, input.asaasPayer);
  }
```

E no `pix.cashIn({...})`:

```ts
    ...(asaasCustomerId ? { asaasCustomerId } : {}),
```

- [ ] **Step 5: Atualizar bordas da dashboard**

`src/lib/api/cobranca.functions.ts`:
- `WALLET_MIN_CENTS`: `const WALLET_MIN_CENTS: Record<WalletId, number> = { onlyup: <valor atual>, ggpix: <valor atual>, asaas: 500 };` (manter os valores atuais de onlyup/ggpix — ler o arquivo).
- Todos os `z.enum(['onlyup', 'ggpix'])` viram `z.enum(['onlyup', 'ggpix', 'asaas'])`.
- No handler de criação de cobrança, adicionar ao schema zod (payer opcional completo — zod garante completude):

```ts
    asaasPayer: z.object({
      name: z.string().min(1),
      cpfCnpj: z.string().min(11),
      email: z.string().email().optional(),
      phone: z.string().optional(),
    }).optional(),
```

e repassar `asaasPayer: data.asaasPayer` no input do `criarCobranca`.

`src/lib/api/envio.functions.ts`:
- `z.enum(['onlyup', 'ggpix'])` → `z.enum(['onlyup', 'ggpix', 'asaas'])`.
- No handler, antes de chamar o serviço de envio: 

```ts
    const { assertWalletEnabled } = await import('@/services/platform-settings');
    await assertWalletEnabled(getDb(), data.wallet);
```

(Se o serviço de envio subjacente já for receber o assert via criarTransferencia — verificar; o importante é UMA checagem por caminho de criação. Duplicar não quebra, só custa um SELECT.)

- [ ] **Step 6: Rodar testes e typecheck**

Run: `npx tsc --noEmit && npx vitest run src/services/cobranca.test.ts src/services/api-cashin.test.ts src/lib/api/cobranca.functions.test.ts src/lib/api/envio.functions.test.ts`
Expected: tsc limpo; novos testes PASS; pré-existentes destes arquivos PASS. **Atenção**: testes existentes de cobrança podem quebrar com WALLET_DISABLED porque `truncateAll` zera settings — mas os defaults sem linha global são onlyup/ggpix ON, então não devem quebrar. Se quebrarem, é bug na Task 2 (defaults errados).

- [ ] **Step 7: Commit**

```bash
git add src/services/cobranca.ts src/services/api-cashin.ts src/lib/api/cobranca.functions.ts src/lib/api/envio.functions.ts src/services/cobranca.test.ts
git commit -m "feat(asaas): cobrança/cashin com carteira asaas + enforcement do toggle"
```

---

### Task 10: API v2 — `terciaria` + payer + códigos de erro

**Files:**
- Create: `src/lib/api-payer.ts`
- Modify: `src/routes/api/v2/transactions/cashin.ts`
- Modify: `src/routes/api/v2/transactions/cashout.ts`
- Test: `src/lib/api-payer.test.ts`

**Interfaces:**
- Consumes: `handleApiCashin` com `asaasPayer` (Task 9).
- Produces:
  - `parseAsaasPayer(body: Record<string, unknown>): { ok: true; payer?: AsaasPayerInput } | { ok: false; code: 'ASAAS_PAYER_INCOMPLETE'; message: string }`
  - Mapeamento público→interno: `principal→onlyup, secundaria→ggpix, terciaria→asaas`

- [ ] **Step 1: Escrever testes que falham** (`src/lib/api-payer.test.ts`)

```ts
import { describe, it, expect } from 'vitest';
import { parseAsaasPayer } from './api-payer';

describe('parseAsaasPayer', () => {
  it('sem payer no body → ok sem payer', () => {
    expect(parseAsaasPayer({ amount: 10 })).toEqual({ ok: true, payer: undefined });
  });

  it('payer completo → ok com payer normalizado', () => {
    const r = parseAsaasPayer({
      payer: { name: ' Fulano ', cpf_cnpj: '123.456.789-09', email: 'f@x.com', phone: '(47) 99999-9999' },
    });
    expect(r).toEqual({
      ok: true,
      payer: { name: 'Fulano', cpfCnpj: '12345678909', email: 'f@x.com', phone: '47999999999' },
    });
  });

  it('payer parcial (só name) → ASAAS_PAYER_INCOMPLETE', () => {
    const r = parseAsaasPayer({ payer: { name: 'Fulano' } });
    expect(r).toMatchObject({ ok: false, code: 'ASAAS_PAYER_INCOMPLETE' });
  });

  it('payer parcial (só cpf_cnpj) → ASAAS_PAYER_INCOMPLETE', () => {
    const r = parseAsaasPayer({ payer: { cpf_cnpj: '12345678909' } });
    expect(r).toMatchObject({ ok: false, code: 'ASAAS_PAYER_INCOMPLETE' });
  });

  it('cpf_cnpj com tamanho inválido → ASAAS_PAYER_INCOMPLETE', () => {
    const r = parseAsaasPayer({ payer: { name: 'F', cpf_cnpj: '123' } });
    expect(r).toMatchObject({ ok: false, code: 'ASAAS_PAYER_INCOMPLETE' });
  });

  it('payer não-objeto → ASAAS_PAYER_INCOMPLETE', () => {
    expect(parseAsaasPayer({ payer: 'x' })).toMatchObject({ ok: false, code: 'ASAAS_PAYER_INCOMPLETE' });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/api-payer.test.ts`
Expected: FAIL — módulo não existe

- [ ] **Step 3: Implementar `src/lib/api-payer.ts`**

```ts
import type { AsaasPayerInput } from '@/services/asaas-customer';

const INCOMPLETE_MSG =
  'Dados do pagador incompletos: ao informar qualquer dado do cliente, envie também os campos obrigatórios name e cpf_cnpj.';

export type ParsePayerResult =
  | { ok: true; payer?: AsaasPayerInput }
  | { ok: false; code: 'ASAAS_PAYER_INCOMPLETE'; message: string };

/**
 * Extrai `payer` do body da API v2 (spec §7.4/§7.5). Regra: nenhum dado → ok sem payer
 * (Cliente Fixo decide depois); qualquer dado presente → name + cpf_cnpj obrigatórios.
 */
export function parseAsaasPayer(body: Record<string, unknown>): ParsePayerResult {
  const raw = body.payer;
  if (raw === undefined || raw === null) return { ok: true, payer: undefined };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, code: 'ASAAS_PAYER_INCOMPLETE', message: INCOMPLETE_MSG };
  }
  const p = raw as Record<string, unknown>;
  const hasAny = ['name', 'cpf_cnpj', 'email', 'phone'].some((k) => p[k] !== undefined && p[k] !== null && p[k] !== '');
  if (!hasAny) return { ok: true, payer: undefined };

  const name = typeof p.name === 'string' ? p.name.trim() : '';
  const cpfCnpj = typeof p.cpf_cnpj === 'string' ? p.cpf_cnpj.replace(/\D/g, '') : '';
  if (!name || (cpfCnpj.length !== 11 && cpfCnpj.length !== 14)) {
    return { ok: false, code: 'ASAAS_PAYER_INCOMPLETE', message: INCOMPLETE_MSG };
  }
  return {
    ok: true,
    payer: {
      name,
      cpfCnpj,
      ...(typeof p.email === 'string' && p.email ? { email: p.email } : {}),
      ...(typeof p.phone === 'string' && p.phone ? { phone: p.phone.replace(/\D/g, '') } : {}),
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/lib/api-payer.test.ts`
Expected: PASS (6 testes)

- [ ] **Step 5: Atualizar `src/routes/api/v2/transactions/cashin.ts`**

Trocar o bloco de wallet existente por:

```ts
        let publicWallet: 'principal' | 'secundaria' | 'terciaria' = 'principal';
        if (body.wallet !== undefined) {
          if (body.wallet !== 'principal' && body.wallet !== 'secundaria' && body.wallet !== 'terciaria') {
            return apiError('INVALID_WALLET', 'wallet deve ser principal, secundaria ou terciaria.', 422);
          }
          publicWallet = body.wallet;
        }
        const wallet: 'onlyup' | 'ggpix' | 'asaas' =
          publicWallet === 'secundaria' ? 'ggpix' : publicWallet === 'terciaria' ? 'asaas' : 'onlyup';

        const { parseAsaasPayer } = await import('@/lib/api-payer');
        const payerResult = parseAsaasPayer(body);
        if (!payerResult.ok) return apiError(payerResult.code, payerResult.message, 422);
        if (payerResult.payer && wallet !== 'asaas') {
          return apiError(
            'INVALID_WALLET_FOR_PAYER',
            'O objeto payer só é aceito com wallet terciaria (Asaas).',
            422,
          );
        }
```

E no chamado do serviço, repassar:

```ts
          wallet,
          asaasPayer: payerResult.payer,
```

No `catch` da rota (ver como `DomainError` já é mapeado — se o catch converte `err.code`/`err.message` pra `apiError(err.code, err.message, 422)`, os códigos `WALLET_DISABLED`, `ASAAS_PAYER_REQUIRED` e `ASAAS_CUSTOMER_UNAVAILABLE` passam automaticamente; conferir e, se o catch for whitelist de códigos, adicionar os 3).

- [ ] **Step 6: Atualizar `src/routes/api/v2/transactions/cashout.ts`**

Mesma mudança do mapeamento de wallet (`terciaria → asaas`). Cash-out não tem payer — nada mais. O `assertWalletEnabled` já roda dentro do serviço (Task 9 / envio) — conferir qual serviço a rota chama (`handleApiCashout` provavelmente) e garantir que ele recebeu o assert; se não, adicionar na rota:

```ts
        const { assertWalletEnabled } = await import('@/services/platform-settings');
        try {
          await assertWalletEnabled(db, wallet);
        } catch (err) {
          if (err instanceof DomainError) return apiError(err.code, err.message, 422);
          throw err;
        }
```

- [ ] **Step 7: Typecheck + testes das rotas**

Run: `npx tsc --noEmit && npx vitest run src/routes/api/v2`
Expected: tsc limpo; testes de rota no baseline (os que rodam sem DB podem estar skipados — ok)

- [ ] **Step 8: Commit**

```bash
git add src/lib/api-payer.ts src/lib/api-payer.test.ts src/routes/api/v2/transactions
git commit -m "feat(asaas): API v2 com wallet terciaria + payer validado"
```

---

### Task 11: Webhook Asaas

**Files:**
- Create: `src/lib/payments/asaas/webhook-handler.ts`
- Create: `src/routes/api/webhook/asaas.$token.ts`
- Test: `src/lib/payments/asaas/webhook-handler.test.ts`

**Interfaces:**
- Consumes: `processCobrancaWebhook(db, { providerEventId, externalId, status, contraparte? })` e `processTransferEvent(db, { providerEventId, transacaoId, status: 'success' | 'failed', providerRef? })` — já existem (ver `ggpix/webhook-handler.ts`).
- Produces: `handleAsaasWebhook(rawBody: string): Promise<Response>` — sempre 200 quando autenticado, mesmo evento desconhecido.

Payload Asaas (formato real):
```json
{ "id": "evt_05b708f961d739ea7eba7e4db318f621&368604920",
  "event": "PAYMENT_RECEIVED",
  "payment": { "id": "pay_...", "externalReference": "<cobranca.id>", "netValue": 9.5, "value": 10 } }
```
Transfers: `{ "id": "evt_...", "event": "TRANSFER_DONE", "transfer": { "id": "tra_...", "externalReference": "<transacao.id>", "failReason": null } }`

- [ ] **Step 1: Escrever testes que falham** (`src/lib/payments/asaas/webhook-handler.test.ts`) — seguir o padrão de `src/lib/payments/ggpix/webhook-handler` (se o teste dele usa DB real via testDb, replicar; o esqueleto abaixo assume DB de teste + cobrança criada por factory)

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { cobrancas } from '@/db/schema';
import { handleAsaasWebhook } from './webhook-handler';

// factories: usar as mesmas de src/services/cobranca.test.ts (criarUsuario + insert direto de cobrança)

function paymentEvent(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    id: 'evt_1',
    event: 'PAYMENT_RECEIVED',
    payment: { id: 'pay_1', externalReference: 'SUBSTITUIR-cob-id', netValue: 9.5, value: 10 },
    ...overrides,
  });
}

describe('handleAsaasWebhook', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('PAYMENT_RECEIVED liquida a cobrança (status paid + crédito)', async () => {
    const { user, cob } = await criarCobrancaPendente({ provider: 'asaas' }); // factory local: user + insert em cobrancas com status pending
    const res = await handleAsaasWebhook(
      JSON.stringify({ id: 'evt_1', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', externalReference: cob.id, netValue: 9.5 } }),
    );
    expect(res.status).toBe(200);
    const [after] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(after.status).toBe('paid');
  });

  it('evento duplicado é idempotente (segundo não credita de novo)', async () => {
    const { cob } = await criarCobrancaPendente({ provider: 'asaas' });
    const body = JSON.stringify({ id: 'evt_dup', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', externalReference: cob.id } });
    await handleAsaasWebhook(body);
    const res2 = await handleAsaasWebhook(body);
    expect(res2.status).toBe(200); // idempotente: 200, sem crédito duplicado
    // conferir saldo único: mesma asserção usada no teste equivalente do ggpix
  });

  it('PAYMENT_CONFIRMED depois de RECEIVED não liquida duas vezes', async () => {
    const { cob } = await criarCobrancaPendente({ provider: 'asaas' });
    await handleAsaasWebhook(JSON.stringify({ id: 'evt_a', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', externalReference: cob.id } }));
    const res = await handleAsaasWebhook(JSON.stringify({ id: 'evt_b', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1', externalReference: cob.id } }));
    expect(res.status).toBe(200);
  });

  it('evento desconhecido → 200 (nunca 5xx: Asaas pausa a fila)', async () => {
    const res = await handleAsaasWebhook(JSON.stringify({ id: 'evt_x', event: 'INVOICE_CREATED', invoice: {} }));
    expect(res.status).toBe(200);
  });

  it('cobrança inexistente → 200 (webhook de teste/retry)', async () => {
    const res = await handleAsaasWebhook(
      JSON.stringify({ id: 'evt_y', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_z', externalReference: '00000000-0000-0000-0000-000000000000' } }),
    );
    expect(res.status).toBe(200);
  });

  it('corpo não-JSON → 200', async () => {
    const res = await handleAsaasWebhook('not json');
    expect(res.status).toBe(200);
  });
});
```

> A factory `criarCobrancaPendente` e a asserção de idempotência de crédito: copiar EXATAMENTE do teste do webhook do ggpix (localizar com `grep -rn "processCobrancaWebhook\|webhook" src/lib/payments/ggpix/*.test.ts src/services/cobranca.test.ts`). O importante é que a cobrança seja inserida com `provider: 'asaas'` e `status: 'pending'`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/payments/asaas/webhook-handler.test.ts`
Expected: FAIL — módulo não existe

- [ ] **Step 3: Implementar `src/lib/payments/asaas/webhook-handler.ts`**

```ts
import { db } from '@/db/client';
import { processCobrancaWebhook } from '@/services/cobranca';
import { processTransferEvent } from '@/services/webhook';
import { NotFoundError } from '@/lib/errors';

const PAID_EVENTS = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED_IN_CASH']);
const TRANSFER_DONE = new Set(['TRANSFER_DONE']);
const TRANSFER_FAILED = new Set(['TRANSFER_FAILED', 'TRANSFER_CANCELLED']);

const OK = () =>
  new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });

/**
 * Processa webhook Asaas (já autenticado na rota). Sempre 200 quando o request é
 * autêntico — a Asaas PAUSA a fila de webhooks após erros repetidos, então evento
 * desconhecido/cobrança inexistente é ack + log, nunca 4xx/5xx.
 *
 * Dedupe: providerEventId = id do evento (evt_...); PK de transacoes.provider_event_id
 * já descarta retries. PAYMENT_RECEIVED e PAYMENT_CONFIRMED têm evt ids diferentes,
 * mas processCobrancaWebhook é idempotente por cobrança já paga (mesmo pipeline ggpix).
 */
export async function handleAsaasWebhook(rawBody: string): Promise<Response> {
  let ev: Record<string, unknown>;
  try {
    ev = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    console.error('[asaas-webhook] corpo não-JSON', { preview: rawBody.slice(0, 120) });
    return OK();
  }

  const event = String(ev.event ?? '');
  const eventId = String(ev.id ?? '');
  const payment = (ev.payment ?? null) as Record<string, unknown> | null;
  const transfer = (ev.transfer ?? null) as Record<string, unknown> | null;
  console.log('[asaas-webhook]', { event, eventId, paymentId: payment?.id, transferId: transfer?.id });

  try {
    if (PAID_EVENTS.has(event) && payment?.externalReference) {
      const externalId = String(payment.externalReference);
      const providerEventId = eventId || `${String(payment.id)}:${event}`;
      const r = await processCobrancaWebhook(db, {
        providerEventId,
        externalId,
        status: 'PAID',
      });
      // Paridade com o webhook do ggpix: saque automático + retomadas best-effort.
      if (r.creditedUserId) {
        const { pix } = await import('@/lib/payments/instance');
        const { maybeAutoWithdraw } = await import('@/services/auto-withdrawal');
        await maybeAutoWithdraw(db, pix, r.creditedUserId);
      }
      for (const [mod, fn] of [
        ['@/services/flow/resume-payment', 'resumeAfterPayment'],
        ['@/services/funnels/funnel-fulfillment.service', 'fulfillPaidSale'],
        ['@/services/payment-link', 'sendDeliveryIfEnabled'],
      ] as const) {
        try {
          const m = (await import(mod)) as Record<string, (d: typeof db, id: string) => Promise<unknown>>;
          await m[fn](db, externalId);
        } catch (e) {
          console.error(`[asaas-webhook] ${fn} falhou`, e);
        }
      }
      try {
        const { notifyCobrancaPaid } = await import('@/services/cobranca');
        await notifyCobrancaPaid(db, externalId);
      } catch (e) {
        console.error('[asaas-webhook] notifyCobrancaPaid falhou', e);
      }
    } else if ((TRANSFER_DONE.has(event) || TRANSFER_FAILED.has(event)) && transfer?.externalReference) {
      await processTransferEvent(db, {
        providerEventId: eventId || `${String(transfer.id)}:${event}`,
        transacaoId: String(transfer.externalReference),
        status: TRANSFER_DONE.has(event) ? 'success' : 'failed',
        providerRef: transfer.id ? String(transfer.id) : undefined,
      });
    }
    // demais eventos: ack silencioso (já logado acima)
  } catch (err) {
    // cobrança/transação desconhecida (teste/retry) — ack mesmo assim.
    if (!(err instanceof NotFoundError)) throw err;
  }

  return OK();
}
```

> Conferir a assinatura real de `processCobrancaWebhook` (o ggpix passa `contraparte` opcional — Asaas não traz nome do pagador no evento de payment de forma garantida; omitir). Conferir se o retorno tem `creditedUserId` (ver uso no ggpix). O loop de imports dinâmicos com tupla pode não tipar bem — se o tsc reclamar, desenrolar em 3 try/catch explícitos iguais aos do ggpix (copiar dele).

- [ ] **Step 4: Criar a rota `src/routes/api/webhook/asaas.$token.ts`**

```ts
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';
import { timingSafeEqual } from 'node:crypto';
import { handleAsaasWebhook } from '@/lib/payments/asaas/webhook-handler';

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Webhook da Asaas. Dupla defesa (spec §8):
 *  1) Token no PATH (ASAAS_WEBHOOK_TOKEN) — embutido na URL cadastrada no painel Asaas.
 *  2) Header `asaas-access-token` — valor configurado no painel Asaas ("Token de autenticação"),
 *     deve bater com o mesmo ASAAS_WEBHOOK_TOKEN.
 * Autêntico → sempre 200 (Asaas pausa a fila de webhooks após erros repetidos).
 */
export const Route = createFileRoute('/api/webhook/asaas/$token')({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const unauthorized = (error: string) =>
          new Response(JSON.stringify({ error }), { status: 403, headers: { 'Content-Type': 'application/json' } });

        const expected = process.env.ASAAS_WEBHOOK_TOKEN;
        if (!expected || !safeEqual(params.token, expected)) return unauthorized('unauthorized');

        const headerToken = request.headers.get('asaas-access-token') ?? '';
        if (!safeEqual(headerToken, expected)) return unauthorized('invalid token header');

        const rawBody = await request.text();
        return handleAsaasWebhook(rawBody);
      },
    },
  },
});
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run src/lib/payments/asaas/webhook-handler.test.ts`
Expected: PASS (6 testes)

- [ ] **Step 6: Regenerar routeTree e typecheck**

Run: `npx tsc --noEmit` (o plugin do router regenera `routeTree.gen.ts` no build/dev; se o tsc reclamar de rota ausente no tree, rodar `pnpm build` uma vez ou o comando de dev rapidinho)
Expected: limpo

- [ ] **Step 7: Commit**

```bash
git add src/lib/payments/asaas src/routes/api/webhook/asaas.\$token.ts src/routeTree.gen.ts
git commit -m "feat(asaas): webhook de pagamento e transferência"
```

---

### Task 11b: Corrige mapeamento de provider em processCobrancaWebhook (bug pré-existente)

> **Adicionada após revisão do Task 11.** O implementer do Task 11, ao rastrear
> `processCobrancaWebhook` (chamado pelo novo webhook Asaas), achou um bug real e AO VIVO em
> `src/services/cobranca.ts:266`: `provider: cob.provider === 'ggpix' ? 'ggpix' : 'onlyup'`.
> Esse ternário de 2 vias antecede toda a feature Asaas (existia desde antes da migration 0061)
> e nunca foi generalizado. Resultado: uma cobrança criada com `provider: 'asaas'` (Task 9 já
> grava isso certo em `cobrancas.provider`), ao ser liquidada pelo webhook, credita
> `creditCashIn` com `provider: 'onlyup'` — o dinheiro vai pro saldo ERRADO
> (`saldoOnlyupCents` em vez de `saldoAsaasCents`, ambos existentes desde a Task 3b). Efeito:
> saldo total bate (ninguém percebe no extrato consolidado), mas o valor recebido via Asaas fica
> preso no saldo OnlyUp — o saque específico da carteira Asaas nunca teria fundos, mesmo com
> cobranças pagas. Bug de roteamento de dinheiro real, silencioso, decisão: corrigir agora
> (mesma categoria de severidade do gap achado no Task 3 — ver Task 3b).
>
> Confirmado que `processPaymentEvent` (função irmã, também em `src/services/webhook.ts`) tem
> o mesmo tipo 2-way (`provider?: 'onlyup' | 'ggpix'`), mas **não tem nenhum chamador** em
> `src/` fora de si mesma — código morto, fora de escopo, não mexer.

**Files:**
- Modify: `src/services/cobranca.ts`
- Test: `src/services/cobranca.test.ts` (adicionar caso ao describe existente do webhook — ler o arquivo pra achar a factory de cobrança pendente já usada pelos testes de `processCobrancaWebhook`)

**Interfaces:**
- Consumes: `WalletId` (`src/lib/payments/types.ts`), `getSaldoPorCarteira` (`src/services/ledger.ts`, Task 3b).
- Produces: nenhuma interface nova — só corrige o valor passado pro `provider` de `creditCashIn` dentro de `processCobrancaWebhook`.

- [ ] **Step 1: Escrever teste que falha** (adicionar ao describe de `processCobrancaWebhook` em `src/services/cobranca.test.ts` — usar a mesma factory de cobrança pendente que os testes existentes de onlyup/ggpix já usam, só trocando `provider: 'asaas'`)

```ts
it('processCobrancaWebhook credita saldoAsaasCents (não saldoOnlyupCents) pra cobrança provider=asaas', async () => {
  const u = await criarUsuario(); // factory já existente no arquivo
  const [cob] = await testDb.insert(cobrancas).values({
    userId: u.id, valorBaseCents: 10_000, taxaCents: 500, liquidoCents: 9_500,
    custoGatewayCents: 100, provider: 'asaas', status: 'pending',
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  }).returning();

  await processCobrancaWebhook(testDb, {
    providerEventId: 'evt-asaas-1', externalId: cob.id, status: 'PAID',
  });

  const saldo = await getSaldoPorCarteira(testDb, u.id);
  expect(saldo.asaas).toBe(9_500);
  expect(saldo.onlyup).toBe(0);
  expect(saldo.ggpix).toBe(0);
});
```

> Adaptar aos nomes reais das colunas obrigatórias de `cobrancas` (`descricao`, etc. — conferir o insert de outros testes do mesmo describe no arquivo) e ao import de `getSaldoPorCarteira` (`@/services/ledger`).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/cobranca.test.ts -t "saldoAsaasCents"`
Expected: FAIL — `saldo.asaas` é `0`, `saldo.onlyup` é `9500` (bug reproduzido)

- [ ] **Step 3: Corrigir `src/services/cobranca.ts`**

Trocar (linha ~266):

```ts
      provider: cob.provider === 'ggpix' ? 'ggpix' : 'onlyup',
```

por:

```ts
      provider: cob.provider === 'ggpix' ? 'ggpix' : cob.provider === 'asaas' ? 'asaas' : 'onlyup',
```

> Import de `WalletId` não é necessário aqui — `creditCashIn`'s `provider` já é tipado via `Wallet` (alias de `WalletId` desde a Task 3b) em `src/services/ledger.ts`; o ternário 3-way garante que o valor passado é sempre um dos 3 literais válidos independente do tipo `text` solto de `cob.provider`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/cobranca.test.ts`
Expected: PASS (todos, incluindo o novo + os pré-existentes de onlyup/ggpix — nenhuma regressão)

- [ ] **Step 5: Typecheck + regressão do módulo de ledger**

Run: `npx tsc --noEmit && npx vitest run src/services/ledger.test.ts`
Expected: ambos limpos/passando (sem mudança de comportamento em `ledger.ts`, só o chamador em `cobranca.ts` corrigido)

- [ ] **Step 6: Commit**

```bash
git add src/services/cobranca.ts src/services/cobranca.test.ts
git commit -m "fix(cobranca): processCobrancaWebhook credita a carteira certa (asaas não caía mais em onlyup)"
```

---

### Task 12: Admin — card Carteiras + server functions

**Files:**
- Modify: `src/lib/api/admin-platform.functions.ts`
- Modify: `src/routes/admin.configuracoes.tsx`
- Create: `src/lib/api/wallets.functions.ts` (server fn pública de carteiras ativas)
- Test: `src/lib/api/wallets.functions.test.ts` (unit no serviço já coberto na Task 2; aqui só o shape da fn — se o repo não testa server functions diretamente, pular teste e validar via typecheck)

**Interfaces:**
- Produces:
  - `getPlatformSettingsFn` retorna também `{ wallets: WalletSettings }`
  - `setWalletSettingsFn` (admin, POST): input `{ onlyupEnabled?, ggpixEnabled?, asaasEnabled?, asaasClienteFixoEnabled? }` (todos boolean opcionais)
  - `getActiveWalletsFn` (autenticado comum, GET): `Array<{ id: WalletId; label: string; minCents: number; clienteFixo?: boolean }>` — só as ativas

- [ ] **Step 1: Estender `admin-platform.functions.ts`**

`getPlatformSettingsFn` — adicionar ao retorno:

```ts
  const { getWalletSettings } = await import('@/services/platform-settings');
  return {
    kycEnabled: await isKycEnabled(getDb()),
    wallets: await getWalletSettings(getDb()),
  };
```

Nova fn (mesmo padrão do `setKycEnabledFn`, com auditoria):

```ts
export const setWalletSettingsFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    onlyupEnabled: z.boolean().optional(),
    ggpixEnabled: z.boolean().optional(),
    asaasEnabled: z.boolean().optional(),
    asaasClienteFixoEnabled: z.boolean().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setWalletSettings } = await import('@/services/platform-settings');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setWalletSettings(db, data);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.platform.wallet_settings',
      resource: JSON.stringify(data),
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });
```

- [ ] **Step 2: Criar `src/lib/api/wallets.functions.ts`**

```ts
import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from './auth.functions';

const WALLET_LABELS = { onlyup: 'Principal', ggpix: 'Secundária', asaas: 'Asaas' } as const;
const WALLET_MIN_CENTS = { onlyup: 100, ggpix: 100, asaas: 500 } as const;

/** Carteiras ativas pra montar o seletor de Receber/Enviar. Fonte de verdade do toggle
 *  continua sendo o assert do servidor — isto aqui é só UI. */
export const getActiveWalletsFn = createServerFn({ method: 'GET' }).middleware([authMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getWalletSettings } = await import('@/services/platform-settings');
    const s = await getWalletSettings(getDb());
    const all = [
      { id: 'onlyup' as const, enabled: s.onlyupEnabled },
      { id: 'ggpix' as const, enabled: s.ggpixEnabled },
      { id: 'asaas' as const, enabled: s.asaasEnabled, clienteFixo: s.asaasClienteFixoEnabled },
    ];
    return all
      .filter((w) => w.enabled)
      .map((w) => ({
        id: w.id,
        label: WALLET_LABELS[w.id],
        minCents: WALLET_MIN_CENTS[w.id],
        ...('clienteFixo' in w ? { clienteFixo: w.clienteFixo } : {}),
      }));
  });
```

> Conferir: o nome/export real do middleware de auth comum (grep `authMiddleware` em `src/lib/api/*.functions.ts`); os `WALLET_MIN_CENTS` reais de onlyup/ggpix estão em `cobranca.functions.ts` — importar de lá se exportado, senão mover a constante pra um módulo comum (`src/domain/wallets.ts`) e importar dos dois lugares (DRY).

- [ ] **Step 3: UI admin (`src/routes/admin.configuracoes.tsx`)**

Ler o arquivo e replicar o card do toggle de KYC. Adicionar card "Carteiras" com 4 switches ligados a `setWalletSettingsFn` + estado vindo de `getPlatformSettingsFn().wallets`:

- Switch "OnlyUp (Principal)" → `onlyupEnabled`
- Switch "GGPix (Secundária)" → `ggpixEnabled`
- Switch "Asaas (Terciária)" → `asaasEnabled`
- Switch "Cliente Fixo (Asaas)" → `asaasClienteFixoEnabled`, com descrição: "Sem dados do pagador, a cobrança Asaas usa o próprio usuário como cliente. Desligado, os dados do pagador passam a ser obrigatórios."

Usar os mesmos componentes (Switch/Card) e o mesmo padrão de mutação (React Query `useMutation` + invalidate) do toggle de KYC no arquivo.

- [ ] **Step 4: UI usuário — seletor de carteira**

`src/routes/app.receber.tsx`: hoje tem `const [wallet, setWallet] = useState<Wallet>('onlyup')` e constantes `WALLET_LABEL`/`WALLET_MIN_REAIS` locais. Mudanças:
1. Tipo `Wallet` local vira `WalletId` (importar de `@/lib/payments/types` — conferir se o tipo local já existe e onde).
2. Buscar carteiras ativas com `useQuery` + `getActiveWalletsFn` e renderizar o seletor a partir da lista (label + mínimo vindos da fn). Carteira selecionada some da lista (admin desligou no meio) → resetar pra primeira ativa.
3. Lista vazia → placeholder "Recebimentos temporariamente indisponíveis." no lugar do formulário.
4. Adicionar entradas `asaas` nos maps locais que sobrarem (`WALLET_LABEL['asaas'] = 'Asaas'`, `WALLET_MIN_REAIS['asaas'] = 5`).
5. **Campos de pagador (spec §7.5)**: quando `wallet === 'asaas'` e a fn de carteiras ativas retornou `clienteFixo: false`, renderizar 4 inputs abaixo do valor — "Nome do pagador" (obrigatório), "CPF/CNPJ do pagador" (obrigatório), "Email" (opcional), "Telefone" (opcional) — e enviar como `asaasPayer: { name, cpfCnpj, email?, phone? }` no input da server function de cobrança. Com `clienteFixo: true`, não renderizar nada extra. Validação client-side mínima (campos obrigatórios não vazios); a validação real é o zod da server function (Task 9 Step 5).

`src/routes/app.enviar.tsx`: mesma receita no seletor de carteira de saque (ler o arquivo; o fix `2026-07-01-fix-envio-wallet-selector` já criou o seletor — estender com a lista dinâmica).

- [ ] **Step 5: Typecheck + smoke manual**

Run: `npx tsc --noEmit`
Expected: limpo

Run (se DATABASE_URL local): `pnpm dev` e conferir manualmente: admin/configuracoes mostra card Carteiras; app/receber esconde Asaas com toggle off e mostra com on.

- [ ] **Step 6: Commit**

```bash
git add src/lib/api/admin-platform.functions.ts src/lib/api/wallets.functions.ts src/routes/admin.configuracoes.tsx src/routes/app.receber.tsx src/routes/app.enviar.tsx
git commit -m "feat(asaas): admin de carteiras + seletor dinâmico na dashboard"
```

---

### Task 13: Taxas admin (aba Asaas)

**Files:**
- Modify: `src/lib/api/admin-taxas.functions.ts` (zod enums de wallet)
- Modify: `src/routes/admin.taxas.tsx` (ou onde a UI de taxas por carteira vive — localizar com `grep -rn "admin-taxas" src/routes`)

**Interfaces:**
- Consumes: `getUserFees`/`setUserFees`/`resolveFeeConfig` já alargados pra `WalletId` (Task 3).

- [ ] **Step 1: Alargar enums**

Em `admin-taxas.functions.ts`, trocar `z.enum(['onlyup', 'ggpix'])` por `z.enum(['onlyup', 'ggpix', 'asaas'])` (todas as ocorrências — grep no arquivo).

- [ ] **Step 2: UI**

Na tela de taxas do admin, adicionar a coluna/aba "Asaas" espelhando o que existe pra onlyup/ggpix (ler o componente; se as carteiras são um array local tipo `['onlyup', 'ggpix']`, virar `['onlyup', 'ggpix', 'asaas']` com label).

- [ ] **Step 3: Typecheck + testes de taxas**

Run: `npx tsc --noEmit && npx vitest run src/lib/api/admin-taxas.functions.test.ts src/services/fee.test.ts`
Expected: PASS/baseline

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/admin-taxas.functions.ts src/routes/admin.taxas.tsx
git commit -m "feat(asaas): taxas por carteira asaas no admin"
```

---

### Task 13b: Override de taxa por usuário — habilita carteira Asaas

> **Adicionada após revisão do Task 13.** O implementer achou que
> `src/routes/admin.usuarios.$userId.tsx` (tela de dossiê/override do usuário, tab "Taxa
> especial por carteira") ainda tem `useState<'onlyup' | 'ggpix'>` e só 2 botões de aba —
> Asaas não pode receber override de taxa por usuário via UI (a taxa GLOBAL do Asaas, criada
> na Task 13, funciona normalmente; só falta a exceção por usuário). Investigação confirmou:
> `getUserFeesFn`/`setUserFeesFn`/`clearUserFeesFn` (server functions já existentes) e o
> serviço `fee.ts` já aceitam qualquer `WalletId` desde a Task 3 — é 100% lacuna de UI, fix
> mecânico (widen do state + 1 botão), sem mudança de backend.

**Files:**
- Modify: `src/routes/admin.usuarios.$userId.tsx`

**Interfaces:**
- Consumes: `WalletId` (`src/lib/payments/types.ts`), `getUserFeesFn`/`setUserFeesFn`/`clearUserFeesFn` (já aceitam qualquer `WalletId`, sem mudança).

- [ ] **Step 1: Widen o state e a UI**

Trocar:

```ts
const [feeWallet, setFeeWallet] = useState<'onlyup' | 'ggpix'>('onlyup');
```

por (adicionar import `import type { WalletId } from '@/lib/payments/types';` no topo do arquivo):

```ts
const [feeWallet, setFeeWallet] = useState<WalletId>('onlyup');
```

E adicionar o 3º botão de aba, mesmo padrão dos 2 existentes (linha ~186-187):

```tsx
            <button onClick={() => setFeeWallet('onlyup')} className={`px-3 py-1.5 ${feeWallet === 'onlyup' ? 'bg-lp-orange text-primary-foreground' : 'bg-transparent text-muted-foreground'}`}>PIX Principal</button>
            <button onClick={() => setFeeWallet('ggpix')} className={`px-3 py-1.5 ${feeWallet === 'ggpix' ? 'bg-lp-orange text-primary-foreground' : 'bg-transparent text-muted-foreground'}`}>PIX Plus</button>
            <button onClick={() => setFeeWallet('asaas')} className={`px-3 py-1.5 ${feeWallet === 'asaas' ? 'bg-lp-orange text-primary-foreground' : 'bg-transparent text-muted-foreground'}`}>Asaas</button>
```

> Label "Asaas" (não "PIX ..."), mesmo padrão já usado em `wallets.functions.ts` (Task 12) e `admin.taxas.tsx` (Task 13).

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: limpo — `feeWallet` flui sem mudança pra `getUserFeesFn`/`salvarFee.mutate`/`limparFee.mutate`, que já aceitam `WalletId` (nenhuma outra alteração necessária no arquivo).

- [ ] **Step 3: Commit**

```bash
git add src/routes/admin.usuarios.\$userId.tsx
git commit -m "feat(asaas): habilita override de taxa por usuário na carteira asaas"
```

---

### Task 14: Validação final

**Files:** nenhum novo.

- [ ] **Step 1: Suite completa**

Run: `pnpm test`
Expected: comparar com o baseline (17 falhas / 825 skips pré-existentes). Nenhuma falha NOVA. Todos os testes novos (Tasks 2, 4, 5, 7, 8, 9, 10, 11) PASS.

- [ ] **Step 2: Typecheck + build**

Run: `npx tsc --noEmit && pnpm build`
Expected: tsc limpo; build Vercel ok

- [ ] **Step 3: Checklist de env pro deploy (informar ao usuário — não é código)**

1. Criar API key na Asaas (produção) → `ASAAS_API_KEY` na Vercel.
2. Gerar token forte → `ASAAS_WEBHOOK_TOKEN` na Vercel.
3. No painel Asaas → Webhooks: cadastrar `https://www.laranja.site/api/webhook/asaas/<TOKEN>` com "Token de autenticação" = mesmo TOKEN, eventos de cobrança (PAYMENT_RECEIVED, PAYMENT_CONFIRMED) e transferência (TRANSFER_DONE, TRANSFER_FAILED, TRANSFER_CANCELLED), fila síncrona.
4. Pós-deploy: rodar migration manual `DATABASE_URL=<prod> npx tsx src/db/migrate.ts` (prod NÃO roda migrations no deploy).
5. Ativar a carteira no admin (`wallet_asaas_enabled`) só depois dos passos 1–4.
6. Sandbox primeiro se quiser validar: `ASAAS_BASE_URL=https://api-sandbox.asaas.com/v3` + key de sandbox num preview deploy.

- [ ] **Step 4: Commit final (se sobrou ajuste)**

```bash
git add -A && git commit -m "chore(asaas): ajustes finais da carteira asaas"
```

---

### Task 14b: Corrige remanescentes do bug de roteamento 2-way (revisão final do branch)

> **Adicionada após a revisão final de todo o branch.** A revisão (Tasks 3b e 11b já haviam
> corrigido esse padrão em `ledger.ts` e `cobranca.ts`) achou a MESMA classe de bug — ternário
> `provider === 'ggpix' ? 'ggpix' : 'onlyup'`, que silenciosamente esmaga `'asaas'` em
> `'onlyup'` — sobrevivendo em mais 3 lugares, mais uma lacuna de paridade na API pública:
>
> 1. `src/services/cobranca-reminders.ts` (`sendReminder`, ~linha 456): lembrete de cobrança
>    reemite uma cobrança Asaas como OnlyUp — dinheiro cairia na carteira errada.
> 2. `src/services/cobranca-reminders.ts` (`acceptOrderBump`, ~linha 709 + assinatura de
>    `resolvePix` ~linha 674): mesmo bug no aceite de order bump.
> 3. `src/routes/api/cron/cobranca-reminders.ts` (~linha 62): mesmo bug no cron que dispara
>    os lembretes — sem isso corrigido, o fix de `sendReminder` nem é alcançado com o
>    provider certo.
> 4. `src/lib/api/admin-transacoes.functions.ts` (~linha 44): consulta de pagador no admin
>    ("consultar quem pagou") busca a transação no provedor errado pra cobranças Asaas — só
>    leitura, sem risco de dinheiro, mas funcionalidade quebrada.
> 5. `src/routes/api/v2/balance.ts`: resposta pública de saldo (`GET /api/v2/balance`) só
>    expõe `principal`/`secundaria` — a API v2 já aceita `wallet: "terciaria"` em cash-in/
>    cash-out (Task 10), mas o consumidor nunca vê o saldo por-carteira do Asaas.
>
> Fix: um helper único `walletFromProvider` elimina a classe de bug (recomendação do próprio
> reviewer da revisão final) — nenhum ponto do código volta a hardwirear o ternário na mão.

**Files:**
- Modify: `src/lib/payments/types.ts` (novo helper `walletFromProvider`)
- Modify: `src/services/cobranca-reminders.ts` (2 sites + assinatura de `resolvePix`)
- Modify: `src/routes/api/cron/cobranca-reminders.ts`
- Modify: `src/lib/api/admin-transacoes.functions.ts`
- Modify: `src/routes/api/v2/balance.ts`
- Modify (opcional, consistência): `src/services/cobranca.ts` — trocar o ternário inline (já correto, corrigido na Task 11b) pelo novo helper, pra não sobrar duas formas de fazer a mesma coisa
- Test: `src/services/cobranca-reminders.test.ts` (adicionar 1-2 casos provando que `provider: 'asaas'` não vira `'onlyup'`)

**Interfaces:**
- Produces: `export function walletFromProvider(provider: string): WalletId` em `src/lib/payments/types.ts` — `'ggpix' → 'ggpix'`, `'asaas' → 'asaas'`, qualquer outro valor (incluindo `'onlyup'` e legado/desconhecido) → `'onlyup'` (default seguro, idêntico ao comportamento anterior pra dados existentes).

- [ ] **Step 1: Escrever teste que falha** (adicionar a `src/services/cobranca-reminders.test.ts`, describe de `acceptOrderBump` ou `sendReminder` — reusar as factories já existentes no arquivo)

```ts
it('cobrança asaas gera bump/lembrete como asaas, não onlyup', async () => {
  // usar a mesma factory de cobrança pendente já usada pelos testes do describe,
  // criando com provider: 'asaas' (ou via criarCobranca real com wallet: 'asaas')
  const cashInSpy = vi.fn().mockResolvedValue({ providerRef: 'pay_1', copyPaste: 'qr', gatewayFeeCents: null });
  const resolvePix = vi.fn().mockReturnValue({ providerName: 'asaas', cashIn: cashInSpy });
  // ... acionar acceptOrderBump ou sendReminder com a cobrança provider='asaas' ...
  expect(resolvePix).toHaveBeenCalledWith('asaas');
});
```

> Adaptar ao setup real do describe escolhido — o essencial é provar que `resolvePix`/`getPixProvider` é chamado com `'asaas'`, não `'onlyup'`, quando a cobrança original tem `provider: 'asaas'`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/cobranca-reminders.test.ts -t "asaas"`
Expected: FAIL (ou ECONNREFUSED se sandbox sem Postgres — documentar e tracear manualmente, mesmo padrão das tasks anteriores)

- [ ] **Step 3: Criar o helper em `src/lib/payments/types.ts`**

```ts
/** Deriva WalletId a partir do valor livre gravado em transacoes/cobrancas.provider (text).
 *  Único lugar que decide o mapeamento — nenhum outro ponto do código deve reimplementar
 *  este ternário (bug de roteamento de saldo já corrigido 2x nesta feature: ledger.ts e
 *  cobranca.ts — este helper existe pra matar a classe de bug, não só a instância). */
export function walletFromProvider(provider: string): WalletId {
  if (provider === 'ggpix') return 'ggpix';
  if (provider === 'asaas') return 'asaas';
  return 'onlyup';
}
```

- [ ] **Step 4: Aplicar o helper nos 4 sites de código**

`src/services/cobranca-reminders.ts` — trocar:
```ts
wallet: (cobranca.provider === 'ggpix' ? 'ggpix' : 'onlyup'),
```
por:
```ts
wallet: walletFromProvider(cobranca.provider),
```

E trocar:
```ts
const wallet: 'onlyup' | 'ggpix' = live.provider === 'ggpix' ? 'ggpix' : 'onlyup';
```
por:
```ts
const wallet = walletFromProvider(live.provider);
```

E a assinatura de `acceptOrderBump`:
```ts
  resolvePix: (wallet: 'onlyup' | 'ggpix') => PixProvider,
```
por:
```ts
  resolvePix: (wallet: WalletId) => PixProvider,
```

(Import `walletFromProvider` e `WalletId` de `@/lib/payments/types` no topo do arquivo.)

`src/routes/api/cron/cobranca-reminders.ts` — trocar:
```ts
const wallet = item.cobranca.provider === "ggpix" ? "ggpix" : "onlyup";
```
por:
```ts
const { walletFromProvider } = await import("@/lib/payments/types");
const wallet = walletFromProvider(item.cobranca.provider);
```

`src/lib/api/admin-transacoes.functions.ts` — trocar:
```ts
const provider = getPixProvider(tx.provider === 'ggpix' ? 'ggpix' : 'onlyup');
```
por:
```ts
const { walletFromProvider } = await import('@/lib/payments/types');
const provider = getPixProvider(walletFromProvider(tx.provider));
```

`src/services/cobranca.ts` (opcional/consistência) — trocar o ternário 3-way já corrigido na Task 11b:
```ts
provider: cob.provider === 'ggpix' ? 'ggpix' : cob.provider === 'asaas' ? 'asaas' : 'onlyup',
```
por:
```ts
provider: walletFromProvider(cob.provider),
```

- [ ] **Step 5: Corrigir `src/routes/api/v2/balance.ts`**

Adicionar `terciaria` ao objeto de labels e à resposta:

```ts
const WALLET_LABELS = {
  principal: 'PIX Principal',
  secundaria: 'PIX Plus',
  terciaria: 'Asaas',
} as const;
```

E no corpo da resposta:

```ts
            wallets: {
              principal: { label: WALLET_LABELS.principal, available: porCarteira.onlyup / 100 },
              secundaria: { label: WALLET_LABELS.secundaria, available: porCarteira.ggpix / 100 },
              terciaria: { label: WALLET_LABELS.terciaria, available: porCarteira.asaas / 100 },
            },
```

- [ ] **Step 6: Rodar e ver passar**

Run: `npx vitest run src/services/cobranca-reminders.test.ts`
Expected: PASS (novo caso + todos os pré-existentes do arquivo, sem regressão)

- [ ] **Step 7: Typecheck full-repo + regressão**

Run: `npx tsc --noEmit && npx vitest run src/services/cobranca.test.ts src/lib/api/admin-transacoes.functions.test.ts`
Expected: tsc limpo; testes existentes passam sem regressão (ou mesma limitação de sandbox documentada)

- [ ] **Step 8: Commit**

```bash
git add src/lib/payments/types.ts src/services/cobranca-reminders.ts src/services/cobranca-reminders.test.ts src/routes/api/cron/cobranca-reminders.ts src/lib/api/admin-transacoes.functions.ts src/routes/api/v2/balance.ts src/services/cobranca.ts
git commit -m "fix(asaas): centraliza mapeamento provider->WalletId (walletFromProvider) e fecha remanescentes do bug de roteamento + paridade da API v2 balance"
```

---

### Task 14c: Corrige payload real da Asaas — decode() e evento de webhook incorreto

> **Adicionada a pedido do usuário ("passe um pente fino... olhe como eles enviam as
> respostas pra ter certeza que está tudo certo").** Comparei minha implementação linha a
> linha contra o schema OpenAPI real da Asaas (via MCP) e a documentação oficial de
> webhooks — achei 2 divergências reais entre o que assumi no design e o que a Asaas
> realmente envia:
>
> 1. **`webhook-handler.ts` lista um evento que não existe.** `PAID_EVENTS` inclui
>    `'PAYMENT_RECEIVED_IN_CASH'` como se fosse um nome de EVENTO — não é. A lista real de
>    eventos de webhook da Asaas (confirmada via `docs.asaas.com/docs/payment-events`) não
>    tem esse evento; `RECEIVED_IN_CASH` é um valor de STATUS do pagamento (campo
>    `payment.status`), e pagamento em dinheiro dispara o evento normal `PAYMENT_RECEIVED`
>    (só com `billingType: "RECEIVED_IN_CASH"` dentro do objeto `payment`). Inofensivo (a
>    string nunca bate com nada, então nunca teria efeito) mas incorreto e confunde quem ler
>    o código depois — meu adapter `real.ts`'s `mapStatus` já trata `RECEIVED_IN_CASH`
>    corretamente como valor de STATUS (não mexer nisso), só a entrada errada no Set de
>    EVENTOS do webhook-handler precisa sair.
>
> 2. **`decode()` em `real.ts` lê campos no lugar errado — bug real, não cosmético.**
>    Implementei assumindo que a resposta de `POST /v3/pix/qrCodes/decode` traria
>    `name`/`bankName` no nível raiz. O schema real (`PixQrCodeDecodeResponseDTO`,
>    confirmado via MCP) não tem esses campos no raiz — o nome/instituição do recebedor
>    ficam aninhados em `receiver: { name, ispbName, ispb, tradingName, cpfCnpj,
>    personType, accountType }`. Resultado: hoje `beneficiaryName` e `institution` SEMPRE
>    voltam vazio/null pra qualquer decode via Asaas — quebra a tela de confirmação
>    "Enviando pra: [nome]" no fluxo de Enviar com copia-e-cola. `amountCents` (`value`,
>    raiz) e `pixKey` (raiz) já estavam certos, não mexer nesses. `city` genuinamente não
>    existe na resposta da Asaas (nem aninhado) — `null` já é a resposta certa/honesta pra
>    esse campo, não é bug.
>
> Verificado também (sem achado, confere): `pixQrCode` (`payload`/`encodedImage`),
> `finance/balance` (`balance`), `customers` create/find (já validado na fase de design),
> status de pagamento/transferência no `mapStatus`, e `transfer.externalReference` (campo
> real e documentado em `TransferSaveRequestDTO`/`TransferGetResponseDTO` — o exemplo JSON
> da doc de webhook só omite por ser um exemplo ilustrativo reaproveitado, não indica que o
> campo não é enviado).

**Files:**
- Modify: `src/lib/payments/asaas/webhook-handler.ts`
- Modify: `src/lib/payments/asaas/real.ts`
- Test: `src/lib/payments/asaas/real.test.ts` (atualizar/adicionar caso de `decode` com a resposta real da Asaas)

**Interfaces:** nenhuma mudança de assinatura — só correção de mapeamento de campos internos.

- [ ] **Step 1: Atualizar o teste de `decode` em `real.test.ts`** com a resposta REAL da Asaas (schema `PixQrCodeDecodeResponseDTO` confirmado via MCP):

```ts
it('decode mapeia campos (formato real: receiver aninhado)', async () => {
  const fetchImpl = vi.fn().mockResolvedValueOnce(
    jsonResponse(200, {
      payload: '000201...',
      value: 10.5,
      pixKey: 'k@x.com',
      receiver: { name: 'Loja X', ispbName: 'Banco Exemplo', ispb: '00000000' },
    }),
  );
  const asaas = createRealAsaas({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
  const d = await asaas.decode('000201...');
  expect(d.beneficiaryName).toBe('Loja X');
  expect(d.institution).toBe('Banco Exemplo');
  expect(d.amountCents).toBe(1050);
  expect(d.pixKey).toBe('k@x.com');
  expect(d.city).toBeNull(); // Asaas não retorna cidade no decode — null é a resposta correta
});
```

> Isso SUBSTITUI o teste de `decode` existente (que assumia `payment: {...}` aninhado errado
> e `name`/`bankName` no raiz) — remover o antigo, não deixar os dois.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/payments/asaas/real.test.ts -t "decode"`
Expected: FAIL — `beneficiaryName`/`institution` vêm `''`/`null` com a implementação atual

- [ ] **Step 3: Corrigir `decode()` em `real.ts`**

Trocar:

```ts
    async decode(copyPaste: string): Promise<DecodeResult> {
      const json = await http.post('/pix/qrCodes/decode', { payload: copyPaste });
      // Resposta traz os dados do recebedor em `payment` (conferir na sandbox; se vier
      // achatado na raiz, o fallback `json` cobre).
      const p = (json.payment ?? json) as Record<string, unknown>;
      return {
        beneficiaryName: String(p.name ?? p.beneficiaryName ?? ''),
        city: p.city != null ? String(p.city) : null,
        amountCents: p.value != null ? toCents(p.value) : null,
        pixKey: p.pixKey != null ? String(p.pixKey) : null,
        institution: p.bankName != null ? String(p.bankName) : null,
      };
    },
```

por (campos confirmados contra `PixQrCodeDecodeResponseDTO` real — `receiver` aninhado, `value`/`pixKey` no raiz, sem `city`):

```ts
    async decode(copyPaste: string): Promise<DecodeResult> {
      const json = await http.post('/pix/qrCodes/decode', { payload: copyPaste });
      const receiver = (json.receiver ?? {}) as Record<string, unknown>;
      return {
        beneficiaryName: String(receiver.name ?? ''),
        // Asaas não retorna cidade do recebedor no decode — null é o valor honesto, não um gap nosso.
        city: null,
        amountCents: json.value != null ? toCents(json.value) : null,
        pixKey: json.pixKey != null ? String(json.pixKey) : null,
        institution: receiver.ispbName != null ? String(receiver.ispbName) : (receiver.name != null ? String(receiver.name) : null),
      };
    },
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/lib/payments/asaas/real.test.ts`
Expected: PASS (todos os 8 casos, incluindo o de decode atualizado)

- [ ] **Step 5: Corrigir `webhook-handler.ts`**

Trocar:

```ts
const PAID_EVENTS = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED_IN_CASH']);
```

por (remove a entrada que não é um evento real da Asaas — `RECEIVED_IN_CASH` é status, não evento; pagamento em dinheiro já dispara `PAYMENT_RECEIVED` normalmente):

```ts
/** Eventos que indicam cobrança liquidada (confirmado contra docs.asaas.com/docs/payment-events).
 *  Pagamento em dinheiro NÃO tem evento próprio — dispara PAYMENT_RECEIVED normal, só com
 *  billingType/status "RECEIVED_IN_CASH" dentro do objeto payment (já tratado em mapStatus). */
const PAID_EVENTS = new Set(['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED']);
```

- [ ] **Step 6: Typecheck + regressão do webhook**

Run: `npx tsc --noEmit && npx vitest run src/lib/payments/asaas`
Expected: tsc limpo; todos os testes de `src/lib/payments/asaas` passam (customers, real, webhook-handler)

- [ ] **Step 7: Commit**

```bash
git add src/lib/payments/asaas/webhook-handler.ts src/lib/payments/asaas/real.ts src/lib/payments/asaas/real.test.ts
git commit -m "fix(asaas): corrige decode() (receiver aninhado, não raiz) e remove evento de webhook inexistente, verificado contra schema OpenAPI real da Asaas"
```
