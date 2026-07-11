# Chave Pix Temporária Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pool de chaves Pix EVP reais (Asaas `/v3/pix/addressKeys`) atribuídas a um usuário por sessão de 20 minutos; todo Pix liquidado na chave durante a sessão é conciliado e creditado na carteira Asaas do usuário, com exclusão assíncrona da chave ao fim da sessão (nunca reutilizada).

**Architecture:** Reaproveita 100% da infraestrutura Asaas já existente (adapter `PixProvider`, `provider-credentials`, `webhook_eventos`, `ledger.creditCashIn`, `platform_settings`). Adiciona: (1) cliente HTTP de address-keys + pix-transactions (`src/lib/payments/asaas/address-keys.ts`, mesmo padrão de `customers.ts`); (2) 3 tabelas novas (`temporary_pix_keys`, `temporary_pix_sessions`, `temporary_pix_key_receipts`); (3) serviço de pool com máquina de estados (`src/services/temporary-pix-key-pool.ts`); (4) extensão do webhook global Asaas já existente (`webhook-handler.ts`) pra rotear pagamentos diretos-na-chave; (5) 1 cron QStash rodando a cada minuto pra manutenção do pool (repor, ativar, expirar, excluir).

**Tech Stack:** TanStack Start (server functions + file routes), Drizzle ORM/Postgres (Neon), zod, vitest, QStash (agendamento).

**Spec:** `docs/superpowers/specs/2026-07-10-chave-pix-temporaria-design.md` — ler antes de começar.

## Global Constraints

- Gerenciador de pacotes: **pnpm**. Testes: `pnpm test` (vitest run) ou `npx vitest run <arquivo>`.
- **Baseline de testes pré-existente: 17 falhas e 825 skips SEM nenhuma mudança.** Skips = suites que precisam de `DATABASE_URL`. Não confundir com regressão.
- Toda quantia monetária interna em **centavos inteiros** (sem float). A API da Asaas usa reais decimais — converter só na borda do adapter (`toCents`/`toReais` já existem em `src/lib/payments/asaas/real.ts`).
- Mensagens de erro voltadas ao usuário em **PT-BR**. Códigos de erro em SCREAMING_SNAKE.
- Server functions usam **dynamic import** dentro do handler (padrão do repo).
- Testes de DB: `ensureMigrated()` no `beforeAll`, `truncateAll()` no `beforeEach` (`src/test/db.ts`). `truncateAll()` já trunca `platform_settings`, `asaas_customers`, `webhook_eventos` — **adicionar as 3 tabelas novas desta feature na lista de `truncateAll()` na Task 1**, senão os testes de outras suítes vão vazar dados entre execuções.
- **Prod não roda migrations no deploy** (Vercel). Migration nova exige rodar manualmente `DATABASE_URL=... npx tsx src/db/migrate.ts` pós-deploy.
- Commits: conventional commits em PT-BR, mensagem curta. Sufixo `Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>`.
- **Credenciais Asaas já resolvidas via `src/services/provider-credentials.ts`** (`getCredential(db, 'asaas', 'API_KEY'|'BASE_URL'|'WEBHOOK_TOKEN')`, banco vence sobre env var). Não criar env vars novas de credencial — só as de configuração operacional da feature (TTL, pool, intervalos), que são estáticas por natureza (redeploy pra mudar é aceitável, spec §19).
- **Feature flag em 2 camadas**: `TEMP_PIX_KEY_ENABLED` (env var, default ausente = desligado — kill switch de deploy, exige redeploy pra ligar) **E** `platformSettings.tempPixKeyEnabled` (toggle DB, admin liga/desliga em runtime sem redeploy). As duas precisam estar "on" pra qualquer usuário conseguir gerar chave. Isso implementa a exigência do spec §19 (`TEMP_PIX_KEY_ENABLED=false` até validação) sem abrir mão do padrão já usado no repo pra toggles operacionais (`assertWalletEnabled`).
- **Política de tarifa (spec §21, decidida pelo usuário)**: a tarifa é **repassada ao usuário dono da chave**, com **schedule próprio e dedicado** (`percentBps` + `fixedCents`), configurável em Admin → Taxas → Chave Temporária (Task 2b) — não reusa o schedule de cash-in normal da carteira Asaas, e não é o `chargedFeeValue` real da Asaas. `netAmountCents` creditado ao usuário = `grossAmountCents - platformFeeCents` (`platformFeeCents` calculado com `cashInFace()`, mesma função de `src/domain/fee/fee-engine.ts`, aplicada sobre o valor bruto recebido — análogo ao `feeMode: 'absorb'` de `cobranca.functions.ts`, só que aqui é o schedule da PLATAFORMA que o usuário absorve, não o custo do provedor). O custo real da Asaas (`transaction.chargedFeeValue`) é registrado à parte, em `custoGatewayCents`, só para bookkeeping de margem — nunca é ele que é descontado do usuário. **Sem validação automática de margem**: o custo real da Asaas varia por transação e não é conhecido no momento em que o admin configura o schedule; se o admin configurar uma tarifa abaixo do custo real, a margem fica negativa silenciosamente — Task 2b documenta isso como responsabilidade operacional do admin, não trava o save.
- **Política de Pix tardio (spec §9.3, §19)**: só a política `CREDIT_ORIGINAL_USER` é implementada (é o único default documentado no spec) — creditar ao usuário original enquanto a chave ainda não estiver `RETIRED`; depois de `RETIRED`, ainda creditar ao usuário original (histórico nunca é apagado) mas classificar como `LATE_AFTER_EXPIRATION` pra auditoria. Não construir motor de política plugável para hipóteses não especificadas.
- **Sem fila de mensagens dedicada no repo.** Onde o spec pede "outbox transacional", usar o padrão já estabelecido em `processCobrancaWebhook` (`src/services/cobranca.ts`): dedupe (`INSERT INTO webhook_eventos ... ON CONFLICT DO NOTHING`) e crédito na MESMA `db.transaction`, processado sincronamente dentro do handler HTTP do webhook (sem fila assíncrona). Replicar esse padrão exato para o crédito de chave temporária.
- **Sem lock distribuído no repo** (nem Redis nem `pg_advisory_lock`). Concorrência é resolvida com UPDATEs condicionais atômicos (padrão já usado em `debitCashOut`) e `UPDATE ... WHERE id = (SELECT ... FOR UPDATE SKIP LOCKED LIMIT 1)`. Seguir o mesmo padrão para reserva de chave e para o rate-limit de 65s entre criações (CAS via `ON CONFLICT DO UPDATE ... WHERE`).
- **Cron**: `vercel.json` só suporta cron diário no plano atual (ver `TARGETS` em `src/routes/api/admin/registrar-schedules.ts`) — jobs mais frequentes rodam via **QStash schedule** registrado por aquele endpoint admin, não pelo `vercel.json`. Esta feature precisa de granularidade de minuto — adicionar 1 entrada em `TARGETS` com cron `*/1 * * * *`.
- Union de carteiras: usar sempre `WalletId` de `src/lib/payments/types.ts` — não reintroduzir union solta.
- Nomes de tabela/coluna novos em inglês (segue o padrão mais recente do repo: `withdrawal_pix_keys`, `asaas_customers`, `provider_credentials`, `boleto_cobrancas` — não o padrão antigo em português de `contas`/`transacoes`).

---

### Task 1: Schema Drizzle + migration 0068

**Files:**
- Create: `src/db/schema/temporary-pix-keys.ts`
- Create: `src/db/schema/temporary-pix-sessions.ts`
- Create: `src/db/schema/temporary-pix-key-receipts.ts`
- Modify: `src/db/schema/platform-settings.ts`
- Modify: `src/db/schema/index.ts`
- Create: `migrations/0068_temporary_pix_keys.sql`
- Modify: `migrations/meta/_journal.json`
- Modify: `src/test/db.ts` (`truncateAll`)

**Interfaces:**
- Produces: tabelas `temporaryPixKeys`, `temporaryPixSessions`, `temporaryPixKeyReceipts` (drizzle); colunas `platformSettings.tempPixKeyEnabled` / `platformSettings.tempPixKeyLastCreateAttemptAt`.

- [ ] **Step 1: Criar `src/db/schema/temporary-pix-keys.ts`**

```ts
import { pgTable, uuid, text, timestamp, integer, boolean, pgEnum, index, uniqueIndex, check } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export const temporaryPixKeyStatus = pgEnum('temporary_pix_key_status', [
  'CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING',
  'DELETION_REQUESTED', 'DELETED', 'RETIRED', 'ERROR',
]);

/**
 * Pool de EVPs reais da Asaas (spec §5.1, §6.1). Uma linha nunca é apagada — mesmo depois
 * de RETIRED, o registro permanece pra conciliação/auditoria e pra localizar Pix tardios
 * (assigned_user_id só é limpo quando o status sai da família ASSIGNED/EXPIRING/... — ver
 * CHECK abaixo). Uma chave que chegou a ASSIGNED jamais volta pra AVAILABLE nem é entregue
 * a outro usuário (regra fundamental do spec §5.2).
 */
export const temporaryPixKeys = pgTable('temporary_pix_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerKeyId: text('provider_key_id').unique(),
  pixKey: text('pix_key').unique(),
  status: temporaryPixKeyStatus('status').notNull().default('CREATING'),

  assignedUserId: uuid('assigned_user_id').references(() => users.id),
  // Denormalizado (sem FK): a fonte de verdade da sessão é temporary_pix_sessions.temporary_pix_key_id.
  // Evita FK circular entre as duas tabelas.
  assignedSessionId: uuid('assigned_session_id'),

  providerStatus: text('provider_status'),
  canBeDeleted: boolean('can_be_deleted'),
  cannotBeDeletedReason: text('cannot_be_deleted_reason'),

  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  activatedAt: timestamp('activated_at', { withTimezone: true }),
  assignedAt: timestamp('assigned_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  deletionRequestedAt: timestamp('deletion_requested_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  retiredAt: timestamp('retired_at', { withTimezone: true }),

  createAttempts: integer('create_attempts').notNull().default(0),
  deleteAttempts: integer('delete_attempts').notNull().default(0),
  lastErrorCode: text('last_error_code'),
  lastErrorMessage: text('last_error_message'),
}, (t) => ({
  available: index('temp_keys_available_idx').on(t.status, t.activatedAt),
  expiring: index('temp_keys_expiry_idx').on(t.expiresAt),
  byUser: index('temp_keys_user_idx').on(t.assignedUserId, t.status),
  assignedFieldsConsistent: check(
    'temp_keys_assigned_fields_consistent',
    sql`(${t.status} IN ('ASSIGNED','EXPIRING','DELETION_REQUESTED','DELETED','RETIRED')) OR (${t.assignedUserId} IS NULL AND ${t.assignedSessionId} IS NULL)`,
  ),
}));

export type TemporaryPixKey = typeof temporaryPixKeys.$inferSelect;
```

> Nota: `uniqueIndex` importado mas não usado neste arquivo — remover do import se o linter reclamar (o unique de `pixKey`/`providerKeyId` já vem do `.unique()` inline).

- [ ] **Step 2: Criar `src/db/schema/temporary-pix-sessions.ts`**

```ts
import { pgTable, uuid, timestamp, text, pgEnum, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { temporaryPixKeys } from './temporary-pix-keys';

export const temporaryPixSessionStatus = pgEnum('temporary_pix_session_status', [
  'ACTIVE', 'CLOSING', 'CLOSED', 'FAILED',
]);

export const temporaryPixSessions = pgTable('temporary_pix_sessions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  temporaryPixKeyId: uuid('temporary_pix_key_id').notNull().unique().references(() => temporaryPixKeys.id),
  status: temporaryPixSessionStatus('status').notNull().default('ACTIVE'),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  closeReason: text('close_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  // Uma sessão ativa (ou em fechamento) por usuário — impede múltiplas sessões simultâneas (spec §7.3).
  uniqActivePerUser: uniqueIndex('uniq_active_temp_pix_session_per_user')
    .on(t.userId)
    .where(sql`${t.status} IN ('ACTIVE','CLOSING')`),
}));

export type TemporaryPixSession = typeof temporaryPixSessions.$inferSelect;
```

- [ ] **Step 3: Criar `src/db/schema/temporary-pix-key-receipts.ts`**

```ts
import { pgTable, uuid, text, timestamp, bigint, pgEnum, index, jsonb } from 'drizzle-orm/pg-core';
import { users } from './users';
import { temporaryPixKeys } from './temporary-pix-keys';
import { temporaryPixSessions } from './temporary-pix-sessions';
import { transacoes } from './transacoes';

export const temporaryPixReceiptClassification = pgEnum('temporary_pix_receipt_classification', [
  'VALID_IN_WINDOW', 'VALID_DURING_DELETION_GRACE', 'LATE_AFTER_EXPIRATION', 'ORPHAN_KEY',
]);

/**
 * Um Pix recebido numa chave temporária (spec §6.4). temporaryPixKeyId/userId ficam NULL
 * só no caso ORPHAN_KEY (addressKey não encontrada em nenhuma chave — histórico incluso).
 * transacaoId é preenchido quando o crédito no ledger é efetivado (creditCashIn) — pode
 * ficar NULL temporariamente se o crédito falhar após o receipt já ter sido inserido (job
 * de reconciliação, Task 11, repara esse caso).
 */
export const temporaryPixKeyReceipts = pgTable('temporary_pix_key_receipts', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerTransactionId: text('provider_transaction_id').notNull().unique(),
  endToEndId: text('end_to_end_id').notNull().unique(),

  temporaryPixKeyId: uuid('temporary_pix_key_id').references(() => temporaryPixKeys.id),
  temporaryPixSessionId: uuid('temporary_pix_session_id').references(() => temporaryPixSessions.id),
  userId: uuid('user_id').references(() => users.id),
  transacaoId: uuid('transacao_id').references(() => transacoes.id),

  addressKey: text('address_key').notNull(),
  grossAmountCents: bigint('gross_amount_cents', { mode: 'number' }).notNull(),
  // Custo REAL cobrado pela Asaas nesta transação (transaction.chargedFeeValue) — só
  // bookkeeping de margem, nunca descontado do usuário.
  providerFeeCents: bigint('provider_fee_cents', { mode: 'number' }).notNull().default(0),
  // Tarifa da PLATAFORMA (schedule dedicado, Task 2b) repassada ao usuário — é isso que
  // é descontado do bruto pra chegar em netAmountCents. Pode ser 0 se o admin nunca configurou.
  platformFeeCents: bigint('platform_fee_cents', { mode: 'number' }).notNull().default(0),
  netAmountCents: bigint('net_amount_cents', { mode: 'number' }).notNull(),
  effectiveAt: timestamp('effective_at', { withTimezone: true }),
  classification: temporaryPixReceiptClassification('classification').notNull(),
  rawTransaction: jsonb('raw_transaction').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('temp_pix_receipts_user_idx').on(t.userId, t.createdAt),
  byKey: index('temp_pix_receipts_key_idx').on(t.addressKey, t.createdAt),
  needsCredit: index('temp_pix_receipts_needs_credit_idx').on(t.transacaoId),
}));

export type TemporaryPixKeyReceipt = typeof temporaryPixKeyReceipts.$inferSelect;
```

- [ ] **Step 4: Adicionar colunas em `src/db/schema/platform-settings.ts`**

Adicionar ao `pgTable('platform_settings', {...})` existente (junto das outras colunas, sem tocar nas já existentes):

```ts
  // Feature flag da chave Pix temporária (spec 2026-07-10): precisa TAMBÉM de
  // process.env.TEMP_PIX_KEY_ENABLED === 'true' pra funcionar (kill switch de deploy).
  tempPixKeyEnabled: boolean('temp_pix_key_enabled').notNull().default(false),
  // CAS pro rate-limit de 65s entre criações de EVP (Task 2) — evita 2 workers criando
  // simultaneamente sem precisar de lock distribuído.
  tempPixKeyLastCreateAttemptAt: timestamp('temp_pix_key_last_create_attempt_at', { withTimezone: true }),
```

- [ ] **Step 5: Exportar em `src/db/schema/index.ts`** (ordem alfabética junto das outras, depois de `boleto-cobrancas`)

```ts
export * from './temporary-pix-keys';
export * from './temporary-pix-sessions';
export * from './temporary-pix-key-receipts';
```

- [ ] **Step 6: Criar `migrations/0068_temporary_pix_keys.sql`**

```sql
CREATE TYPE temporary_pix_key_status AS ENUM (
  'CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING',
  'DELETION_REQUESTED', 'DELETED', 'RETIRED', 'ERROR'
);

CREATE TABLE temporary_pix_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_key_id text UNIQUE,
  pix_key text UNIQUE,
  status temporary_pix_key_status NOT NULL DEFAULT 'CREATING',

  assigned_user_id uuid REFERENCES users(id),
  assigned_session_id uuid,

  provider_status text,
  can_be_deleted boolean,
  cannot_be_deleted_reason text,

  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz,
  assigned_at timestamptz,
  expires_at timestamptz,
  deletion_requested_at timestamptz,
  deleted_at timestamptz,
  retired_at timestamptz,

  create_attempts integer NOT NULL DEFAULT 0,
  delete_attempts integer NOT NULL DEFAULT 0,
  last_error_code text,
  last_error_message text,

  CONSTRAINT temp_keys_assigned_fields_consistent CHECK (
    (status IN ('ASSIGNED','EXPIRING','DELETION_REQUESTED','DELETED','RETIRED'))
    OR (assigned_user_id IS NULL AND assigned_session_id IS NULL)
  )
);

CREATE INDEX temp_keys_available_idx ON temporary_pix_keys (status, activated_at);
CREATE INDEX temp_keys_expiry_idx ON temporary_pix_keys (expires_at);
CREATE INDEX temp_keys_user_idx ON temporary_pix_keys (assigned_user_id, status);

CREATE TYPE temporary_pix_session_status AS ENUM ('ACTIVE', 'CLOSING', 'CLOSED', 'FAILED');

CREATE TABLE temporary_pix_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  temporary_pix_key_id uuid NOT NULL UNIQUE REFERENCES temporary_pix_keys(id),
  status temporary_pix_session_status NOT NULL DEFAULT 'ACTIVE',
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  closed_at timestamptz,
  close_reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uniq_active_temp_pix_session_per_user
  ON temporary_pix_sessions (user_id)
  WHERE status IN ('ACTIVE', 'CLOSING');

CREATE TYPE temporary_pix_receipt_classification AS ENUM (
  'VALID_IN_WINDOW', 'VALID_DURING_DELETION_GRACE', 'LATE_AFTER_EXPIRATION', 'ORPHAN_KEY'
);

CREATE TABLE temporary_pix_key_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_transaction_id text NOT NULL UNIQUE,
  end_to_end_id text NOT NULL UNIQUE,

  temporary_pix_key_id uuid REFERENCES temporary_pix_keys(id),
  temporary_pix_session_id uuid REFERENCES temporary_pix_sessions(id),
  user_id uuid REFERENCES users(id),
  transacao_id uuid REFERENCES transacoes(id),

  address_key text NOT NULL,
  gross_amount_cents bigint NOT NULL,
  provider_fee_cents bigint NOT NULL DEFAULT 0,
  platform_fee_cents bigint NOT NULL DEFAULT 0,
  net_amount_cents bigint NOT NULL,
  effective_at timestamptz,
  classification temporary_pix_receipt_classification NOT NULL,
  raw_transaction jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX temp_pix_receipts_user_idx ON temporary_pix_key_receipts (user_id, created_at);
CREATE INDEX temp_pix_receipts_key_idx ON temporary_pix_key_receipts (address_key, created_at);
CREATE INDEX temp_pix_receipts_needs_credit_idx ON temporary_pix_key_receipts (transacao_id);

ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS temp_pix_key_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS temp_pix_key_last_create_attempt_at timestamptz;
```

- [ ] **Step 7: Registrar em `migrations/meta/_journal.json`** — adicionar ao array `entries`, mesma estrutura das entradas existentes:

```json
  {
    "idx": 67,
    "version": "7",
    "when": 1783003700000,
    "tag": "0068_temporary_pix_keys",
    "breakpoints": true
  }
```

> Confira `idx`/`when` contra a última entrada real do arquivo antes de aplicar (`idx` deve ser `entries.length` antes desta adição; `when` deve ser maior que o da entrada anterior) — o valor acima assume que `0067_boletos` é a última (idx 66, when 1782903700000). Se surgiu migration mais nova nesse meio tempo, ajuste o número do arquivo `.sql` e desta entrada para o próximo disponível.

- [ ] **Step 8: Adicionar as 3 tabelas novas em `truncateAll()` (`src/test/db.ts`)**

```ts
  await testDb.execute(sql`
    TRUNCATE TABLE
      audit_log, webhook_eventos, verification_codes,
      treasury_withdrawals, asaas_customers, provider_credentials,
      temporary_pix_key_receipts, temporary_pix_sessions, temporary_pix_keys,
      ledger_entries, transacoes,
      contatos, tickets, notificacoes, security_keys, contas, users,
      user_fees, fee_config,
      api_nonces, api_tokens, api_apps,
      affiliate_commissions, affiliate_conversions, affiliate_clicks, affiliates,
      platform_settings,
      user_whatsapp_numbers, whatsapp_fee_config,
      reminder_send_log,
      mobile_refresh_tokens, login_attempts, verification_attempts,
      user_push_tokens, vendedores_destaque
    RESTART IDENTITY CASCADE;
  `);
```

> Ordem importa: as 3 tabelas novas referenciam `users`/`transacoes` — colocar ANTES de `contas, users` e `ledger_entries, transacoes` na lista não importa pra `TRUNCATE ... CASCADE` (CASCADE ignora ordem), mas mantenha a posição acima por legibilidade.

- [ ] **Step 9: Rodar typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 10: Validar migration no banco de teste**

Run: `npx vitest run src/lib/server/db.server.test.ts`
Expected: PASS (o `ensureMigrated` do setup aplica a migration nova; erro de SQL aparece aqui)

- [ ] **Step 11: Commit**

```bash
git add src/db/schema/temporary-pix-keys.ts src/db/schema/temporary-pix-sessions.ts src/db/schema/temporary-pix-key-receipts.ts src/db/schema/platform-settings.ts src/db/schema/index.ts migrations/0068_temporary_pix_keys.sql migrations/meta/_journal.json src/test/db.ts
git commit -m "feat(chave-pix-temporaria): schema de pool/sessão/recebimento (migration 0068)"
```

---

### Task 2: Config da feature + toggle + rate-limit CAS

**Files:**
- Create: `src/config/temporary-pix-key.ts`
- Modify: `src/services/platform-settings.ts`
- Test: `src/services/platform-settings.test.ts`

**Interfaces:**
- Consumes: `platformSettings.tempPixKeyEnabled`/`tempPixKeyLastCreateAttemptAt` (Task 1).
- Produces:
  - `TEMP_PIX_KEY_CONFIG: { ttlSeconds, poolTarget, poolMax, createIntervalSeconds, activationTimeoutSeconds, deletionTimeoutSeconds, dailyLimitPerUser }` (lidos de env com defaults do spec §19)
  - `isTempPixKeyEnvEnabled(): boolean`
  - `isTempPixKeyEnabled(db): Promise<boolean>` / `setTempPixKeyEnabled(db, enabled): Promise<void>`
  - `assertTempPixKeyEnabled(db): Promise<void>` — lança `DomainError(..., 'TEMP_PIX_KEY_DISABLED')`
  - `tryClaimTempPixKeyCreateSlot(db, intervalSeconds): Promise<boolean>` — CAS atômico

- [ ] **Step 1: Criar `src/config/temporary-pix-key.ts`**

```ts
function intEnv(name: string, def: number): number {
  const raw = process.env[name];
  if (!raw) return def;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : def;
}

/** Config operacional da chave Pix temporária (spec §7.1, §19). Estático por natureza —
 *  mudar exige redeploy, diferente do toggle liga/desliga (platform_settings, runtime). */
export const TEMP_PIX_KEY_CONFIG = {
  ttlSeconds: intEnv('TEMP_PIX_KEY_TTL_SECONDS', 1200),
  poolTarget: intEnv('TEMP_PIX_KEY_POOL_TARGET', 5),
  poolMax: intEnv('TEMP_PIX_KEY_POOL_MAX', 20),
  createIntervalSeconds: intEnv('TEMP_PIX_KEY_CREATE_INTERVAL_SECONDS', 65),
  activationTimeoutSeconds: intEnv('TEMP_PIX_KEY_ACTIVATION_TIMEOUT_SECONDS', 180),
  deletionTimeoutSeconds: intEnv('TEMP_PIX_KEY_DELETION_TIMEOUT_SECONDS', 600),
  dailyLimitPerUser: intEnv('TEMP_PIX_KEY_DAILY_LIMIT_PER_USER', 10),
};

/** Kill switch de deploy — precisa estar 'true' além do toggle admin (platform_settings). */
export function isTempPixKeyEnvEnabled(): boolean {
  return process.env.TEMP_PIX_KEY_ENABLED === 'true';
}
```

- [ ] **Step 2: Escrever testes que falham** (adicionar ao `src/services/platform-settings.test.ts` existente)

```ts
import {
  isTempPixKeyEnabled,
  setTempPixKeyEnabled,
  assertTempPixKeyEnabled,
  tryClaimTempPixKeyCreateSlot,
} from '@/services/platform-settings';

describe('chave pix temporária — toggle e rate-limit', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sem configuração salva, vem desativado por padrão', async () => {
    expect(await isTempPixKeyEnabled(testDb)).toBe(false);
  });

  it('setTempPixKeyEnabled liga e desliga a flag', async () => {
    await setTempPixKeyEnabled(testDb, true);
    expect(await isTempPixKeyEnabled(testDb)).toBe(true);
    await setTempPixKeyEnabled(testDb, false);
    expect(await isTempPixKeyEnabled(testDb)).toBe(false);
  });

  it('assertTempPixKeyEnabled lança TEMP_PIX_KEY_DISABLED quando desligado', async () => {
    await expect(assertTempPixKeyEnabled(testDb)).rejects.toMatchObject({ code: 'TEMP_PIX_KEY_DISABLED' });
    await setTempPixKeyEnabled(testDb, true);
    await expect(assertTempPixKeyEnabled(testDb)).resolves.toBeUndefined();
  });

  it('tryClaimTempPixKeyCreateSlot: primeira chamada sempre ganha (sem linha global ainda)', async () => {
    expect(await tryClaimTempPixKeyCreateSlot(testDb, 65)).toBe(true);
  });

  it('tryClaimTempPixKeyCreateSlot: segunda chamada dentro do intervalo perde', async () => {
    expect(await tryClaimTempPixKeyCreateSlot(testDb, 65)).toBe(true);
    expect(await tryClaimTempPixKeyCreateSlot(testDb, 65)).toBe(false);
  });

  it('tryClaimTempPixKeyCreateSlot: com intervalo 0 sempre ganha (regressão de teste, simula tempo passado)', async () => {
    expect(await tryClaimTempPixKeyCreateSlot(testDb, 65)).toBe(true);
    expect(await tryClaimTempPixKeyCreateSlot(testDb, 0)).toBe(true);
  });
});
```

- [ ] **Step 3: Rodar e ver falhar**

Run: `npx vitest run src/services/platform-settings.test.ts -t "chave pix temporária"`
Expected: FAIL — funções não existem

- [ ] **Step 4: Implementar em `src/services/platform-settings.ts`** (adicionar, sem tocar no resto do arquivo)

```ts
import { sql } from 'drizzle-orm';

/** Sem linha 'global' ainda = desativado por padrão. */
export async function isTempPixKeyEnabled(db: DB): Promise<boolean> {
  const [r] = await db.select({ v: platformSettings.tempPixKeyEnabled }).from(platformSettings).where(eq(platformSettings.id, 'global'));
  return r?.v ?? false;
}

export async function setTempPixKeyEnabled(db: DB, enabled: boolean): Promise<void> {
  const values = { id: 'global' as const, tempPixKeyEnabled: enabled, updatedAt: new Date() };
  await db.insert(platformSettings).values(values)
    .onConflictDoUpdate({ target: platformSettings.id, set: { tempPixKeyEnabled: enabled, updatedAt: new Date() } });
}

export async function assertTempPixKeyEnabled(db: DB): Promise<void> {
  if (!(await isTempPixKeyEnabled(db))) {
    throw new DomainError('A chave Pix temporária está temporariamente indisponível.', 'TEMP_PIX_KEY_DISABLED');
  }
}

/** CAS atômico: só "ganha" o slot de criação se a última tentativa foi há mais de
 *  `intervalSeconds`, ou nunca houve tentativa. Sem lock distribuído no repo — este
 *  UPDATE condicional (via ON CONFLICT ... WHERE) é o substituto, mesmo espírito do
 *  UPDATE condicional de `debitCashOut` em ledger.ts. */
export async function tryClaimTempPixKeyCreateSlot(db: DB, intervalSeconds: number): Promise<boolean> {
  const rows = await db.execute(sql`
    INSERT INTO platform_settings (id, temp_pix_key_last_create_attempt_at, updated_at)
    VALUES ('global', now(), now())
    ON CONFLICT (id) DO UPDATE
      SET temp_pix_key_last_create_attempt_at = now(), updated_at = now()
      WHERE platform_settings.temp_pix_key_last_create_attempt_at IS NULL
         OR platform_settings.temp_pix_key_last_create_attempt_at <= now() - (${intervalSeconds} || ' seconds')::interval
    RETURNING id
  `) as unknown as Array<{ id: string }>;
  return rows.length > 0;
}
```

> ATENÇÃO: igual observado no plano da carteira Asaas — `setKycEnabled`/`setWalletSettings` fazem upsert com `set: values` completo; aqui usei `set` explícito só com os 2 campos que essa função deve tocar, pra não sobrescrever `walletAsaasEnabled` etc. em caso de linha concorrente. Confirme lendo o arquivo atual antes de colar.

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run src/services/platform-settings.test.ts`
Expected: PASS (todos, incluindo os pré-existentes de KYC/wallet)

- [ ] **Step 6: Commit**

```bash
git add src/config/temporary-pix-key.ts src/services/platform-settings.ts src/services/platform-settings.test.ts
git commit -m "feat(chave-pix-temporaria): config + toggle 2 camadas + rate-limit CAS"
```

---

### Task 2b: Fee schedule dedicado da chave temporária (admin-configurável)

> **Decisão do usuário (revisão pós-plano)**: a tarifa NÃO é absorvida pela LaranjaPay — é
> repassada ao usuário, com um schedule PRÓPRIO (não o mesmo cash-in da carteira Asaas normal),
> configurável em Admin → Taxas. Esta task cria esse schedule antes da Task 7 (crédito) precisar dele.

**Files:**
- Modify: `src/services/fee.ts`
- Test: `src/services/fee.test.ts`
- Modify: `src/lib/api/admin-taxas.functions.ts`
- Modify: `src/routes/admin.taxas.tsx`

**Interfaces:**
- Consumes: `feeConfig` (tabela existente, `src/db/schema/fees.ts` — reaproveitada com `id = 'temp_pix_key'`, sem migration nova: `id` já é `text` livre), `FeeSchedule`/`validarSchedule` (`src/services/fee.ts`, `src/domain/fee/fee-config.ts`).
- Produces:
  - `TEMP_PIX_KEY_FEE_ID = 'temp_pix_key'` (constante interna, não exportada)
  - `getTempPixKeyFeeSchedule(db: AnyDb): Promise<FeeSchedule>` — sem linha configurada, retorna `DEFAULT_FEE_CONFIG.cashIn` (2% + R$0,50, mesmo default usado pelo resto do produto)
  - `setTempPixKeyFeeSchedule(db: AnyDb, schedule: FeeSchedule): Promise<void>` — valida com `validarSchedule` (já existe no arquivo), zera `cashOut*`/`supplier*` (não usados por esta feature)
  - `getTempPixKeyFeeScheduleFn` / `setTempPixKeyFeeScheduleFn` (admin server functions)

- [ ] **Step 1: Escrever testes que falham** (adicionar ao `src/services/fee.test.ts` existente — ler o arquivo antes pra seguir o setup/imports já usados pelos testes de `getWalletFeeConfig`/`setWalletFeeConfig`)

```ts
import { getTempPixKeyFeeSchedule, setTempPixKeyFeeSchedule } from './fee';
import { DEFAULT_FEE_CONFIG } from '@/domain/fee/fee-config';

describe('temp pix key fee schedule', () => {
  it('sem configuração salva, cai no default do produto (2% + R$0,50)', async () => {
    expect(await getTempPixKeyFeeSchedule(testDb)).toEqual(DEFAULT_FEE_CONFIG.cashIn);
  });

  it('setTempPixKeyFeeSchedule grava e getTempPixKeyFeeSchedule reflete', async () => {
    await setTempPixKeyFeeSchedule(testDb, { percentBps: 300, fixedCents: 100 });
    expect(await getTempPixKeyFeeSchedule(testDb)).toEqual({ percentBps: 300, fixedCents: 100 });
  });

  it('setTempPixKeyFeeSchedule rejeita percentBps/fixedCents inválidos (reusa validarSchedule)', async () => {
    await expect(setTempPixKeyFeeSchedule(testDb, { percentBps: -1, fixedCents: 0 })).rejects.toMatchObject({ code: 'INVALID_FEE' });
    await expect(setTempPixKeyFeeSchedule(testDb, { percentBps: 0, fixedCents: -1 })).rejects.toMatchObject({ code: 'INVALID_FEE' });
  });

  it('não interfere no fee_config global nem no de outras carteiras (id isolado)', async () => {
    await setTempPixKeyFeeSchedule(testDb, { percentBps: 999, fixedCents: 999 });
    const { getGlobalFeeConfig, getWalletFeeConfig } = await import('./fee');
    expect((await getGlobalFeeConfig(testDb)).cashIn).toEqual(DEFAULT_FEE_CONFIG.cashIn);
    expect(await getWalletFeeConfig(testDb, 'asaas')).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/fee.test.ts -t "temp pix key fee"`
Expected: FAIL — `getTempPixKeyFeeSchedule is not a function`

- [ ] **Step 3: Implementar em `src/services/fee.ts`** (adicionar ao fim do arquivo, sem tocar no resto)

```ts
const TEMP_PIX_KEY_FEE_ID = 'temp_pix_key';

/** Schedule DEDICADO da chave Pix temporária — não é o cash-in da carteira Asaas normal
 *  (spec §21, decisão: repassar ao usuário com tarifa própria, configurável em Admin → Taxas).
 *  Sem linha configurada ainda, cai no default do produto (mesmo DEFAULT_FEE_CONFIG.cashIn
 *  usado por getGlobalFeeConfig) — nunca fica em 0/0 "por acidente" antes do admin mexer. */
export async function getTempPixKeyFeeSchedule(db: AnyDb): Promise<FeeSchedule> {
  const [r] = await db.select({
    percentBps: feeConfig.cashInPercentBps,
    fixedCents: feeConfig.cashInFixedCents,
  }).from(feeConfig).where(eq(feeConfig.id, TEMP_PIX_KEY_FEE_ID));
  return r ?? DEFAULT_FEE_CONFIG.cashIn;
}

/** cashOut/supplier* não fazem sentido pra esta feature (só recebimento, sem saque nem
 *  custo de fornecedor estimado — o custo real da Asaas vem direto de transaction.chargedFeeValue,
 *  não de um schedule) — gravados como 0 pra satisfazer as colunas NOT NULL de fee_config. */
export async function setTempPixKeyFeeSchedule(db: AnyDb, schedule: FeeSchedule): Promise<void> {
  validarSchedule(schedule.percentBps, schedule.fixedCents);
  const values = {
    id: TEMP_PIX_KEY_FEE_ID,
    cashInPercentBps: schedule.percentBps,
    cashInFixedCents: schedule.fixedCents,
    cashOutPercentBps: 0,
    cashOutFixedCents: 0,
    supplierCashInPercentBps: 0,
    supplierCashInFixedCents: 0,
    supplierCashOutPercentBps: 0,
    supplierCashOutFixedCents: 0,
    updatedAt: new Date(),
  };
  await db.insert(feeConfig).values(values).onConflictDoUpdate({ target: feeConfig.id, set: values });
}
```

> Import `FeeSchedule`/`DEFAULT_FEE_CONFIG` de `@/domain/fee/fee-config` — confirme se já estão importados no topo do arquivo (o arquivo já importa `DEFAULT_FEE_CONFIG` e `FeeConfig`; `FeeSchedule` pode precisar ser adicionado ao import existente).

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/fee.test.ts`
Expected: PASS (todos, incluindo os pré-existentes de wallet/global fee)

- [ ] **Step 5: Server functions admin** — estender `src/lib/api/admin-taxas.functions.ts` (mesmo padrão de `getWalletFeeConfigFn`/`setWalletFeeConfigFn` já no arquivo — reusar o `schedule` zod já definido no topo do arquivo em vez de redeclarar)

```ts
export const getTempPixKeyFeeScheduleFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getTempPixKeyFeeSchedule } = await import('@/services/fee');
    return getTempPixKeyFeeSchedule(getDb());
  });

export const setTempPixKeyFeeScheduleFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(schedule)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setTempPixKeyFeeSchedule } = await import('@/services/fee');
    await setTempPixKeyFeeSchedule(getDb(), data);
    await audit(context, 'admin.fees.temp_pix_key', 'temp_pix_key');
    return { ok: true as const };
  });
```

> `schedule` (zod `{ percentBps, fixedCents }`) já está declarado no topo do arquivo (usado por `config`) — não redeclarar.

- [ ] **Step 6: UI admin** — em `src/routes/admin.taxas.tsx`, adicionar uma seção "Chave Pix Temporária" com 2 campos (percentual em %, fixo em R$) e um botão salvar, seguindo o MESMO padrão visual/de estado (`useState`/`mutate`) já usado pela seção da carteira Asaas naquele arquivo — ler o arquivo primeiro pra replicar o componente de input de schedule já existente (provavelmente reutilizável direto, já que é o mesmo shape `{ percentBps, fixedCents }`). Ao lado do campo, um texto fixo: "Tarifa cobrada do usuário sobre o valor recebido na chave temporária. Custo real da Asaas é absorvido pela LaranjaPay como margem — configure acima do custo esperado."

- [ ] **Step 7: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 8: Testar manualmente no browser**

Abrir `/admin/taxas` logado como admin, confirmar que a seção "Chave Pix Temporária" aparece, salva, e persiste após reload.

- [ ] **Step 9: Commit**

```bash
git add src/services/fee.ts src/services/fee.test.ts src/lib/api/admin-taxas.functions.ts src/routes/admin.taxas.tsx
git commit -m "feat(chave-pix-temporaria): fee schedule dedicado (admin-configurável)"
```

---

### Task 3: Cliente Asaas de address-keys + pix-transactions

**Files:**
- Create: `src/lib/payments/asaas/address-keys.ts`
- Test: `src/lib/payments/asaas/address-keys.test.ts`
- Modify: `src/lib/payments/asaas/mock.ts`
- Modify: `src/lib/payments/instance.ts`

**Interfaces:**
- Consumes: `createAsaasHttp` (`http.ts`, já tem `get`/`post`/`del`).
- Produces:
  - `interface AsaasAddressKey { id: string; key: string; type: string; status: string; canBeDeleted: boolean; cannotBeDeletedReason: string | null }`
  - `interface AsaasPixTransaction { id: string; endToEndIdentifier: string; value: number; effectiveDate: string | null; status: string; type: string; originType: string; addressKey: string | null; chargedFeeValue: number }`
  - `interface AsaasAddressKeysClient { create(): Promise<AsaasAddressKey>; get(providerKeyId: string): Promise<AsaasAddressKey>; list(): Promise<AsaasAddressKey[]>; delete(providerKeyId: string): Promise<{ status: string }>; getPixTransaction(id: string): Promise<AsaasPixTransaction> }`
  - `createAsaasAddressKeys(cfg: AsaasHttpConfig): AsaasAddressKeysClient`
  - `getAsaasAddressKeys(): Promise<AsaasAddressKeysClient>` (em `instance.ts`, mesmo padrão de `getAsaasCustomers`)

- [ ] **Step 1: Escrever testes que falham** (`src/lib/payments/asaas/address-keys.test.ts`)

```ts
import { describe, it, expect, vi } from 'vitest';
import { createAsaasAddressKeys } from './address-keys';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

const CFG = { baseUrl: 'https://api-sandbox.asaas.com/v3', apiKey: 'test-key' };

describe('asaas address-keys client', () => {
  it('create envia POST /pix/addressKeys type EVP e retorna a chave', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {
      id: 'a33047b1-fb19', key: 'b6295ee1-f054', type: 'EVP', status: 'ACTIVE',
      canBeDeleted: true, cannotBeDeletedReason: null,
    }));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const key = await client.create();
    expect(key).toEqual({
      id: 'a33047b1-fb19', key: 'b6295ee1-f054', type: 'EVP', status: 'ACTIVE',
      canBeDeleted: true, cannotBeDeletedReason: null,
    });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe('https://api-sandbox.asaas.com/v3/pix/addressKeys');
    expect(JSON.parse(init.body)).toEqual({ type: 'EVP' });
  });

  it('get consulta por id', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {
      id: 'k1', key: 'evp1', type: 'EVP', status: 'AWAITING_ACTIVATION', canBeDeleted: false, cannotBeDeletedReason: 'x',
    }));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const key = await client.get('k1');
    expect(key.status).toBe('AWAITING_ACTIVATION');
    expect(String(fetchImpl.mock.calls[0][0])).toContain('/pix/addressKeys/k1');
  });

  it('list retorna array de data', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {
      data: [{ id: 'k1', key: 'evp1', type: 'EVP', status: 'ACTIVE', canBeDeleted: true, cannotBeDeletedReason: null }],
    }));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const keys = await client.list();
    expect(keys).toHaveLength(1);
    expect(keys[0].id).toBe('k1');
  });

  it('delete chama DELETE e retorna status', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { id: 'k1', status: 'AWAITING_DELETION' }));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const r = await client.delete('k1');
    expect(r).toEqual({ status: 'AWAITING_DELETION' });
    expect(fetchImpl.mock.calls[0][1].method).toBe('DELETE');
  });

  it('getPixTransaction consulta /pix/transactions/{id} e mapeia campos', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, {
      id: 'tx1', endToEndIdentifier: 'E0041...', value: 50.0, effectiveDate: '2026-07-10 18:05:02',
      status: 'DONE', type: 'CREDIT', originType: 'ADDRESS_KEY', addressKey: 'evp1', chargedFeeValue: 1.99,
    }));
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    const tx = await client.getPixTransaction('tx1');
    expect(tx).toMatchObject({
      id: 'tx1', endToEndIdentifier: 'E0041...', value: 50.0, status: 'DONE',
      type: 'CREDIT', originType: 'ADDRESS_KEY', addressKey: 'evp1', chargedFeeValue: 1.99,
    });
  });

  it('erro da Asaas vira Error com a description', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(400, { errors: [{ code: 'max_pix_key_limit_reached', description: 'Limite de chaves atingido.' }] }),
    );
    const client = createAsaasAddressKeys({ ...CFG, fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.create()).rejects.toThrow(/Limite de chaves/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/payments/asaas/address-keys.test.ts`
Expected: FAIL — módulo `./address-keys` não existe

- [ ] **Step 3: Implementar `src/lib/payments/asaas/address-keys.ts`**

```ts
import { createAsaasHttp, type AsaasHttpConfig } from './http';

export interface AsaasAddressKey {
  id: string;
  key: string;
  type: string;
  status: string;
  canBeDeleted: boolean;
  cannotBeDeletedReason: string | null;
}

export interface AsaasPixTransaction {
  id: string;
  endToEndIdentifier: string;
  value: number;
  effectiveDate: string | null;
  status: string;
  type: string;
  originType: string;
  addressKey: string | null;
  chargedFeeValue: number;
}

export interface AsaasAddressKeysClient {
  /** POST /pix/addressKeys { type: 'EVP' }. */
  create(): Promise<AsaasAddressKey>;
  get(providerKeyId: string): Promise<AsaasAddressKey>;
  list(): Promise<AsaasAddressKey[]>;
  delete(providerKeyId: string): Promise<{ status: string }>;
  getPixTransaction(id: string): Promise<AsaasPixTransaction>;
}

function toAddressKey(json: Record<string, unknown>): AsaasAddressKey {
  return {
    id: String(json.id ?? ''),
    key: String(json.key ?? ''),
    type: String(json.type ?? ''),
    status: String(json.status ?? ''),
    canBeDeleted: Boolean(json.canBeDeleted),
    cannotBeDeletedReason: json.cannotBeDeletedReason != null ? String(json.cannotBeDeletedReason) : null,
  };
}

export function createAsaasAddressKeys(cfg: AsaasHttpConfig): AsaasAddressKeysClient {
  const http = createAsaasHttp(cfg);
  return {
    async create() {
      const json = await http.post('/pix/addressKeys', { type: 'EVP' });
      const key = toAddressKey(json);
      if (!key.id) throw new Error('asaas: POST /pix/addressKeys sem id na resposta');
      return key;
    },

    async get(providerKeyId) {
      const json = await http.get(`/pix/addressKeys/${encodeURIComponent(providerKeyId)}`);
      return toAddressKey(json);
    },

    async list() {
      const json = await http.get('/pix/addressKeys');
      const data = Array.isArray(json.data) ? (json.data as Array<Record<string, unknown>>) : [];
      return data.map(toAddressKey);
    },

    async delete(providerKeyId) {
      const json = await http.del(`/pix/addressKeys/${encodeURIComponent(providerKeyId)}`);
      return { status: String(json.status ?? '') };
    },

    async getPixTransaction(id) {
      const json = await http.get(`/pix/transactions/${encodeURIComponent(id)}`);
      return {
        id: String(json.id ?? id),
        endToEndIdentifier: String(json.endToEndIdentifier ?? ''),
        value: Number(json.value ?? 0),
        effectiveDate: json.effectiveDate != null ? String(json.effectiveDate) : null,
        status: String(json.status ?? ''),
        type: String(json.type ?? ''),
        originType: String(json.originType ?? ''),
        addressKey: json.addressKey != null ? String(json.addressKey) : null,
        chargedFeeValue: Number(json.chargedFeeValue ?? 0),
      };
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/lib/payments/asaas/address-keys.test.ts`
Expected: PASS (6 testes)

- [ ] **Step 5: Mock in-memory em `src/lib/payments/asaas/mock.ts`** (adicionar ao arquivo existente)

```ts
import type { AsaasAddressKeysClient, AsaasAddressKey } from './address-keys';

/** Mock in-memory: cada create() gera uma EVP já ACTIVE (sem esperar ativação). */
export function createMockAsaasAddressKeys(): AsaasAddressKeysClient {
  let seq = 0;
  const store = new Map<string, AsaasAddressKey>();
  return {
    async create() {
      seq += 1;
      const key: AsaasAddressKey = {
        id: `addr_mock${seq}`, key: `evp-mock-${seq}`, type: 'EVP', status: 'ACTIVE',
        canBeDeleted: true, cannotBeDeletedReason: null,
      };
      store.set(key.id, key);
      return key;
    },
    async get(providerKeyId) {
      const k = store.get(providerKeyId);
      if (!k) throw new Error(`asaas mock: address key ${providerKeyId} não encontrada`);
      return k;
    },
    async list() {
      return Array.from(store.values());
    },
    async delete(providerKeyId) {
      const k = store.get(providerKeyId);
      if (k) store.set(providerKeyId, { ...k, status: 'DELETED' });
      return { status: 'DELETED' };
    },
    async getPixTransaction(id) {
      return {
        id, endToEndIdentifier: `E-mock-${id}`, value: 50, effectiveDate: new Date().toISOString(),
        status: 'DONE', type: 'CREDIT', originType: 'ADDRESS_KEY', addressKey: null, chargedFeeValue: 1.99,
      };
    },
  };
}
```

- [ ] **Step 6: Accessor em `src/lib/payments/instance.ts`** (adicionar, mesmo padrão de `getAsaasCustomers`/`getAsaasBoleto`)

```ts
import { createAsaasAddressKeys, type AsaasAddressKeysClient } from './asaas/address-keys';
import { createMockAsaasAddressKeys } from './asaas/mock';

let asaasAddressKeysCache: Cached<AsaasAddressKeysClient> | null = null;
export async function getAsaasAddressKeys(): Promise<AsaasAddressKeysClient> {
  if (asaasAddressKeysCache && asaasAddressKeysCache.expiresAt > Date.now()) return asaasAddressKeysCache.value;
  const cfg = await asaasConfig();
  const value = cfg ? createAsaasAddressKeys(cfg) : createMockAsaasAddressKeys();
  asaasAddressKeysCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}
```

- [ ] **Step 7: Typecheck + regressão**

Run: `npx tsc --noEmit && npx vitest run src/lib/payments/asaas`
Expected: limpo, todos os testes de `src/lib/payments/asaas` passando (novos + pré-existentes)

- [ ] **Step 8: Commit**

```bash
git add src/lib/payments/asaas/address-keys.ts src/lib/payments/asaas/address-keys.test.ts src/lib/payments/asaas/mock.ts src/lib/payments/instance.ts
git commit -m "feat(chave-pix-temporaria): cliente Asaas de address-keys + pix-transactions"
```

---

### Task 4: Serviço de pool — criação, ativação, reposição

**Files:**
- Create: `src/services/temporary-pix-key-pool.ts`
- Test: `src/services/temporary-pix-key-pool.test.ts`

**Interfaces:**
- Consumes: `TEMP_PIX_KEY_CONFIG` (Task 2), `tryClaimTempPixKeyCreateSlot` (Task 2), `AsaasAddressKeysClient` (Task 3), `temporaryPixKeys` (Task 1).
- Produces:
  - `replenishPool(db: DB, asaas: AsaasAddressKeysClient): Promise<{ created: boolean; reason?: string }>`
  - `pollActivatingKeys(db: DB, asaas: AsaasAddressKeysClient): Promise<{ activated: number; timedOut: number }>`

- [ ] **Step 1: Escrever testes que falham** (`src/services/temporary-pix-key-pool.test.ts`)

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { replenishPool, pollActivatingKeys } from '@/services/temporary-pix-key-pool';
import { temporaryPixKeys } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { createMockAsaasAddressKeys } from '@/lib/payments/asaas/mock';

describe('temporary-pix-key-pool — replenishPool', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria e ativa uma chave quando o pool está vazio (mock já retorna ACTIVE)', async () => {
    const asaas = createMockAsaasAddressKeys();
    const r = await replenishPool(testDb, asaas, { poolTarget: 5, poolMax: 20, createIntervalSeconds: 65 });
    expect(r.created).toBe(true);
    const rows = await testDb.select().from(temporaryPixKeys);
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('AVAILABLE');
    expect(rows[0].pixKey).toMatch(/^evp-mock-/);
  });

  it('não cria se já atingiu poolTarget de AVAILABLE', async () => {
    const asaas = createMockAsaasAddressKeys();
    await replenishPool(testDb, asaas, { poolTarget: 1, poolMax: 20, createIntervalSeconds: 0 });
    const r = await replenishPool(testDb, asaas, { poolTarget: 1, poolMax: 20, createIntervalSeconds: 0 });
    expect(r).toEqual({ created: false, reason: 'POOL_TARGET_REACHED' });
    const rows = await testDb.select().from(temporaryPixKeys);
    expect(rows).toHaveLength(1);
  });

  it('não cria se atingiu poolMax de chaves não excluídas', async () => {
    const asaas = createMockAsaasAddressKeys();
    for (let i = 0; i < 2; i++) {
      await replenishPool(testDb, asaas, { poolTarget: 10, poolMax: 2, createIntervalSeconds: 0 });
    }
    const r = await replenishPool(testDb, asaas, { poolTarget: 10, poolMax: 2, createIntervalSeconds: 0 });
    expect(r).toEqual({ created: false, reason: 'POOL_MAX_REACHED' });
  });

  it('respeita o rate-limit de intervalo entre criações', async () => {
    const asaas = createMockAsaasAddressKeys();
    await replenishPool(testDb, asaas, { poolTarget: 10, poolMax: 20, createIntervalSeconds: 65 });
    const r = await replenishPool(testDb, asaas, { poolTarget: 10, poolMax: 20, createIntervalSeconds: 65 });
    expect(r).toEqual({ created: false, reason: 'RATE_LIMITED' });
  });

  it('marca ERROR e não lança se a Asaas falhar na criação', async () => {
    const asaas = createMockAsaasAddressKeys();
    asaas.create = async () => { throw new Error('asaas: fora do ar'); };
    const r = await replenishPool(testDb, asaas, { poolTarget: 10, poolMax: 20, createIntervalSeconds: 0 });
    expect(r).toEqual({ created: false, reason: 'PROVIDER_ERROR' });
    const [row] = await testDb.select().from(temporaryPixKeys);
    expect(row.status).toBe('ERROR');
    expect(row.createAttempts).toBe(1);
  });
});

describe('temporary-pix-key-pool — pollActivatingKeys', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('promove ACTIVATING -> AVAILABLE quando a Asaas confirma ACTIVE', async () => {
    const [row] = await testDb.insert(temporaryPixKeys).values({
      providerKeyId: 'addr_1', pixKey: null, status: 'ACTIVATING', createAttempts: 1,
    }).returning();
    const asaas = createMockAsaasAddressKeys();
    // força a chave existir no mock com status ACTIVE
    await asaas.create();
    asaas.get = async () => ({ id: 'addr_1', key: 'evp-real-1', type: 'EVP', status: 'ACTIVE', canBeDeleted: true, cannotBeDeletedReason: null });

    const r = await pollActivatingKeys(testDb, asaas);
    expect(r).toEqual({ activated: 1, timedOut: 0 });
    const [updated] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, row.id));
    expect(updated.status).toBe('AVAILABLE');
    expect(updated.pixKey).toBe('evp-real-1');
    expect(updated.activatedAt).not.toBeNull();
  });

  it('marca ERROR quando excede o timeout de ativação ainda em AWAITING_ACTIVATION', async () => {
    const old = new Date(Date.now() - 999_000);
    const [row] = await testDb.insert(temporaryPixKeys).values({
      providerKeyId: 'addr_2', status: 'ACTIVATING', createdAt: old,
    }).returning();
    const asaas = createMockAsaasAddressKeys();
    asaas.get = async () => ({ id: 'addr_2', key: 'evp2', type: 'EVP', status: 'AWAITING_ACTIVATION', canBeDeleted: false, cannotBeDeletedReason: null });

    const r = await pollActivatingKeys(testDb, asaas, { activationTimeoutSeconds: 180 });
    expect(r).toEqual({ activated: 0, timedOut: 1 });
    const [updated] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, row.id));
    expect(updated.status).toBe('ERROR');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/temporary-pix-key-pool.test.ts`
Expected: FAIL — módulo não existe

- [ ] **Step 3: Implementar `src/services/temporary-pix-key-pool.ts`**

```ts
import { eq, inArray, count, lt, isNull, or } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { temporaryPixKeys } from '@/db/schema';
import type { AsaasAddressKeysClient } from '@/lib/payments/asaas/address-keys';
import { tryClaimTempPixKeyCreateSlot } from '@/services/platform-settings';
import { TEMP_PIX_KEY_CONFIG } from '@/config/temporary-pix-key';

const OCCUPIES_CAPACITY_STATUSES = [
  'CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING', 'DELETION_REQUESTED',
] as const;

export interface ReplenishPoolOpts {
  poolTarget: number;
  poolMax: number;
  createIntervalSeconds: number;
}

/** Repõe o pool respeitando poolTarget/poolMax e o rate-limit entre criações (spec §7.2).
 *  Nunca lança em erro da Asaas — marca a linha local como ERROR e retorna o motivo. */
export async function replenishPool(
  db: DB, asaas: AsaasAddressKeysClient, opts: ReplenishPoolOpts = TEMP_PIX_KEY_CONFIG,
): Promise<{ created: boolean; reason?: string }> {
  const [{ occupied }] = await db.select({ occupied: count() }).from(temporaryPixKeys)
    .where(inArray(temporaryPixKeys.status, OCCUPIES_CAPACITY_STATUSES as unknown as string[]));
  if (occupied >= opts.poolMax) return { created: false, reason: 'POOL_MAX_REACHED' };

  const [{ available }] = await db.select({ available: count() }).from(temporaryPixKeys)
    .where(eq(temporaryPixKeys.status, 'AVAILABLE'));
  if (available >= opts.poolTarget) return { created: false, reason: 'POOL_TARGET_REACHED' };

  const claimed = await tryClaimTempPixKeyCreateSlot(db, opts.createIntervalSeconds);
  if (!claimed) return { created: false, reason: 'RATE_LIMITED' };

  const [local] = await db.insert(temporaryPixKeys).values({ status: 'CREATING' }).returning();

  try {
    const providerKey = await asaas.create();
    await db.update(temporaryPixKeys).set({
      providerKeyId: providerKey.id,
      pixKey: providerKey.key,
      providerStatus: providerKey.status,
      canBeDeleted: providerKey.canBeDeleted,
      status: providerKey.status === 'ACTIVE' ? 'AVAILABLE' : 'ACTIVATING',
      activatedAt: providerKey.status === 'ACTIVE' ? new Date() : null,
    }).where(eq(temporaryPixKeys.id, local.id));
    return { created: true };
  } catch (err) {
    console.error('[temp-pix-key-pool] falha ao criar EVP na Asaas', err);
    await db.update(temporaryPixKeys).set({
      status: 'ERROR',
      createAttempts: 1,
      lastErrorMessage: err instanceof Error ? err.message.slice(0, 500) : String(err),
    }).where(eq(temporaryPixKeys.id, local.id));
    return { created: false, reason: 'PROVIDER_ERROR' };
  }
}

export interface PollActivatingOpts {
  activationTimeoutSeconds: number;
}

/** Consulta chaves em ACTIVATING; promove pra AVAILABLE quando a Asaas confirma ACTIVE,
 *  ou marca ERROR se excedeu o timeout de ativação (spec §11 — "chave presa em ativação"). */
export async function pollActivatingKeys(
  db: DB, asaas: AsaasAddressKeysClient, opts: PollActivatingOpts = TEMP_PIX_KEY_CONFIG,
): Promise<{ activated: number; timedOut: number }> {
  const rows = await db.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.status, 'ACTIVATING'));
  let activated = 0;
  let timedOut = 0;

  for (const row of rows) {
    if (!row.providerKeyId) continue;
    try {
      const providerKey = await asaas.get(row.providerKeyId);
      if (providerKey.status === 'ACTIVE') {
        await db.update(temporaryPixKeys).set({
          status: 'AVAILABLE', pixKey: providerKey.key, providerStatus: providerKey.status,
          canBeDeleted: providerKey.canBeDeleted, activatedAt: new Date(),
        }).where(eq(temporaryPixKeys.id, row.id));
        activated += 1;
        continue;
      }
      const ageSeconds = (Date.now() - row.createdAt.getTime()) / 1000;
      if (ageSeconds > opts.activationTimeoutSeconds) {
        await db.update(temporaryPixKeys).set({
          status: 'ERROR', lastErrorMessage: `ativação excedeu ${opts.activationTimeoutSeconds}s (status Asaas: ${providerKey.status})`,
        }).where(eq(temporaryPixKeys.id, row.id));
        timedOut += 1;
      }
    } catch (err) {
      console.error('[temp-pix-key-pool] falha ao consultar chave em ativação', row.id, err);
    }
  }
  return { activated, timedOut };
}
```

> `count()`/`inArray`/`or`/`lt`/`isNull` de `drizzle-orm` — remover os imports não usados (`or`, `lt`, `isNull` só são necessários se você preferir uma query alternativa; a implementação acima não precisa deles — confira e limpe antes de rodar o lint).

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/temporary-pix-key-pool.test.ts`
Expected: PASS (7 testes)

- [ ] **Step 5: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 6: Commit**

```bash
git add src/services/temporary-pix-key-pool.ts src/services/temporary-pix-key-pool.test.ts
git commit -m "feat(chave-pix-temporaria): serviço de pool (replenish + poll de ativação)"
```

---

### Task 5: Reserva atômica + sessão (criar/consultar/encerrar)

**Files:**
- Create: `src/services/temporary-pix-key-session.ts`
- Test: `src/services/temporary-pix-key-session.test.ts`

**Interfaces:**
- Consumes: `temporaryPixKeys`/`temporaryPixSessions` (Task 1), `TEMP_PIX_KEY_CONFIG` (Task 2).
- Produces:
  - `reserveTemporaryPixKey(db: DB, userId: string, ttlSeconds: number): Promise<{ session: TemporaryPixSession; key: TemporaryPixKey }>` — idempotente: retorna a sessão ACTIVE existente do usuário sem reservar outra chave, se houver.
  - `getCurrentTemporaryPixSession(db: DB, userId: string): Promise<{ session: TemporaryPixSession; key: TemporaryPixKey } | null>`
  - `closeTemporaryPixSession(db: DB, args: { sessionId: string; userId: string; reason: string }): Promise<{ closed: boolean }>`

- [ ] **Step 1: Escrever testes que falham** (`src/services/temporary-pix-key-session.test.ts`)

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import {
  reserveTemporaryPixKey, getCurrentTemporaryPixSession, closeTemporaryPixSession,
} from '@/services/temporary-pix-key-session';
import { temporaryPixKeys } from '@/db/schema';
import { eq } from 'drizzle-orm';

async function seedAvailableKey(pixKey = 'evp-1') {
  const [k] = await testDb.insert(temporaryPixKeys).values({
    providerKeyId: `addr_${pixKey}`, pixKey, status: 'AVAILABLE', activatedAt: new Date(),
  }).returning();
  return k;
}

describe('temporary-pix-key-session', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('reserva uma chave AVAILABLE e cria sessão ACTIVE', async () => {
    const { user } = await createUser();
    await seedAvailableKey();
    const { session, key } = await reserveTemporaryPixKey(testDb, user.id, 1200);
    expect(session.status).toBe('ACTIVE');
    expect(key.status).toBe('ASSIGNED');
    expect(key.assignedUserId).toBe(user.id);

    const [updatedKey] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    expect(updatedKey.status).toBe('ASSIGNED');
  });

  it('chamar de novo com sessão ACTIVE em aberto retorna a MESMA sessão (idempotente)', async () => {
    const { user } = await createUser();
    await seedAvailableKey('evp-1');
    await seedAvailableKey('evp-2');
    const first = await reserveTemporaryPixKey(testDb, user.id, 1200);
    const second = await reserveTemporaryPixKey(testDb, user.id, 1200);
    expect(second.session.id).toBe(first.session.id);
    expect(second.key.id).toBe(first.key.id);
  });

  it('sem chave disponível lança TEMP_PIX_KEY_CAPACITY_UNAVAILABLE', async () => {
    const { user } = await createUser();
    await expect(reserveTemporaryPixKey(testDb, user.id, 1200))
      .rejects.toMatchObject({ code: 'TEMP_PIX_KEY_CAPACITY_UNAVAILABLE' });
  });

  it('nunca reatribui a mesma chave a 2 usuários mesmo com concorrência (SKIP LOCKED)', async () => {
    const { user: u1 } = await createUser();
    const { user: u2 } = await createUser();
    await seedAvailableKey('evp-1');
    const [r1, r2] = await Promise.allSettled([
      reserveTemporaryPixKey(testDb, u1.id, 1200),
      reserveTemporaryPixKey(testDb, u2.id, 1200),
    ]);
    const results = [r1, r2];
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
  });

  it('getCurrentTemporaryPixSession retorna null sem sessão ativa', async () => {
    const { user } = await createUser();
    expect(await getCurrentTemporaryPixSession(testDb, user.id)).toBeNull();
  });

  it('closeTemporaryPixSession move sessão pra CLOSING e chave pra EXPIRING', async () => {
    const { user } = await createUser();
    await seedAvailableKey();
    const { session } = await reserveTemporaryPixKey(testDb, user.id, 1200);
    const r = await closeTemporaryPixSession(testDb, { sessionId: session.id, userId: user.id, reason: 'USER_REQUESTED' });
    expect(r).toEqual({ closed: true });
    const current = await getCurrentTemporaryPixSession(testDb, user.id);
    expect(current).toBeNull(); // CLOSING não conta como "atual" pro usuário
  });

  it('closeTemporaryPixSession de outro usuário não faz nada (isolamento)', async () => {
    const { user: owner } = await createUser();
    const { user: attacker } = await createUser();
    await seedAvailableKey();
    const { session } = await reserveTemporaryPixKey(testDb, owner.id, 1200);
    const r = await closeTemporaryPixSession(testDb, { sessionId: session.id, userId: attacker.id, reason: 'x' });
    expect(r).toEqual({ closed: false });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/temporary-pix-key-session.test.ts`
Expected: FAIL — módulo não existe

- [ ] **Step 3: Implementar `src/services/temporary-pix-key-session.ts`**

```ts
import { and, eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { temporaryPixKeys, temporaryPixSessions, type TemporaryPixKey, type TemporaryPixSession } from '@/db/schema';
import { DomainError } from '@/lib/errors';

export interface ReservedTemporaryPixKey {
  session: TemporaryPixSession;
  key: TemporaryPixKey;
}

/** Reserva atômica de uma chave AVAILABLE + criação da sessão (spec §7.3). Idempotente:
 *  se o usuário já tem sessão ACTIVE, retorna ela em vez de reservar outra chave — evita
 *  que duplo-clique no botão "gerar" tente violar o índice único de sessão ativa por usuário.
 *
 *  A reserva em si usa 1 UPDATE atômico com subquery `FOR UPDATE SKIP LOCKED`: sem lock
 *  distribuído no repo, esse é o padrão já usado pra concorrência (ver ledger.ts). */
export async function reserveTemporaryPixKey(
  db: DB, userId: string, ttlSeconds: number,
): Promise<ReservedTemporaryPixKey> {
  const existing = await getCurrentTemporaryPixSession(db, userId);
  if (existing) return existing;

  return db.transaction(async (tx) => {
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const claimed = await tx.execute(sql`
      UPDATE temporary_pix_keys
      SET status = 'ASSIGNED', assigned_user_id = ${userId}, assigned_at = now(), expires_at = ${expiresAt}
      WHERE id = (
        SELECT id FROM temporary_pix_keys
        WHERE status = 'AVAILABLE'
        ORDER BY activated_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      RETURNING *
    `) as unknown as Array<Record<string, unknown>>;

    if (claimed.length === 0) {
      throw new DomainError('Nenhuma chave temporária está disponível no momento.', 'TEMP_PIX_KEY_CAPACITY_UNAVAILABLE');
    }
    const keyId = String(claimed[0].id);

    const [session] = await tx.insert(temporaryPixSessions).values({
      userId, temporaryPixKeyId: keyId, status: 'ACTIVE',
      startsAt: new Date(), expiresAt,
    }).returning();

    await tx.update(temporaryPixKeys).set({ assignedSessionId: session.id }).where(eq(temporaryPixKeys.id, keyId));

    const [key] = await tx.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, keyId));
    return { session, key };
  });
}

export async function getCurrentTemporaryPixSession(db: DB, userId: string): Promise<ReservedTemporaryPixKey | null> {
  const [session] = await db.select().from(temporaryPixSessions)
    .where(and(eq(temporaryPixSessions.userId, userId), eq(temporaryPixSessions.status, 'ACTIVE')));
  if (!session) return null;
  const [key] = await db.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, session.temporaryPixKeyId));
  return { session, key };
}

/** Encerramento antecipado (spec §7.6): só o dono da sessão pode encerrar. Move sessão
 *  ACTIVE -> CLOSING e chave ASSIGNED -> EXPIRING; a exclusão de fato roda no scheduler
 *  (Task 6), igual à expiração natural por TTL. */
export async function closeTemporaryPixSession(
  db: DB, args: { sessionId: string; userId: string; reason: string },
): Promise<{ closed: boolean }> {
  return db.transaction(async (tx) => {
    const moved = await tx.update(temporaryPixSessions)
      .set({ status: 'CLOSING', closeReason: args.reason })
      .where(and(
        eq(temporaryPixSessions.id, args.sessionId),
        eq(temporaryPixSessions.userId, args.userId),
        eq(temporaryPixSessions.status, 'ACTIVE'),
      ))
      .returning();
    if (moved.length === 0) return { closed: false };

    await tx.update(temporaryPixKeys)
      .set({ status: 'EXPIRING' })
      .where(and(eq(temporaryPixKeys.id, moved[0].temporaryPixKeyId), eq(temporaryPixKeys.status, 'ASSIGNED')));

    return { closed: true };
  });
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/temporary-pix-key-session.test.ts`
Expected: PASS (7 testes)

- [ ] **Step 5: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 6: Commit**

```bash
git add src/services/temporary-pix-key-session.ts src/services/temporary-pix-key-session.test.ts
git commit -m "feat(chave-pix-temporaria): reserva atômica + ciclo de vida da sessão"
```

---

### Task 6: Worker de expiração e exclusão

**Files:**
- Create: `src/services/temporary-pix-key-expiration.ts`
- Test: `src/services/temporary-pix-key-expiration.test.ts`

**Interfaces:**
- Consumes: `temporaryPixSessions`/`temporaryPixKeys` (Task 1), `AsaasAddressKeysClient` (Task 3), `TEMP_PIX_KEY_CONFIG` (Task 2).
- Produces:
  - `expireDueSessions(db: DB): Promise<{ expired: number }>` — sessões `ACTIVE` com `expires_at` vencido -> `CLOSING`/chave `EXPIRING` (claim atômico, sem duplo processamento em cron sobreposto).
  - `requestDeletionForExpiringKeys(db: DB, asaas: AsaasAddressKeysClient): Promise<{ requested: number; deniedRetry: number }>`
  - `pollDeletingKeys(db: DB, asaas: AsaasAddressKeysClient, opts?: { deletionTimeoutSeconds: number }): Promise<{ retired: number; timedOut: number }>`

- [ ] **Step 1: Escrever testes que falham** (`src/services/temporary-pix-key-expiration.test.ts`)

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import {
  expireDueSessions, requestDeletionForExpiringKeys, pollDeletingKeys,
} from '@/services/temporary-pix-key-expiration';
import { temporaryPixKeys, temporaryPixSessions } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { createMockAsaasAddressKeys } from '@/lib/payments/asaas/mock';

async function seedAssignedSession(userId: string, expired: boolean) {
  const [key] = await testDb.insert(temporaryPixKeys).values({
    providerKeyId: 'addr_1', pixKey: 'evp-1', status: 'ASSIGNED', assignedUserId: userId,
    activatedAt: new Date(), assignedAt: new Date(),
    expiresAt: expired ? new Date(Date.now() - 60_000) : new Date(Date.now() + 60_000),
  }).returning();
  const [session] = await testDb.insert(temporaryPixSessions).values({
    userId, temporaryPixKeyId: key.id, status: 'ACTIVE',
    startsAt: new Date(), expiresAt: key.expiresAt!,
  }).returning();
  await testDb.update(temporaryPixKeys).set({ assignedSessionId: session.id }).where(eq(temporaryPixKeys.id, key.id));
  return { key, session };
}

describe('temporary-pix-key-expiration', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('expireDueSessions move sessão vencida ACTIVE->CLOSING e chave ASSIGNED->EXPIRING', async () => {
    const { user } = await createUser();
    const { key, session } = await seedAssignedSession(user.id, true);
    const r = await expireDueSessions(testDb);
    expect(r).toEqual({ expired: 1 });
    const [s] = await testDb.select().from(temporaryPixSessions).where(eq(temporaryPixSessions.id, session.id));
    const [k] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    expect(s.status).toBe('CLOSING');
    expect(s.closeReason).toBe('TTL_EXPIRED');
    expect(k.status).toBe('EXPIRING');
  });

  it('não mexe em sessão ainda dentro da janela', async () => {
    const { user } = await createUser();
    await seedAssignedSession(user.id, false);
    const r = await expireDueSessions(testDb);
    expect(r).toEqual({ expired: 0 });
  });

  it('requestDeletionForExpiringKeys chama delete na Asaas e move pra DELETED (mock confirma síncrono)', async () => {
    const { user } = await createUser();
    const { key } = await seedAssignedSession(user.id, true);
    await expireDueSessions(testDb);
    const asaas = createMockAsaasAddressKeys();
    await testDb.update(temporaryPixKeys).set({ canBeDeleted: true }).where(eq(temporaryPixKeys.id, key.id));

    const r = await requestDeletionForExpiringKeys(testDb, asaas);
    expect(r.requested).toBe(1);
    const [k] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    // O mock padrão (createMockAsaasAddressKeys) sempre responde {status:'DELETED'} de forma
    // síncrona no próprio delete() — esse é o "fast path" real que fica preso pra sempre se
    // pollDeletingKeys nunca olhar status='DELETED'. Fixar a asserção exata (em vez de aceitar
    // DELETION_REQUESTED ou DELETED) garante que esse caminho seja coberto pelos testes.
    expect(k.status).toBe('DELETED');
    expect(k.deletionRequestedAt).not.toBeNull();
  });

  it('requestDeletionForExpiringKeys não chama a Asaas se canBeDeleted=false (retry, não erro)', async () => {
    const { user } = await createUser();
    const { key } = await seedAssignedSession(user.id, true);
    await expireDueSessions(testDb);
    await testDb.update(temporaryPixKeys).set({ canBeDeleted: false, cannotBeDeletedReason: 'PENDING_RISK_ANALYSIS' }).where(eq(temporaryPixKeys.id, key.id));

    const asaas = createMockAsaasAddressKeys();
    let called = false;
    asaas.delete = async () => { called = true; return { status: 'DELETED' }; };

    const r = await requestDeletionForExpiringKeys(testDb, asaas);
    expect(r.deniedRetry).toBe(1);
    expect(called).toBe(false);
  });

  it('pollDeletingKeys aposenta a chave (RETIRED) e fecha a sessão (CLOSED) quando a Asaas confirma DELETED', async () => {
    const { user } = await createUser();
    const { key, session } = await seedAssignedSession(user.id, true);
    await expireDueSessions(testDb);
    await testDb.update(temporaryPixKeys).set({
      status: 'DELETION_REQUESTED', deletionRequestedAt: new Date(),
    }).where(eq(temporaryPixKeys.id, key.id));

    const asaas = createMockAsaasAddressKeys();
    asaas.get = async () => ({ id: 'addr_1', key: 'evp-1', type: 'EVP', status: 'DELETED', canBeDeleted: false, cannotBeDeletedReason: null });

    const r = await pollDeletingKeys(testDb, asaas);
    expect(r).toEqual({ retired: 1, timedOut: 0 });
    const [k] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    const [s] = await testDb.select().from(temporaryPixSessions).where(eq(temporaryPixSessions.id, session.id));
    expect(k.status).toBe('RETIRED');
    expect(k.retiredAt).not.toBeNull();
    expect(s.status).toBe('CLOSED');
    expect(s.closedAt).not.toBeNull();
  });

  it('pipeline completo (expireDueSessions -> requestDeletionForExpiringKeys -> pollDeletingKeys) contra o mock padrão chega em RETIRED/CLOSED', async () => {
    // O mock padrão sempre responde {status:'DELETED'} de forma síncrona já no delete() —
    // nunca DELETION_REQUESTED. Esse teste roda o pipeline real, sem forçar status via UPDATE
    // cru, pra garantir que esse caminho ("fast path") realmente chega até RETIRED/CLOSED.
    const { user } = await createUser();
    const { key, session } = await seedAssignedSession(user.id, true);
    const asaas = createMockAsaasAddressKeys();
    await testDb.update(temporaryPixKeys).set({ canBeDeleted: true }).where(eq(temporaryPixKeys.id, key.id));

    const expireResult = await expireDueSessions(testDb);
    expect(expireResult).toEqual({ expired: 1 });

    const deleteResult = await requestDeletionForExpiringKeys(testDb, asaas);
    expect(deleteResult).toEqual({ requested: 1, deniedRetry: 0 });

    const [afterDelete] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    expect(afterDelete.status).toBe('DELETED');

    const pollResult = await pollDeletingKeys(testDb, asaas);
    expect(pollResult).toEqual({ retired: 1, timedOut: 0 });

    const [k] = await testDb.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.id, key.id));
    const [s] = await testDb.select().from(temporaryPixSessions).where(eq(temporaryPixSessions.id, session.id));
    expect(k.status).toBe('RETIRED');
    expect(k.deletedAt).not.toBeNull();
    expect(k.retiredAt).not.toBeNull();
    expect(s.status).toBe('CLOSED');
    expect(s.closedAt).not.toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/temporary-pix-key-expiration.test.ts`
Expected: FAIL — módulo não existe

- [ ] **Step 3: Implementar `src/services/temporary-pix-key-expiration.ts`**

```ts
import { and, eq, inArray, lte, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { temporaryPixKeys, temporaryPixSessions } from '@/db/schema';
import type { AsaasAddressKeysClient } from '@/lib/payments/asaas/address-keys';
import { TEMP_PIX_KEY_CONFIG } from '@/config/temporary-pix-key';

/** Expira sessões vencidas (spec §9.1). O UPDATE condicional `WHERE status = 'ACTIVE'`
 *  serve de claim atômico: se 2 execuções de cron sobrepostas rodarem ao mesmo tempo, só
 *  uma consegue mover cada sessão (a segunda afeta 0 linhas pra essa sessão específica).
 *  As duas atualizações (sessão + chave) rodam num único db.transaction — igual ao padrão
 *  de closeTemporaryPixSession (Task 5) — pra nunca deixar a sessão em CLOSING com a chave
 *  ainda ASSIGNED se o processo cair entre as duas escritas. */
export async function expireDueSessions(db: DB): Promise<{ expired: number }> {
  const due = await db.select().from(temporaryPixSessions)
    .where(and(eq(temporaryPixSessions.status, 'ACTIVE'), lte(temporaryPixSessions.expiresAt, new Date())));

  let expired = 0;
  for (const session of due) {
    const didExpire = await db.transaction(async (tx) => {
      const moved = await tx.update(temporaryPixSessions)
        .set({ status: 'CLOSING', closeReason: 'TTL_EXPIRED' })
        .where(and(eq(temporaryPixSessions.id, session.id), eq(temporaryPixSessions.status, 'ACTIVE')))
        .returning();
      if (moved.length === 0) return false;

      await tx.update(temporaryPixKeys)
        .set({ status: 'EXPIRING' })
        .where(and(eq(temporaryPixKeys.id, session.temporaryPixKeyId), eq(temporaryPixKeys.status, 'ASSIGNED')));
      return true;
    });
    if (didExpire) expired += 1;
  }
  return { expired };
}

/** Solicita exclusão na Asaas pras chaves EXPIRING (spec §9.2). Não trata "exclusão
 *  recusada" como erro — grava o motivo e deixa o próximo tick tentar de novo. */
export async function requestDeletionForExpiringKeys(
  db: DB, asaas: AsaasAddressKeysClient,
): Promise<{ requested: number; deniedRetry: number }> {
  const rows = await db.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.status, 'EXPIRING'));
  let requested = 0;
  let deniedRetry = 0;

  for (const row of rows) {
    if (row.canBeDeleted === false) {
      deniedRetry += 1;
      continue;
    }
    if (!row.providerKeyId) continue;
    try {
      const result = await asaas.delete(row.providerKeyId);
      await db.update(temporaryPixKeys).set({
        status: result.status === 'DELETED' ? 'DELETED' : 'DELETION_REQUESTED',
        providerStatus: result.status,
        deletionRequestedAt: new Date(),
        deleteAttempts: row.deleteAttempts + 1,
      }).where(eq(temporaryPixKeys.id, row.id));
      requested += 1;
    } catch (err) {
      console.error('[temp-pix-key-expiration] falha ao solicitar exclusão', row.id, err);
      await db.update(temporaryPixKeys).set({
        deleteAttempts: row.deleteAttempts + 1,
        lastErrorMessage: err instanceof Error ? err.message.slice(0, 500) : String(err),
      }).where(eq(temporaryPixKeys.id, row.id));
    }
  }
  return { requested, deniedRetry };
}

export interface PollDeletingOpts {
  deletionTimeoutSeconds: number;
}

/** Transição final compartilhada: aposenta a chave (RETIRED) e fecha a sessão associada
 *  (CLOSED). Usada tanto pra chave confirmada agora via poll (DELETION_REQUESTED->DELETED)
 *  quanto pra chave que já chegou local em DELETED pelo "fast path" da Asaas (delete()
 *  respondendo DELETED de forma síncrona em requestDeletionForExpiringKeys) — nos dois
 *  casos a exclusão já está confirmada, então a transição é idêntica. */
async function finalizeRetiredKey(db: DB, keyId: string, assignedSessionId: string | null): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(temporaryPixKeys).set({
      status: 'RETIRED', providerStatus: 'DELETED', deletedAt: new Date(), retiredAt: new Date(),
    }).where(eq(temporaryPixKeys.id, keyId));
    if (assignedSessionId) {
      await tx.update(temporaryPixSessions).set({ status: 'CLOSED', closedAt: new Date() })
        .where(eq(temporaryPixSessions.id, assignedSessionId));
    }
  });
}

/** Consulta chaves em DELETION_REQUESTED até a Asaas confirmar DELETED (spec §3.3, §9.2):
 *  a exclusão nunca é considerada concluída só porque o DELETE foi aceito. Também recolhe
 *  chaves já em DELETED local (fast path de requestDeletionForExpiringKeys, quando a Asaas
 *  já responde DELETED síncrono no próprio DELETE) — sem isso, essas chaves ficam invisíveis
 *  pra esse poller pra sempre e nunca chegam a RETIRED nem fecham a sessão associada. Pra
 *  essas, a confirmação já existe: não precisa reconsultar a Asaas, só finaliza. */
export async function pollDeletingKeys(
  db: DB, asaas: AsaasAddressKeysClient, opts: PollDeletingOpts = TEMP_PIX_KEY_CONFIG,
): Promise<{ retired: number; timedOut: number }> {
  const rows = await db.select().from(temporaryPixKeys)
    .where(inArray(temporaryPixKeys.status, ['DELETION_REQUESTED', 'DELETED']));
  let retired = 0;
  let timedOut = 0;

  for (const row of rows) {
    if (row.status === 'DELETED') {
      await finalizeRetiredKey(db, row.id, row.assignedSessionId);
      retired += 1;
      continue;
    }
    if (!row.providerKeyId) continue;
    try {
      const providerKey = await asaas.get(row.providerKeyId);
      if (providerKey.status === 'DELETED') {
        await finalizeRetiredKey(db, row.id, row.assignedSessionId);
        retired += 1;
        continue;
      }
      const ageSeconds = row.deletionRequestedAt ? (Date.now() - row.deletionRequestedAt.getTime()) / 1000 : 0;
      if (ageSeconds > opts.deletionTimeoutSeconds) {
        console.error(`[temp-pix-key-expiration] chave ${row.id} presa em exclusão há mais de ${opts.deletionTimeoutSeconds}s — escalar ao Asaas`);
        timedOut += 1;
      }
    } catch (err) {
      console.error('[temp-pix-key-expiration] falha ao consultar chave em exclusão', row.id, err);
    }
  }
  return { retired, timedOut };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/temporary-pix-key-expiration.test.ts`
Expected: PASS (7 testes)

- [ ] **Step 5: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 6: Commit**

```bash
git add src/services/temporary-pix-key-expiration.ts src/services/temporary-pix-key-expiration.test.ts
git commit -m "feat(chave-pix-temporaria): worker de expiração + exclusão assíncrona"
```

---

### Task 7: Crédito no ledger a partir do webhook global Asaas

**Files:**
- Create: `src/services/temporary-pix-key-credit.ts`
- Test: `src/services/temporary-pix-key-credit.test.ts`
- Modify: `src/lib/payments/asaas/webhook-handler.ts`
- Test: `src/lib/payments/asaas/webhook-handler.test.ts`

**Interfaces:**
- Consumes: `creditCashIn` (`src/services/ledger.ts`), `webhookEventos` (dedupe já existente), `AsaasAddressKeysClient.getPixTransaction` (Task 3), `temporaryPixKeys`/`temporaryPixKeyReceipts` (Task 1), `getTempPixKeyFeeSchedule` (Task 2b), `cashInFace` (`src/domain/fee/fee-engine.ts`).
- Produces: `processTemporaryPixKeyPayment(db: DB, asaas: AsaasAddressKeysClient, args: { providerEventId: string; paymentId: string; pixTransactionId: string }): Promise<{ processed: boolean; creditedUserId?: string }>`

- [ ] **Step 1: Escrever testes que falham** (`src/services/temporary-pix-key-credit.test.ts`)

```ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { processTemporaryPixKeyPayment } from '@/services/temporary-pix-key-credit';
import { temporaryPixKeys, temporaryPixKeyReceipts, contas } from '@/db/schema';
import { eq } from 'drizzle-orm';
import type { AsaasAddressKeysClient, AsaasPixTransaction } from '@/lib/payments/asaas/address-keys';

function fakeAsaas(tx: Partial<AsaasPixTransaction>): AsaasAddressKeysClient {
  return {
    create: vi.fn(), get: vi.fn(), list: vi.fn(), delete: vi.fn(),
    getPixTransaction: vi.fn().mockResolvedValue({
      id: 'tx1', endToEndIdentifier: 'E00041', value: 50, effectiveDate: new Date().toISOString(),
      status: 'DONE', type: 'CREDIT', originType: 'ADDRESS_KEY', addressKey: 'evp-1', chargedFeeValue: 1.99,
      ...tx,
    }),
  };
}

async function seedAssignedKey(userId: string) {
  const [key] = await testDb.insert(temporaryPixKeys).values({
    providerKeyId: 'addr_1', pixKey: 'evp-1', status: 'ASSIGNED', assignedUserId: userId,
    activatedAt: new Date(), assignedAt: new Date(), expiresAt: new Date(Date.now() + 600_000),
  }).returning();
  return key;
}

describe('temporary-pix-key-credit', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credita o usuário dono da chave (VALID_IN_WINDOW)', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const asaas = fakeAsaas({});

    const r = await processTemporaryPixKeyPayment(testDb, asaas, {
      providerEventId: 'evt1', paymentId: 'pay1', pixTransactionId: 'tx1',
    });
    expect(r).toEqual({ processed: true, creditedUserId: user.id });

    // Sem schedule configurado em fee_config('temp_pix_key'), cai no default do produto
    // (2% + R$0,50 — DEFAULT_FEE_CONFIG.cashIn): fee(5000, {200,50}) = ceil(5000*0.02)+50 = 150.
    // net = 5000 - 150 = 4850. O custo real da Asaas (199) NÃO é descontado do usuário —
    // fica só registrado em providerFeeCents pra bookkeeping de margem (150 - 199 = -49 aqui,
    // negativo com o default; é exatamente o caso que a Task 2b documenta como responsabilidade
    // do admin configurar acima do custo real).
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoAsaasCents).toBe(4850);

    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.classification).toBe('VALID_IN_WINDOW');
    expect(receipt.grossAmountCents).toBe(5000);
    expect(receipt.providerFeeCents).toBe(199);
    expect(receipt.platformFeeCents).toBe(150);
    expect(receipt.netAmountCents).toBe(4850);
    expect(receipt.transacaoId).not.toBeNull();
  });

  it('usa o schedule configurado em fee_config quando o admin já configurou um (Task 2b)', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const { setTempPixKeyFeeSchedule } = await import('@/services/fee');
    await setTempPixKeyFeeSchedule(testDb, { percentBps: 300, fixedCents: 100 }); // 3% + R$1,00
    const asaas = fakeAsaas({});

    await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evtX', paymentId: 'payX', pixTransactionId: 'tx1' });

    // fee(5000, {300,100}) = ceil(5000*0.03)+100 = 150+100 = 250. net = 5000-250 = 4750.
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoAsaasCents).toBe(4750);
    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.platformFeeCents).toBe(250);
  });

  it('é idempotente: reenviar o mesmo evento não credita 2x', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const asaas = fakeAsaas({});
    await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evt1', paymentId: 'pay1', pixTransactionId: 'tx1' });
    const r2 = await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evt1', paymentId: 'pay1', pixTransactionId: 'tx1' });
    expect(r2).toEqual({ processed: false });
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoAsaasCents).toBe(4850);
  });

  it('ignora transação que não é CREDIT/ADDRESS_KEY/DONE', async () => {
    const { user } = await createUser();
    await seedAssignedKey(user.id);
    const asaas = fakeAsaas({ originType: 'STATIC_QR_CODE' });
    const r = await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evt2', paymentId: 'pay2', pixTransactionId: 'tx1' });
    expect(r).toEqual({ processed: true });
    const receipts = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipts).toHaveLength(0);
  });

  it('chave desconhecida gera receipt ORPHAN_KEY sem lançar', async () => {
    const asaas = fakeAsaas({ addressKey: 'evp-nunca-existiu' });
    const r = await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evt3', paymentId: 'pay3', pixTransactionId: 'tx1' });
    expect(r).toEqual({ processed: true });
    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.classification).toBe('ORPHAN_KEY');
    expect(receipt.temporaryPixKeyId).toBeNull();
    expect(receipt.userId).toBeNull();
  });

  it('credita ao usuário original mesmo com a chave já RETIRED (Pix tardio, spec §9.3)', async () => {
    const { user } = await createUser();
    const key = await seedAssignedKey(user.id);
    await testDb.update(temporaryPixKeys).set({
      status: 'RETIRED', expiresAt: new Date(Date.now() - 600_000), deletedAt: new Date(), retiredAt: new Date(),
    }).where(eq(temporaryPixKeys.id, key.id));

    const asaas = fakeAsaas({});
    const r = await processTemporaryPixKeyPayment(testDb, asaas, { providerEventId: 'evt4', paymentId: 'pay4', pixTransactionId: 'tx1' });
    expect(r).toEqual({ processed: true, creditedUserId: user.id });
    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.classification).toBe('LATE_AFTER_EXPIRATION');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/temporary-pix-key-credit.test.ts`
Expected: FAIL — módulo não existe

- [ ] **Step 3: Implementar `src/services/temporary-pix-key-credit.ts`**

```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { webhookEventos, temporaryPixKeys, temporaryPixKeyReceipts, transacoes } from '@/db/schema';
import type { AsaasAddressKeysClient } from '@/lib/payments/asaas/address-keys';
import { creditCashIn } from '@/services/ledger';
import { getTempPixKeyFeeSchedule } from '@/services/fee';
import { cashInFace } from '@/domain/fee/fee-engine';

export interface TemporaryPixKeyPaymentArgs {
  providerEventId: string;
  paymentId: string;
  pixTransactionId: string;
}

/** Classifica o recebimento conforme a janela da chave no momento da liquidação (spec §9.3):
 *  antes da expiração lógica = dentro da janela; depois, mas a chave ainda não foi excluída
 *  no Asaas = "grace" (exclusão é assíncrona); depois de já excluída = tardio, mas AINDA
 *  creditado ao usuário original (política CREDIT_ORIGINAL_USER — única implementada). */
function classify(effectiveAt: Date, expiresAt: Date | null, deletedAt: Date | null): 'VALID_IN_WINDOW' | 'VALID_DURING_DELETION_GRACE' | 'LATE_AFTER_EXPIRATION' {
  if (!expiresAt || effectiveAt <= expiresAt) return 'VALID_IN_WINDOW';
  if (!deletedAt) return 'VALID_DURING_DELETION_GRACE';
  return 'LATE_AFTER_EXPIRATION';
}

/** Processa um pagamento PIX recebido diretamente numa EVP do pool (spec §8.5). Roteado
 *  pelo webhook global — chamado só quando o Payment NÃO tem externalReference conhecida
 *  (cobrança/boleto/link já são tratados antes desta função no webhook-handler).
 *
 *  Idempotência em 3 camadas (spec §8.6), igual ao padrão de processCobrancaWebhook:
 *  1. webhook_eventos (providerEventId) — dedupe do evento, na MESMA transação do crédito.
 *  2. provider_transaction_id / end_to_end_id únicos em temporary_pix_key_receipts.
 *  3. idempotencyKey único no ledger (dentro de creditCashIn). */
export async function processTemporaryPixKeyPayment(
  db: DB, asaas: AsaasAddressKeysClient, args: TemporaryPixKeyPaymentArgs,
): Promise<{ processed: boolean; creditedUserId?: string }> {
  const transaction = await asaas.getPixTransaction(args.pixTransactionId);

  return db.transaction(async (tx) => {
    const dedupe = await tx.insert(webhookEventos)
      .values({ providerEventId: args.providerEventId })
      .onConflictDoNothing({ target: webhookEventos.providerEventId })
      .returning();
    if (dedupe.length === 0) return { processed: false };

    if (transaction.type !== 'CREDIT' || transaction.originType !== 'ADDRESS_KEY' || transaction.status !== 'DONE') {
      return { processed: true };
    }
    if (!transaction.addressKey) return { processed: true };

    const [key] = await tx.select().from(temporaryPixKeys).where(eq(temporaryPixKeys.pixKey, transaction.addressKey));

    const grossAmountCents = Math.round(transaction.value * 100);
    // Custo REAL da Asaas nesta transação — só bookkeeping de margem, nunca descontado do usuário.
    const providerFeeCents = Math.round(transaction.chargedFeeValue * 100);
    const effectiveAt = transaction.effectiveDate ? new Date(transaction.effectiveDate) : new Date();

    // Tarifa da PLATAFORMA (schedule dedicado, Task 2b) — repassada ao usuário. É ISSO que
    // define netAmountCents, não o custo real da Asaas acima.
    const feeSchedule = await getTempPixKeyFeeSchedule(tx);
    let platformFeeCents: number;
    let netAmountCents: number;
    try {
      const r = cashInFace(grossAmountCents, feeSchedule);
      platformFeeCents = r.feeCents;
      netAmountCents = r.netCreditCents;
    } catch {
      // Pix muito pequeno (ex.: R$0,01): a tarifa fixa sozinha já superaria o bruto
      // (cashInFace lança MIN_CASH_IN_INVALID). Decisão: não cobrar tarifa nesse caso —
      // credita o bruto inteiro. Caminho esperado pra valores ínfimos, não um erro.
      platformFeeCents = 0;
      netAmountCents = grossAmountCents;
    }

    if (!key) {
      await tx.insert(temporaryPixKeyReceipts).values({
        providerTransactionId: transaction.id, endToEndId: transaction.endToEndIdentifier,
        addressKey: transaction.addressKey, grossAmountCents, providerFeeCents, platformFeeCents, netAmountCents,
        effectiveAt, classification: 'ORPHAN_KEY', rawTransaction: transaction,
      }).onConflictDoNothing({ target: temporaryPixKeyReceipts.endToEndId });
      console.error('[temp-pix-key-credit] Pix recebido em chave temporária desconhecida', transaction.addressKey);
      return { processed: true };
    }

    const classification = classify(effectiveAt, key.expiresAt, key.deletedAt);
    const userId = key.assignedUserId;
    if (!userId) return { processed: true }; // defensivo: nunca deveria existir key.pixKey setado sem assignedUserId em algum momento

    const [receipt] = await tx.insert(temporaryPixKeyReceipts).values({
      providerTransactionId: transaction.id, endToEndId: transaction.endToEndIdentifier,
      temporaryPixKeyId: key.id, temporaryPixSessionId: key.assignedSessionId, userId,
      addressKey: transaction.addressKey, grossAmountCents, providerFeeCents, platformFeeCents, netAmountCents,
      effectiveAt, classification, rawTransaction: transaction,
    }).onConflictDoNothing({ target: temporaryPixKeyReceipts.endToEndId }).returning();
    if (!receipt) return { processed: false }; // já existia (retry de webhook) — sem crédito duplicado

    await creditCashIn(tx, {
      userId, idempotencyKey: `tmppix:${transaction.endToEndIdentifier}`,
      valorBaseCents: grossAmountCents, taxaCents: platformFeeCents, custoGatewayCents: providerFeeCents,
      provider: 'asaas', providerRef: transaction.id,
    });

    const [createdTx] = await tx.select({ id: transacoes.id }).from(transacoes)
      .where(eq(transacoes.idempotencyKey, `tmppix:${transaction.endToEndIdentifier}`));
    if (createdTx) {
      await tx.update(temporaryPixKeyReceipts).set({ transacaoId: createdTx.id }).where(eq(temporaryPixKeyReceipts.id, receipt.id));
    }

    return { processed: true, creditedUserId: userId };
  });
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/temporary-pix-key-credit.test.ts`
Expected: PASS (7 testes)

- [ ] **Step 5: Estender `src/lib/payments/asaas/webhook-handler.ts`** — adicionar branch ANTES do `// demais eventos: ack silencioso`, depois do bloco `else if (TRANSFER_DONE...)`:

```ts
    } else if (PAID_EVENTS.has(event) && payment && !payment.externalReference && payment.billingType === 'PIX') {
      // Pix recebido diretamente numa EVP do pool (sem externalReference — cobrança,
      // boleto e link de pagamento SEMPRE têm externalReference; só o Payment que a
      // Asaas cria automaticamente pra um Pix direto-na-chave chega sem ela).
      const pixTransactionId = payment.pixTransaction ? String(payment.pixTransaction) : null;
      if (pixTransactionId) {
        const { getAsaasAddressKeys } = await import('@/lib/payments/instance');
        const { processTemporaryPixKeyPayment } = await import('@/services/temporary-pix-key-credit');
        const asaasAddressKeys = await getAsaasAddressKeys();
        const providerEventId = eventId || `${String(payment.id)}:${event}`;
        const r = await processTemporaryPixKeyPayment(db, asaasAddressKeys, {
          providerEventId, paymentId: String(payment.id), pixTransactionId,
        });
        if (r.creditedUserId) {
          try {
            const { getPix } = await import('@/lib/payments/instance');
            const pix = await getPix();
            const { maybeAutoWithdraw } = await import('@/services/auto-withdrawal');
            await maybeAutoWithdraw(db, pix, r.creditedUserId);
          } catch (e) {
            console.error('[asaas-webhook/temp-pix-key] maybeAutoWithdraw falhou', e);
          }
        }
      } else {
        console.error('[asaas-webhook/temp-pix-key] PAYMENT_RECEIVED sem externalReference nem pixTransaction — evento inesperado', { paymentId: payment.id });
      }
```

> Esse `} else if (...) {` encadeia com o `if (PAID_EVENTS.has(event) && payment?.externalReference) { ... } else if (TRANSFER_DONE... ) { ... }` já existente — adicione como uma 3ª perna do mesmo `if/else if` (não um bloco novo separado), senão o `else if (TRANSFER_DONE...)` original nunca mais roda pra eventos de payment. Releia o arquivo atual (Task de pesquisa já trouxe o conteúdo completo) antes de editar pra encaixar a chave certa.

- [ ] **Step 6: Teste de integração do webhook** — o arquivo `webhook-handler.test.ts` já mocka `@/lib/payments/instance` com `vi.mock('@/lib/payments/instance', async (orig) => ({ ...(await orig()), getPix: vi.fn(...) }))` (linha 28-31). Estender ESSE MESMO bloco pra incluir `getAsaasAddressKeys`, e adicionar um novo `vi.mock` pro serviço de crédito, exatamente no padrão já usado pro `processBoletoWebhookMock`:

```ts
// adicionar no topo do arquivo, junto dos mocks já existentes:
const processTemporaryPixKeyPaymentMock = vi.fn(
  async (..._args: unknown[]): Promise<{ processed: boolean; creditedUserId?: string }> => ({ processed: true, creditedUserId: undefined }),
);
vi.mock('@/services/temporary-pix-key-credit', () => ({
  processTemporaryPixKeyPayment: (...args: unknown[]) => processTemporaryPixKeyPaymentMock(...args),
}));

// alterar o vi.mock('@/lib/payments/instance', ...) já existente (linhas 28-31) pra:
vi.mock('@/lib/payments/instance', async (orig) => ({
  ...(await (orig as () => Promise<Record<string, unknown>>)()),
  getPix: vi.fn(async () => ({})),
  getAsaasAddressKeys: vi.fn(async () => ({})),
}));
```

E no `beforeEach` do describe principal, adicionar `processTemporaryPixKeyPaymentMock.mockClear();` junto dos outros `.mockClear()` já existentes (linha 80-81).

Novo `describe` no fim do arquivo, mesmo padrão do `describe('handleAsaasWebhook — roteamento boleto (sem DB)', ...)` (lógica de roteamento pura, não precisa de `ensureMigrated`):

```ts
describe('handleAsaasWebhook — roteamento chave pix temporária (sem DB)', () => {
  beforeEach(() => {
    processTemporaryPixKeyPaymentMock.mockClear();
    processTemporaryPixKeyPaymentMock.mockResolvedValue({ processed: true, creditedUserId: undefined });
  });

  it('PAYMENT_RECEIVED sem externalReference e com pixTransaction roteia pra processTemporaryPixKeyPayment', async () => {
    const res = await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_1',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_1', billingType: 'PIX', pixTransaction: 'tx_1' },
    }));
    expect(res.status).toBe(200);
    expect(processTemporaryPixKeyPaymentMock).toHaveBeenCalledTimes(1);
    expect(processTemporaryPixKeyPaymentMock).toHaveBeenCalledWith(expect.anything(), expect.anything(), {
      providerEventId: 'evt_temp_1', paymentId: 'pay_temp_1', pixTransactionId: 'tx_1',
    });
  });

  it('creditou (creditedUserId truthy): dispara maybeAutoWithdraw best-effort mesmo se ele lançar', async () => {
    processTemporaryPixKeyPaymentMock.mockResolvedValueOnce({ processed: true, creditedUserId: 'u1' });
    maybeAutoWithdrawMock.mockClear();
    maybeAutoWithdrawMock.mockRejectedValueOnce(new Error('withdraw boom'));
    const res = await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_2',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_2', billingType: 'PIX', pixTransaction: 'tx_2' },
    }));
    expect(res.status).toBe(200); // ack preservado apesar do hook lançar
    expect(maybeAutoWithdrawMock).toHaveBeenCalledTimes(1);
  });

  it('sem pixTransaction: loga e faz ack, não chama processTemporaryPixKeyPayment', async () => {
    const res = await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_3',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_3', billingType: 'PIX' },
    }));
    expect(res.status).toBe(200);
    expect(processTemporaryPixKeyPaymentMock).not.toHaveBeenCalled();
  });

  it('cobrança normal (com externalReference) continua no fluxo antigo, não roteia pra chave temporária', async () => {
    const res = await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_4',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_4', billingType: 'PIX', externalReference: '00000000-0000-0000-0000-000000000000', pixTransaction: 'tx_4' },
    }));
    expect(res.status).toBe(200);
    expect(processTemporaryPixKeyPaymentMock).not.toHaveBeenCalled();
  });
});
```

Rode `npx vitest run src/lib/payments/asaas/webhook-handler.test.ts` até passar (incluindo os testes pré-existentes, sem regressão) antes de seguir.

- [ ] **Step 7: Rodar toda a suíte do webhook + typecheck**

Run: `npx tsc --noEmit && npx vitest run src/lib/payments/asaas/webhook-handler.test.ts src/services/temporary-pix-key-credit.test.ts`
Expected: PASS, sem regressão nos testes pré-existentes do webhook (boleto/cobranca/transfer)

- [ ] **Step 8: Commit**

```bash
git add src/services/temporary-pix-key-credit.ts src/services/temporary-pix-key-credit.test.ts src/lib/payments/asaas/webhook-handler.ts src/lib/payments/asaas/webhook-handler.test.ts
git commit -m "feat(chave-pix-temporaria): credita ledger a partir do webhook global Asaas"
```

---

### Task 8: Server functions do usuário (criar / consultar / encerrar)

**Files:**
- Create: `src/lib/api/temporary-pix-key.functions.ts`
- Test: `src/lib/api/temporary-pix-key.functions.test.ts` (se o repo tiver teste de server function equivalente pra cobranca — ler `src/lib/api/cobranca.functions.test.ts` se existir e seguir o mesmo padrão; senão, testar via chamada direta dos serviços já cobertos nas Tasks 4-6, e cobrir aqui só a camada de autorização/validação)

**Interfaces:**
- Consumes: `reserveTemporaryPixKey`/`getCurrentTemporaryPixSession`/`closeTemporaryPixSession` (Task 5), `assertTempPixKeyEnabled`/`isTempPixKeyEnvEnabled` (Task 2).
- Produces:
  - `criarChaveTemporariaFn` (POST) → `{ id, key, status, createdAt, expiresAt, expiresInSeconds }`
  - `getChaveTemporariaAtualFn` (GET) → `{ id, key, status, expiresAt, expiresInSeconds } | null`
  - `encerrarChaveTemporariaFn` (POST) → `{ closed: boolean }`

- [ ] **Step 1: Implementar `src/lib/api/temporary-pix-key.functions.ts`**

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';
import { DomainError } from '@/lib/errors';
import { TEMP_PIX_KEY_CONFIG, isTempPixKeyEnvEnabled } from '@/config/temporary-pix-key';

function shapeSession(s: { id: string; expiresAt: Date }, key: { pixKey: string | null; status: string }) {
  const expiresInSeconds = Math.max(0, Math.round((s.expiresAt.getTime() - Date.now()) / 1000));
  return {
    id: s.id, key: key.pixKey, status: key.status,
    expiresAt: s.expiresAt.toISOString(), expiresInSeconds,
  };
}

export const criarChaveTemporariaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    if (!isTempPixKeyEnvEnabled()) {
      throw new DomainError('A chave Pix temporária está temporariamente indisponível.', 'TEMP_PIX_KEY_DISABLED');
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { assertTempPixKeyEnabled } = await import('@/services/platform-settings');
    const { assertVerified } = await import('@/services/verification');
    const { reserveTemporaryPixKey } = await import('@/services/temporary-pix-key-session');
    const db = getDb();

    await assertVerified(db, context.userId);
    await assertTempPixKeyEnabled(db);

    const { session, key } = await reserveTemporaryPixKey(db, context.userId, TEMP_PIX_KEY_CONFIG.ttlSeconds);
    return shapeSession(session, key);
  });

export const getChaveTemporariaAtualFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCurrentTemporaryPixSession } = await import('@/services/temporary-pix-key-session');
    const current = await getCurrentTemporaryPixSession(getDb(), context.userId);
    if (!current) return null;
    return shapeSession(current.session, current.key);
  });

export const encerrarChaveTemporariaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ sessionId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { closeTemporaryPixSession } = await import('@/services/temporary-pix-key-session');
    const r = await closeTemporaryPixSession(getDb(), { sessionId: data.sessionId, userId: context.userId, reason: 'USER_REQUESTED' });
    return r;
  });
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 3: Teste manual via vitest de integração leve** (se não houver precedente de teste de server function no repo, pule pra Step 4 — a cobertura de comportamento já está nas Tasks 4-6; esta camada só empacota auth+validação)

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/temporary-pix-key.functions.ts
git commit -m "feat(chave-pix-temporaria): server functions criar/consultar/encerrar sessão"
```

---

### Task 9: Cron de manutenção do pool + registro do schedule QStash

**Files:**
- Create: `src/routes/api/cron/temp-pix-key-maintenance.ts`
- Modify: `src/routes/api/admin/registrar-schedules.ts`
- Modify: `vercel.json` (opcional — ver nota)

**Interfaces:**
- Produces: rota `POST /api/cron/temp-pix-key-maintenance`, que roda em sequência: `replenishPool` → `pollActivatingKeys` → `expireDueSessions` → `requestDeletionForExpiringKeys` → `pollDeletingKeys`.

- [ ] **Step 1: Criar `src/routes/api/cron/temp-pix-key-maintenance.ts`** (mesmo esqueleto de auth QStash de `flow-jobs.ts` — copiar `verifyQStashSignature` literalmente)

```ts
import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { timingSafeEqual } from "node:crypto";

async function verifyQStashSignature(request: Request): Promise<boolean> {
  const currentKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextKey = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!currentKey && !nextKey) {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) return true;
    const auth = request.headers.get("authorization") ?? "";
    const expected = `Bearer ${cronSecret}`;
    return auth.length === expected.length && timingSafeEqual(Buffer.from(auth), Buffer.from(expected));
  }
  const signature = request.headers.get("upstash-signature");
  if (!signature) return false;
  const body = await request.text();
  for (const key of [currentKey, nextKey].filter(Boolean) as string[]) {
    try {
      const [header, payload, sig] = signature.split(".");
      const data = `${header}.${payload}`;
      const cryptoKey = await crypto.subtle.importKey(
        "raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["verify"],
      );
      const sigBytes = Uint8Array.from(atob(sig.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      if (await crypto.subtle.verify("HMAC", cryptoKey, sigBytes, new TextEncoder().encode(data))) return true;
    } catch { /* tenta a próxima chave */ }
  }
  return false;
}

export const Route = createFileRoute("/api/cron/temp-pix-key-maintenance")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authorized = await verifyQStashSignature(request.clone());
        if (!authorized) return new Response("unauthorized", { status: 401 });

        const { db } = await import("@/db/client");
        const { getAsaasAddressKeys } = await import("@/lib/payments/instance");
        const { isTempPixKeyEnabled } = await import("@/services/platform-settings");
        const { isTempPixKeyEnvEnabled, TEMP_PIX_KEY_CONFIG } = await import("@/config/temporary-pix-key");

        if (!isTempPixKeyEnvEnabled() || !(await isTempPixKeyEnabled(db))) {
          return new Response(JSON.stringify({ ok: true, skipped: "disabled" }), {
            status: 200, headers: { "Content-Type": "application/json" },
          });
        }

        const asaas = await getAsaasAddressKeys();
        try {
          const { replenishPool, pollActivatingKeys } = await import("@/services/temporary-pix-key-pool");
          const { expireDueSessions, requestDeletionForExpiringKeys, pollDeletingKeys } = await import("@/services/temporary-pix-key-expiration");

          const replenish = await replenishPool(db, asaas, TEMP_PIX_KEY_CONFIG);
          const activation = await pollActivatingKeys(db, asaas, TEMP_PIX_KEY_CONFIG);
          const expiration = await expireDueSessions(db);
          const deletionRequests = await requestDeletionForExpiringKeys(db, asaas);
          const deletion = await pollDeletingKeys(db, asaas, TEMP_PIX_KEY_CONFIG);

          return new Response(JSON.stringify({ ok: true, replenish, activation, expiration, deletionRequests, deletion }), {
            status: 200, headers: { "Content-Type": "application/json" },
          });
        } catch (e) {
          console.error("[cron/temp-pix-key-maintenance] falhou:", e);
          return new Response(JSON.stringify({ ok: false, error: String(e) }), {
            status: 500, headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});
```

> A verificação Bearer acima usa `timingSafeEqual` em vez do `===` simples do `flow-jobs.ts` original (pequena melhoria de segurança, consistente com `safeEqual` já usado em `asaas.$token.ts` — não é regressão, é a mesma prática já presente noutro arquivo do repo). Se preferir bit-a-bit idêntico ao `flow-jobs.ts` existente por consistência de cópia, use `===` — ambos são aceitáveis aqui.

- [ ] **Step 2: Adicionar ao array `TARGETS` de `src/routes/api/admin/registrar-schedules.ts`**

```ts
  { name: 'temp-pix-key-maintenance', path: '/api/cron/temp-pix-key-maintenance', cron: '*/1 * * * *' },
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 4: Commit**

```bash
git add src/routes/api/cron/temp-pix-key-maintenance.ts src/routes/api/admin/registrar-schedules.ts
git commit -m "feat(chave-pix-temporaria): cron de manutenção do pool (QStash a cada minuto)"
```

> Nota operacional: depois do deploy, um admin precisa chamar `POST /api/admin/registrar-schedules` uma vez pra registrar o novo schedule na QStash (mesmo mecanismo já usado pros outros crons de 5min/1min do repo) — documentar isso no runbook (Task 12).

---

### Task 10: Admin — toggle + visão do pool

**Files:**
- Modify: `src/lib/api/admin-platform.functions.ts`
- Modify: `src/routes/admin.configuracoes.tsx`
- Create: `src/lib/api/admin-temp-pix-key.functions.ts`
- Create: `src/routes/admin.chave-pix-temporaria.tsx` (ou adicionar seção na página de integrações existente — ver nota)

**Interfaces:**
- Produces:
  - `setTempPixKeyEnabledFn` (admin, mesmo padrão de `setWalletSettingsFn`)
  - `getTempPixKeyPoolStatusFn` (admin) → `{ available: number; occupied: number; byStatus: Record<string, number>; lastCreateAttemptAt: string | null }`

- [ ] **Step 1: Adicionar ao `platform.functions` existente em `src/lib/api/admin-platform.functions.ts`** (mesmo padrão do bloco `setWalletSettingsFn` — ler o arquivo primeiro pra replicar exatamente o `adminMiddleware`/log de auditoria já usado)

```ts
export const setTempPixKeyEnabledFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({ enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setTempPixKeyEnabled } = await import('@/services/platform-settings');
    const db = getDb();
    await setTempPixKeyEnabled(db, data.enabled);
    // seguir o MESMO padrão de log de auditoria usado por setWalletSettingsFn (ver linha
    // `action: 'admin.platform.wallet_settings'` no arquivo) — copiar a chamada de audit log
    // existente, trocando a action pra 'admin.platform.temp_pix_key_enabled'.
    return { ok: true };
  });
```

Também incluir `tempPixKeyEnabled` no retorno de `getPlatformSettingsFn` já existente (adicionar `tempPixKey: await isTempPixKeyEnabled(db)` no objeto retornado, igual `wallets: await getWalletSettings(db)`).

- [ ] **Step 2: Criar `src/lib/api/admin-temp-pix-key.functions.ts`**

```ts
import { createServerFn } from '@tanstack/react-start';
import { adminMiddleware } from './admin.functions';

export const getTempPixKeyPoolStatusFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { temporaryPixKeys, platformSettings } = await import('@/db/schema');
    const { count } = await import('drizzle-orm');
    const db = getDb();

    const rows = await db.select({ status: temporaryPixKeys.status, n: count() })
      .from(temporaryPixKeys).groupBy(temporaryPixKeys.status);

    const byStatus: Record<string, number> = {};
    for (const r of rows) byStatus[r.status] = r.n;

    const occupied = ['CREATING', 'ACTIVATING', 'AVAILABLE', 'ASSIGNED', 'EXPIRING', 'DELETION_REQUESTED']
      .reduce((acc, s) => acc + (byStatus[s] ?? 0), 0);

    const [settings] = await db.select({ v: platformSettings.tempPixKeyLastCreateAttemptAt }).from(platformSettings);

    return {
      available: byStatus.AVAILABLE ?? 0,
      occupied,
      byStatus,
      lastCreateAttemptAt: settings?.v ? settings.v.toISOString() : null,
    };
  });
```

> `adminMiddleware` vem de `src/lib/api/admin.functions.ts` (mesmo diretório) — confirme o caminho relativo real (`./admin.functions`) antes de colar.

- [ ] **Step 3: Estender `src/routes/admin.configuracoes.tsx`** — adicionar 1 `Switch` a mais no card "Carteiras" existente (mesmo padrão de `walletToggle.mutate(...)`), ligado a `setTempPixKeyEnabledFn`, com um texto explicando o kill switch de env var (`TEMP_PIX_KEY_ENABLED`) que precisa estar ligado ANTES do toggle funcionar — ler o card existente (linhas ~75-121 do arquivo) e replicar o padrão de `checked`/`onCheckedChange`/`disabled` usado nos outros 4 switches daquele card.

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 5: Testar manualmente no browser** (dev server): logar como admin, abrir `/admin/configuracoes`, confirmar que o novo switch aparece e liga/desliga sem erro (mesmo com `TEMP_PIX_KEY_ENABLED` ausente do `.env.local` — o toggle DB deve salvar normalmente, só o uso final é que fica bloqueado pelo kill switch de env).

- [ ] **Step 6: Commit**

```bash
git add src/lib/api/admin-platform.functions.ts src/lib/api/admin-temp-pix-key.functions.ts src/routes/admin.configuracoes.tsx
git commit -m "feat(chave-pix-temporaria): admin — toggle + status do pool"
```

---

### Task 11: Reconciliação — reparo de créditos pendentes

**Files:**
- Create: `src/services/temporary-pix-key-reconciliation.ts`
- Test: `src/services/temporary-pix-key-reconciliation.test.ts`
- Modify: `src/routes/api/cron/temp-pix-key-maintenance.ts` (chamar no mesmo tick, ou schedule separado — ver nota)

**Interfaces:**
- Produces: `repairPendingCredits(db: DB): Promise<{ repaired: number; stillFailing: number }>` — encontra `temporary_pix_key_receipts` com `classification` que deveria ter gerado crédito (tudo exceto `ORPHAN_KEY`) mas `transacao_id IS NULL`, e tenta creditar de novo (idempotente via `creditCashIn`).

> Escopo desta task é deliberadamente menor que o spec §12 completo: o spec pede comparar transações Pix da Asaas com os recebimentos — mas a API da Asaas não expõe um endpoint de listagem de transações Pix por período (só consulta individual por id, já usada no webhook). Sem esse endpoint, a reconciliação "cega" (Asaas → nosso banco) não é implementável com o cliente atual. O que É implementável e cobre o caso de falha mais provável (crédito não efetivado após o receipt já ter sido gravado, ex.: crash entre os 2 passos) é reparar receipts órfãos de crédito. Documentar a limitação — não fingir uma reconciliação completa que a API não sustenta.

- [ ] **Step 1: Escrever testes que falham** (`src/services/temporary-pix-key-reconciliation.test.ts`)

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { repairPendingCredits } from '@/services/temporary-pix-key-reconciliation';
import { temporaryPixKeyReceipts, contas } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('temporary-pix-key-reconciliation', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credita um receipt VALID_IN_WINDOW com transacaoId nulo (crédito que falhou antes)', async () => {
    const { user } = await createUser();
    await testDb.insert(temporaryPixKeyReceipts).values({
      providerTransactionId: 'tx1', endToEndId: 'E001', userId: user.id,
      addressKey: 'evp-1', grossAmountCents: 5000, providerFeeCents: 199, platformFeeCents: 150, netAmountCents: 4850,
      classification: 'VALID_IN_WINDOW', rawTransaction: {},
    });

    const r = await repairPendingCredits(testDb);
    expect(r).toEqual({ repaired: 1, stillFailing: 0 });

    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoAsaasCents).toBe(4850); // netAmountCents já gravado no receipt (grossAmountCents - platformFeeCents)
    const [receipt] = await testDb.select().from(temporaryPixKeyReceipts);
    expect(receipt.transacaoId).not.toBeNull();
  });

  it('não mexe em receipt ORPHAN_KEY (sem userId, não é reparável automaticamente)', async () => {
    await testDb.insert(temporaryPixKeyReceipts).values({
      providerTransactionId: 'tx2', endToEndId: 'E002', addressKey: 'evp-x',
      grossAmountCents: 1000, netAmountCents: 1000, classification: 'ORPHAN_KEY', rawTransaction: {},
    });
    const r = await repairPendingCredits(testDb);
    expect(r).toEqual({ repaired: 0, stillFailing: 0 });
  });

  it('não mexe em receipt já creditado (transacaoId preenchido)', async () => {
    const { user } = await createUser();
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    await testDb.insert(temporaryPixKeyReceipts).values({
      providerTransactionId: 'tx3', endToEndId: 'E003', userId: user.id, addressKey: 'evp-1',
      grossAmountCents: 1000, netAmountCents: 1000, classification: 'VALID_IN_WINDOW',
      rawTransaction: {}, transacaoId: null,
    });
    // simula já creditado noutra rodada, sem depender de transacaoId pra não creditar de novo
    await repairPendingCredits(testDb);
    const before = (await testDb.select().from(contas).where(eq(contas.userId, user.id)))[0].saldoAsaasCents;
    const r2 = await repairPendingCredits(testDb);
    expect(r2).toEqual({ repaired: 0, stillFailing: 0 });
    const after = (await testDb.select().from(contas).where(eq(contas.userId, user.id)))[0].saldoAsaasCents;
    expect(after).toBe(before);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/temporary-pix-key-reconciliation.test.ts`
Expected: FAIL — módulo não existe

- [ ] **Step 3: Implementar `src/services/temporary-pix-key-reconciliation.ts`**

```ts
import { and, eq, isNull, ne } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { temporaryPixKeyReceipts, transacoes } from '@/db/schema';
import { creditCashIn } from '@/services/ledger';

/** Rede de segurança pra receipts que foram gravados mas o crédito no ledger não chegou a
 *  acontecer (ex.: processo derrubado entre o INSERT do receipt e o creditCashIn — janela
 *  estreita, mas existente, na função original em temporary-pix-key-credit.ts). Idempotente
 *  via idempotencyKey do ledger — nunca credita 2x mesmo rodando repetidamente. */
export async function repairPendingCredits(db: DB): Promise<{ repaired: number; stillFailing: number }> {
  const pending = await db.select().from(temporaryPixKeyReceipts).where(and(
    isNull(temporaryPixKeyReceipts.transacaoId),
    ne(temporaryPixKeyReceipts.classification, 'ORPHAN_KEY'),
  ));

  let repaired = 0;
  let stillFailing = 0;

  for (const receipt of pending) {
    if (!receipt.userId) continue;
    try {
      await creditCashIn(db, {
        userId: receipt.userId, idempotencyKey: `tmppix:${receipt.endToEndId}`,
        // Usa a tarifa e o custo JÁ GRAVADOS no receipt no momento do recebimento (não
        // recalcula pelo schedule atual — o admin pode ter mudado o schedule desde então;
        // reparar tem que reproduzir o que teria sido creditado naquele momento).
        valorBaseCents: receipt.grossAmountCents, taxaCents: receipt.platformFeeCents, custoGatewayCents: receipt.providerFeeCents,
        provider: 'asaas', providerRef: receipt.providerTransactionId,
      });
      const [tx] = await db.select({ id: transacoes.id }).from(transacoes)
        .where(eq(transacoes.idempotencyKey, `tmppix:${receipt.endToEndId}`));
      if (tx) {
        await db.update(temporaryPixKeyReceipts).set({ transacaoId: tx.id }).where(eq(temporaryPixKeyReceipts.id, receipt.id));
        repaired += 1;
      } else {
        stillFailing += 1;
      }
    } catch (err) {
      console.error('[temp-pix-key-reconciliation] falha ao reparar receipt', receipt.id, err);
      stillFailing += 1;
    }
  }
  return { repaired, stillFailing };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/temporary-pix-key-reconciliation.test.ts`
Expected: PASS (3 testes)

- [ ] **Step 5: Adicionar ao cron de manutenção** (`src/routes/api/cron/temp-pix-key-maintenance.ts`, dentro do mesmo `try`, depois do `pollDeletingKeys`)

```ts
          const { repairPendingCredits } = await import("@/services/temporary-pix-key-reconciliation");
          const reconciliation = await repairPendingCredits(db);
```

E incluir `reconciliation` no corpo da `Response` de sucesso, junto dos outros campos já retornados.

- [ ] **Step 6: Typecheck + regressão do cron**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 7: Commit**

```bash
git add src/services/temporary-pix-key-reconciliation.ts src/services/temporary-pix-key-reconciliation.test.ts src/routes/api/cron/temp-pix-key-maintenance.ts
git commit -m "feat(chave-pix-temporaria): reparo idempotente de créditos pendentes (reconciliação v1)"
```

---

### Task 12: UI do usuário — aba "Chave Temporária" em Receber

**Files:**
- Modify: `src/routes/app.receber.tsx`

**Interfaces:**
- Consumes: `criarChaveTemporariaFn`/`getChaveTemporariaAtualFn`/`encerrarChaveTemporariaFn` (Task 8).

- [ ] **Step 1: Ler o arquivo completo de `src/routes/app.receber.tsx`** antes de editar — a página já tem um seletor de carteira (`onlyup`/`ggpix`/`asaas`) pra gerar cobrança com valor fixo. A chave temporária é um modo DIFERENTE (sem valor fixo, chave aberta por 20min) — não encaixar como uma 4ª "carteira" no mesmo seletor (`WALLET_LABEL`/`WALLET_THEME`), e sim como uma aba irmã no topo da página (`Tabs`/`TabsList` do design system já usado noutras páginas do repo — conferir `src/components/ui/tabs.tsx` ou equivalente).

- [ ] **Step 2: Adicionar estado + query da aba nova** (dentro do componente `Receber`, junto dos outros `useState`/`useQuery` já existentes)

```tsx
const [activeTab, setActiveTab] = useState<'cobranca' | 'temporaria'>('cobranca');

const tempKeyQuery = useQuery({
  queryKey: ['temp-pix-key-current'],
  queryFn: () => getChaveTemporariaAtualFn(),
  refetchInterval: activeTab === 'temporaria' ? 5_000 : false,
  enabled: activeTab === 'temporaria',
});

const [countdown, setCountdown] = useState(0);
useEffect(() => {
  if (!tempKeyQuery.data) { setCountdown(0); return; }
  setCountdown(tempKeyQuery.data.expiresInSeconds);
  const id = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
  return () => clearInterval(id);
}, [tempKeyQuery.data?.id]);
```

- [ ] **Step 3: Handlers de gerar/encerrar**

```tsx
const gerarChaveTemp = useMutation({
  mutationFn: () => criarChaveTemporariaFn(),
  onSuccess: () => tempKeyQuery.refetch(),
  onError: (e: Error) => toast.error(e.message || 'Não foi possível gerar a chave temporária.'),
});

const encerrarChaveTemp = useMutation({
  mutationFn: (sessionId: string) => encerrarChaveTemporariaFn({ data: { sessionId } }),
  onSuccess: () => tempKeyQuery.refetch(),
});
```

- [ ] **Step 4: JSX da aba** (bloco simples: botão "Gerar chave temporária" quando `!tempKeyQuery.data`, ou card com chave + contador + botão copiar + botão encerrar quando existir sessão ativa)

```tsx
{activeTab === 'temporaria' && (
  <div className="space-y-4">
    {!tempKeyQuery.data ? (
      <EmptyState
        title="Nenhuma chave temporária ativa"
        description="Gere uma chave Pix aleatória válida por 20 minutos para receber pagamentos avulsos."
        action={
          <button onClick={() => gerarChaveTemp.mutate()} disabled={gerarChaveTemp.isPending}>
            {gerarChaveTemp.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Gerar chave temporária'}
          </button>
        }
      />
    ) : (
      <div className="rounded-lg border p-4 space-y-3">
        <p className="text-sm text-muted-foreground">Expira em {Math.floor(countdown / 60)}:{String(countdown % 60).padStart(2, '0')}</p>
        <p className="font-mono text-sm break-all">{tempKeyQuery.data.key}</p>
        <button onClick={() => navigator.clipboard.writeText(tempKeyQuery.data!.key ?? '')}>
          <Copy className="h-4 w-4" /> Copiar chave
        </button>
        <button onClick={() => encerrarChaveTemp.mutate(tempKeyQuery.data!.id)} disabled={encerrarChaveTemp.isPending}>
          Encerrar agora
        </button>
      </div>
    )}
  </div>
)}
```

> Este bloco é um esqueleto funcional mínimo, não o design final — ajustar classes/componentes pra bater com o design system real do resto da página (`StatCard`, `PageHeader`, etc. já importados no topo do arquivo). O objetivo do step é ter os 3 fluxos (gerar, copiar, encerrar) funcionando de ponta a ponta; refinamento visual pode ser uma iteração separada.

- [ ] **Step 5: Importar as 3 server functions no topo do arquivo**

```tsx
import { criarChaveTemporariaFn, getChaveTemporariaAtualFn, encerrarChaveTemporariaFn } from '@/lib/api/temporary-pix-key.functions';
```

- [ ] **Step 6: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 7: Testar no browser** (dev server: `pnpm dev`)
1. Ligar `TEMP_PIX_KEY_ENABLED=true` no `.env.local` e reiniciar o dev server.
2. Logar como admin, ligar o toggle em `/admin/configuracoes` (Task 10).
3. Rodar manualmente `POST /api/cron/temp-pix-key-maintenance` uma vez (via curl com o `CRON_SECRET` local, ou temporariamente sem verificação em dev) pra popular o pool.
4. Ir em `/app/receber`, aba "Chave Temporária", clicar em gerar — confirmar que aparece a chave e o contador regressivo.
5. Clicar em "Encerrar agora" — confirmar que a chave some da tela.

- [ ] **Step 8: Commit**

```bash
git add src/routes/app.receber.tsx
git commit -m "feat(chave-pix-temporaria): UI de gerar/copiar/encerrar chave na aba Receber"
```

---

### Task 13: Env vars + runbook + validação final

**Files:**
- Modify: `.env.local` (chaves sem valor, só documentação local)
- Create: `docs/runbook-chave-pix-temporaria.md`

- [ ] **Step 1: Adicionar ao `.env.local`** (só as chaves, sem valor — credenciais Asaas já existem via `provider-credentials`)

```env
TEMP_PIX_KEY_ENABLED=
TEMP_PIX_KEY_TTL_SECONDS=
TEMP_PIX_KEY_POOL_TARGET=
TEMP_PIX_KEY_POOL_MAX=
TEMP_PIX_KEY_CREATE_INTERVAL_SECONDS=
TEMP_PIX_KEY_ACTIVATION_TIMEOUT_SECONDS=
TEMP_PIX_KEY_DELETION_TIMEOUT_SECONDS=
TEMP_PIX_KEY_DAILY_LIMIT_PER_USER=
```

- [ ] **Step 2: Criar `docs/runbook-chave-pix-temporaria.md`** com as seções do spec §20 (pool zerado, chave presa em exclusão, pagamento órfão, divergência de saldo), adaptadas aos nomes reais desta implementação:

```markdown
# Runbook — Chave Pix Temporária

## Pool zerado (nenhuma chave AVAILABLE)
1. `SELECT status, count(*) FROM temporary_pix_keys GROUP BY status;` (ou `/admin` → card Chave Temporária, Task 10).
2. Ver `last_error_message` das linhas em ERROR.
3. Confirmar que o schedule QStash `temp-pix-key-maintenance` está ativo (`GET https://qstash.upstash.io/v2/schedules` com o token).
4. Não apagar registros manualmente — deixar o próprio worker reciclar.

## Chave presa em DELETION_REQUESTED
1. `SELECT * FROM temporary_pix_keys WHERE status = 'DELETION_REQUESTED' ORDER BY deletion_requested_at;`
2. Consultar `cannot_be_deleted_reason`.
3. Se excedeu `TEMP_PIX_KEY_DELETION_TIMEOUT_SECONDS`, escalar ao suporte Asaas.

## Pagamento em chave desconhecida (ORPHAN_KEY)
1. `SELECT * FROM temporary_pix_key_receipts WHERE classification = 'ORPHAN_KEY';`
2. Verificar se a `address_key` corresponde a uma EVP criada fora deste sistema.
3. Nunca creditar automaticamente — encaminhar pra operação financeira.

## Créditos pendentes (receipt sem transacao_id)
1. `SELECT * FROM temporary_pix_key_receipts WHERE transacao_id IS NULL AND classification != 'ORPHAN_KEY';`
2. O cron de manutenção já tenta reparar a cada minuto (Task 11) — se persistir por >1h, investigar erro em `creditCashIn` manualmente.
```

- [ ] **Step 3: Rodar a suíte completa**

Run: `pnpm test`
Expected: baseline pré-existente (17 falhas/825 skips) + todos os testes novos desta feature passando, zero regressão.

- [ ] **Step 4: Typecheck final**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 5: Commit**

```bash
git add .env.local docs/runbook-chave-pix-temporaria.md
git commit -m "docs(chave-pix-temporaria): env vars + runbook operacional"
```

---

## Gap conhecido (spec §15 — observabilidade)

Este plano cobre logs (`console.error` nos pontos de falha) e uma visão de pool no admin (Task 10), mas **não** implementa as métricas estruturadas (`temporary_pix_keys_by_status`, `pix_receipts_orphan_total`, etc.) nem alertas automáticos do spec §15 — o repo não tem hoje nenhuma integração de métricas/alerting (Prometheus, Datadog, Sentry) pra este tipo de contador se plugar; adicionar uma agora seria introduzir infraestrutura nova não pedida pelo resto do produto. Se isso for bloqueante pra ligar em produção, é um plano à parte (instrumentação da plataforma como um todo), não um item desta feature.

## Notas de compliance (spec §14) — NÃO automatizável por este plano

Antes de ligar `TEMP_PIX_KEY_ENABLED=true` em produção, o spec exige validação comercial/contratual com a Asaas (uso da conta pra múltiplos usuários internos, ciclos recorrentes de criação/exclusão de EVP, tarifas, KYC/PLD-FT). Isso está fora do escopo de código — deixar `TEMP_PIX_KEY_ENABLED` ausente/false em produção até essa validação acontecer é a defesa que este plano já implementa (Global Constraints).
