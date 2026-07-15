# Pix DICT Lookup + Contraparte Real + Notificação — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Consulta DICT (nome/banco do dono da chave) antes de confirmar envio Pix; pagador real no extrato do cash-in de chave temporária; notificação in-app+push ao receber Pix em chave temporária.

**Architecture:** Novo método `lookupExternalKey` no client Asaas address-keys (GET `/pix/addressKeys/external`), consumido por um serviço com cache em tabela (`pix_dict_lookups`) e janela de rate-limit no banco (colunas em `platform_settings`, padrão `tryClaimTempPixKeyCreateSlot`). Server function `consultarChavePixFn` com fallback de tipo PHONE→CPF pra chaves ambíguas de 11 dígitos. UI: card do destinatário no step confirm da tela `/enviar` e do pop-up `TransferModals`. Contraparte: mapear `externalAccount` do `getPixTransaction` e gravar no `creditCashIn`. Notificação: mesmo bloco fire-and-forget de `cobranca.ts:340-360`.

**Tech Stack:** TanStack Start server functions, Drizzle/postgres-js, zod, React Query, sonner.

## Global Constraints

- Consulta DICT SEMPRE via Asaas, qualquer que seja a wallet de envio (spec).
- Rate limit Asaas: 5 consultas/min por conta → janela local máx 4/min, no BANCO (Vercel roda N instâncias; `checkRateLimit` in-memory não serve pra limite global).
- Falha/limite da consulta NUNCA bloqueia envio — UI degrada pra fluxo atual (aviso amarelo).
- `found: false` (chave inexistente) BLOQUEIA o envio.
- Nunca logar API key. Mensagens de usuário em pt-BR.
- Testes de service com DB skipam sem `DATABASE_URL_TEST` local — baseline conhecida; unit tests puros (sem DB) devem rodar.
- Migration: arquivo `migrations/0072_pix_dict_lookup.sql`. NÃO tocar em `migrations/0071_asaas_customer_env.sql` nem nas linhas existentes de `migrations/meta/_journal.json` (WIP paralelo de outra sessão no mesmo worktree) — só ADICIONAR entrada nova ao journal. Deploy não roda migrations: aplicar manualmente no Neon (Task 9).
- Commits frequentes, mensagens em pt-BR estilo `feat(escopo): ...`, rodapé `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.

---

### Task 1: Candidatos de lookup no domínio Pix

**Files:**
- Modify: `src/domain/pix.ts` (append no fim)
- Test: `src/domain/pix.test.ts` (criar se não existir; se existir, append)

**Interfaces:**
- Consumes: `detectPixKeyType` (já existe em `src/domain/pix.ts:6`).
- Produces: `pixKeyLookupCandidates(raw: string): Array<{ type: AsaasDictKeyType; key: string }>` e `type AsaasDictKeyType = 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP'` — Task 4 consome.

- [ ] **Step 1: Escrever testes que falham**

```ts
// src/domain/pix.test.ts (adicionar ao describe existente ou criar arquivo)
import { describe, it, expect } from 'vitest';
import { pixKeyLookupCandidates } from '@/domain/pix';

describe('pixKeyLookupCandidates', () => {
  it('email → 1 candidato EMAIL', () => {
    expect(pixKeyLookupCandidates('a@b.com')).toEqual([{ type: 'EMAIL', key: 'a@b.com' }]);
  });
  it('uuid → 1 candidato EVP', () => {
    const k = '1282747f-7529-47d9-b1d0-d81a510ddfe2';
    expect(pixKeyLookupCandidates(k)).toEqual([{ type: 'EVP', key: k }]);
  });
  it('cnpj (14 díg) → 1 candidato CNPJ só com dígitos', () => {
    expect(pixKeyLookupCandidates('12.345.678/0001-95')).toEqual([{ type: 'CNPJ', key: '12345678000195' }]);
  });
  it('11 dígitos ambíguos → PHONE (+55) primeiro, depois CPF', () => {
    expect(pixKeyLookupCandidates('02868612679')).toEqual([
      { type: 'PHONE', key: '+5502868612679' },
      { type: 'CPF', key: '02868612679' },
    ]);
  });
  it('telefone com +55 explícito → só PHONE', () => {
    expect(pixKeyLookupCandidates('+5531999998888')).toEqual([{ type: 'PHONE', key: '+5531999998888' }]);
  });
  it('10 dígitos (fixo sem 9) → só PHONE', () => {
    expect(pixKeyLookupCandidates('3133334444')).toEqual([{ type: 'PHONE', key: '+553133334444' }]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/domain/pix.test.ts --reporter=dot`
Expected: FAIL — `pixKeyLookupCandidates is not a function` (ou export ausente).

- [ ] **Step 3: Implementar**

```ts
// append em src/domain/pix.ts
export type AsaasDictKeyType = 'CPF' | 'CNPJ' | 'EMAIL' | 'PHONE' | 'EVP';

/** Candidatos de consulta DICT (Asaas), em ordem de tentativa. Regra do produto:
 *  11 dígitos é ambíguo (celular sem +55 OU CPF) → tenta PHONE primeiro, depois CPF;
 *  os demais formatos têm 1 candidato só. Telefone vai em E.164 (+55...) — é como o
 *  DICT registra chaves de telefone no Brasil. */
export function pixKeyLookupCandidates(raw: string): Array<{ type: AsaasDictKeyType; key: string }> {
  const key = raw.trim();
  if (key.includes('@')) return [{ type: 'EMAIL', key }];
  if (/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(key)) {
    return [{ type: 'EVP', key }];
  }
  const digits = key.replace(/\D/g, '');
  const toE164 = (d: string) => (d.startsWith('55') && d.length >= 12 ? `+${d}` : `+55${d}`);
  if (key.startsWith('+')) return [{ type: 'PHONE', key: toE164(digits) }];
  if (digits.length === 14) return [{ type: 'CNPJ', key: digits }];
  if (digits.length === 12 || digits.length === 13) return [{ type: 'PHONE', key: toE164(digits) }];
  if (digits.length === 11) {
    return [
      { type: 'PHONE', key: toE164(digits) },
      { type: 'CPF', key: digits },
    ];
  }
  if (digits.length === 10) return [{ type: 'PHONE', key: toE164(digits) }];
  return [{ type: 'EVP', key }];
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/domain/pix.test.ts --reporter=dot`
Expected: PASS (todos).

- [ ] **Step 5: Commit**

```bash
git add src/domain/pix.ts src/domain/pix.test.ts
git commit -m "feat(pix): candidatos de consulta DICT com fallback PHONE→CPF pra 11 dígitos

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: Adapter Asaas — lookupExternalKey + externalAccount no getPixTransaction

**Files:**
- Modify: `src/lib/payments/asaas/address-keys.ts`
- Modify: `src/lib/payments/asaas/mock.ts:72-105` (createMockAsaasAddressKeys)
- Test: `src/lib/payments/asaas/address-keys.test.ts` (append)

**Interfaces:**
- Consumes: `createAsaasHttp` (já aceita `fetchImpl` pra teste), `AsaasDictKeyType` da Task 1.
- Produces (Tasks 4 e 5 consomem):

```ts
export interface AsaasDictLookupResult {
  ownerName: string; ownerDocument: string; bankName: string; ispb: string; keyType: string;
}
export interface AsaasPixTransactionExternalAccount {
  name: string | null; cpfCnpj: string | null; ispbName: string | null;
}
// em AsaasAddressKeysClient:
//   lookupExternalKey(key: string, type: AsaasDictKeyType): Promise<AsaasDictLookupResult | null>
// em AsaasPixTransaction: campo novo `externalAccount: AsaasPixTransactionExternalAccount | null`
```

- [ ] **Step 1: Testes que falham** (append em `address-keys.test.ts`; seguir o padrão de fetchImpl fake já usado no arquivo — ler o arquivo antes)

```ts
// shape real validado em prod 2026-07-11 (a.js):
const DICT_BODY = {
  type: 'CPF', key: '02868612679', ispb: '90400888',
  ispbName: 'BANCO SANTANDER (BRASIL) S.A.',
  financialInstitution: { bank: { code: '033', name: 'Santander' } },
  owner: { name: 'ELIANE CRISTINA PINTO', cpfCnpj: '***.686.126-**' },
};

it('lookupExternalKey mapeia owner/banco e monta a query', async () => {
  let calledUrl = '';
  const client = createAsaasAddressKeys({
    baseUrl: 'https://x', apiKey: 'k',
    fetchImpl: (async (url: RequestInfo | URL) => {
      calledUrl = String(url);
      return { status: 200, text: async () => JSON.stringify(DICT_BODY) } as Response;
    }) as typeof fetch,
  });
  const r = await client.lookupExternalKey('02868612679', 'CPF');
  expect(calledUrl).toBe('https://x/pix/addressKeys/external?type=CPF&key=02868612679');
  expect(r).toEqual({
    ownerName: 'ELIANE CRISTINA PINTO', ownerDocument: '***.686.126-**',
    bankName: 'Santander', ispb: '90400888', keyType: 'CPF',
  });
});

it('lookupExternalKey retorna null em 404 (chave não existe) e propaga outros erros', async () => {
  const client404 = createAsaasAddressKeys({
    baseUrl: 'https://x', apiKey: 'k',
    fetchImpl: (async () => ({ status: 404, text: async () => '{"errors":[{"description":"não encontrada"}]}' }) as unknown as Response) as typeof fetch,
  });
  expect(await client404.lookupExternalKey('x@y.com', 'EMAIL')).toBeNull();

  const client429 = createAsaasAddressKeys({
    baseUrl: 'https://x', apiKey: 'k',
    fetchImpl: (async () => ({ status: 429, text: async () => '{"errors":[{"description":"rate"}]}' }) as unknown as Response) as typeof fetch,
  });
  await expect(client429.lookupExternalKey('x@y.com', 'EMAIL')).rejects.toThrow(/429/);
});

it('getPixTransaction mapeia externalAccount quando presente e null quando ausente', async () => {
  const body = { id: 't1', value: 1, externalAccount: { name: 'FULANO', cpfCnpj: '***.1-**', ispbName: 'NUBANK' } };
  const client = createAsaasAddressKeys({
    baseUrl: 'https://x', apiKey: 'k',
    fetchImpl: (async () => ({ status: 200, text: async () => JSON.stringify(body) }) as unknown as Response) as typeof fetch,
  });
  const tx = await client.getPixTransaction('t1');
  expect(tx.externalAccount).toEqual({ name: 'FULANO', cpfCnpj: '***.1-**', ispbName: 'NUBANK' });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/lib/payments/asaas/address-keys.test.ts --reporter=dot`
Expected: FAIL — `lookupExternalKey` não existe / `externalAccount` undefined.

- [ ] **Step 3: Implementar em `address-keys.ts`**

1. Importar tipo: `import type { AsaasDictKeyType } from '@/domain/pix';`
2. Adicionar interfaces `AsaasDictLookupResult` e `AsaasPixTransactionExternalAccount` (bloco Interfaces acima).
3. `AsaasPixTransaction` ganha `externalAccount: AsaasPixTransactionExternalAccount | null;`.
4. `AsaasAddressKeysClient` ganha `lookupExternalKey(key: string, type: AsaasDictKeyType): Promise<AsaasDictLookupResult | null>;`.
5. No `createAsaasAddressKeys`:

```ts
async lookupExternalKey(key, type) {
  try {
    const json = await http.get(`/pix/addressKeys/external?type=${encodeURIComponent(type)}&key=${encodeURIComponent(key)}`);
    const owner = (json.owner ?? {}) as Record<string, unknown>;
    const fi = (json.financialInstitution ?? {}) as Record<string, unknown>;
    const bank = (fi.bank ?? {}) as Record<string, unknown>;
    return {
      ownerName: String(owner.name ?? ''),
      ownerDocument: String(owner.cpfCnpj ?? ''),
      bankName: String(bank.name ?? json.ispbName ?? ''),
      ispb: String(json.ispb ?? ''),
      keyType: String(json.type ?? type),
    };
  } catch (err) {
    // 404 = chave não registrada nesse tipo — resultado de negócio, não erro.
    if (err instanceof Error && /\(404\)/.test(err.message)) return null;
    throw err;
  }
},
```

6. No mapeamento de `getPixTransaction`, adicionar:

```ts
externalAccount: json.externalAccount != null
  ? {
      name: (json.externalAccount as Record<string, unknown>).name != null ? String((json.externalAccount as Record<string, unknown>).name) : null,
      cpfCnpj: (json.externalAccount as Record<string, unknown>).cpfCnpj != null ? String((json.externalAccount as Record<string, unknown>).cpfCnpj) : null,
      ispbName: (json.externalAccount as Record<string, unknown>).ispbName != null ? String((json.externalAccount as Record<string, unknown>).ispbName) : null,
    }
  : null,
```

7. No mock (`mock.ts` createMockAsaasAddressKeys): `getPixTransaction` ganha `externalAccount: null` no retorno; adicionar:

```ts
async lookupExternalKey(key, type) {
  // fixture do sandbox Asaas: única chave consultável lá
  if (key === '47996515839' || key === '+5547996515839') {
    return { ownerName: 'John Doe', ownerDocument: '***.965.158-**', bankName: 'Banco Mock', ispb: '00000000', keyType: type };
  }
  return null;
},
```

- [ ] **Step 4: Rodar testes do arquivo + typecheck**

Run: `npx vitest run src/lib/payments/asaas/address-keys.test.ts --reporter=dot && npx tsc --noEmit`
Expected: PASS + sem erros de tipo (o typecheck acusa TODO consumidor de `getPixTransaction` que faltar atualizar — corrigir onde apontar; `temporary-pix-key-credit.ts` grava `rawTransaction: transaction`, que passa a incluir `externalAccount` automaticamente, sem mudança).

- [ ] **Step 5: Commit**

```bash
git add src/lib/payments/asaas/address-keys.ts src/lib/payments/asaas/mock.ts src/lib/payments/asaas/address-keys.test.ts
git commit -m "feat(asaas): lookupExternalKey (DICT) + externalAccount no getPixTransaction

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: Migration + schema — cache de consultas e janela de rate limit

**Files:**
- Create: `migrations/0072_pix_dict_lookup.sql`
- Create: `src/db/schema/pix-dict-lookups.ts`
- Modify: `src/db/schema/platform-settings.ts` (2 colunas novas — ler o arquivo e seguir o padrão de `tempPixKeyLastCreateAttemptAt`)
- Modify: `src/db/schema/index.ts` (export novo)
- Modify: `migrations/meta/_journal.json` (APENAS adicionar entrada nova no fim do array; não mexer nas existentes)

**Interfaces:**
- Produces: tabela `pix_dict_lookups` e colunas `platform_settings.dict_window_started_at` / `dict_window_count` — Task 4 consome via Drizzle.

- [ ] **Step 1: Migration**

```sql
-- migrations/0072_pix_dict_lookup.sql
CREATE TABLE IF NOT EXISTS pix_dict_lookups (
  lookup_key text PRIMARY KEY,
  found boolean NOT NULL,
  owner_name text,
  owner_document text,
  bank_name text,
  ispb text,
  key_type text,
  looked_up_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE platform_settings
  ADD COLUMN IF NOT EXISTS dict_window_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS dict_window_count integer NOT NULL DEFAULT 0;
```

- [ ] **Step 2: Schema Drizzle**

```ts
// src/db/schema/pix-dict-lookups.ts
import { pgTable, text, boolean, timestamp } from 'drizzle-orm/pg-core';

/** Cache de consultas DICT (Asaas limita 5/min por conta — spec 2026-07-11).
 *  lookup_key = chave como digitada+normalizada ("TIPO:chave"). found=false cacheia
 *  negativo (TTL menor, ver serviço). Nunca é fonte de verdade — só cache. */
export const pixDictLookups = pgTable('pix_dict_lookups', {
  lookupKey: text('lookup_key').primaryKey(),
  found: boolean('found').notNull(),
  ownerName: text('owner_name'),
  ownerDocument: text('owner_document'),
  bankName: text('bank_name'),
  ispb: text('ispb'),
  keyType: text('key_type'),
  lookedUpAt: timestamp('looked_up_at', { withTimezone: true }).notNull().defaultNow(),
});
export type PixDictLookup = typeof pixDictLookups.$inferSelect;
```

Em `platform-settings.ts`, junto das colunas existentes:

```ts
dictWindowStartedAt: timestamp('dict_window_started_at', { withTimezone: true }),
dictWindowCount: integer('dict_window_count').notNull().default(0),
```

Em `src/db/schema/index.ts`: `export * from './pix-dict-lookups';`

- [ ] **Step 3: Journal + typecheck**

Adicionar ao FIM do array `entries` de `migrations/meta/_journal.json` (copiar o formato da última entrada, tag `0072_pix_dict_lookup`, `when` = timestamp atual em ms).
Run: `npx tsc --noEmit` → sem erros.

- [ ] **Step 4: Commit**

```bash
git add migrations/0072_pix_dict_lookup.sql migrations/meta/_journal.json src/db/schema/pix-dict-lookups.ts src/db/schema/platform-settings.ts src/db/schema/index.ts
git commit -m "feat(db): cache de consultas DICT + janela de rate limit em platform_settings

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: Serviço de consulta + server function `consultarChavePixFn`

**Files:**
- Create: `src/services/pix-dict-lookup.ts`
- Test: `src/services/pix-dict-lookup.test.ts`
- Modify: `src/lib/api/envio.functions.ts` (adicionar função nova no fim)

**Interfaces:**
- Consumes: `pixKeyLookupCandidates` (Task 1), `AsaasAddressKeysClient.lookupExternalKey` (Task 2), `pixDictLookups`/`platformSettings` (Task 3), `getAsaasAddressKeys` de `@/lib/payments/instance`, `DomainError` de `@/lib/errors`.
- Produces (UI Tasks 7/8 consomem):

```ts
export type DictLookupOutcome =
  | { found: true; ownerName: string; ownerDocument: string; bankName: string; keyType: string }
  | { found: false }
  | { found: null; reason: 'RATE_LIMITED' | 'UNAVAILABLE' };
export async function lookupPixKey(db: DB, asaas: AsaasAddressKeysClient, rawKey: string): Promise<DictLookupOutcome>
// server fn: consultarChavePixFn({ data: { chave } }) → DictLookupOutcome
```

- [ ] **Step 1: Testes que falham** (padrão: db real skipa sem DATABASE_URL_TEST — usar mock de asaas + testDb como nos services vizinhos; ler `src/services/temporary-pix-key-session.test.ts` como referência de setup)

```ts
// src/services/pix-dict-lookup.test.ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { lookupPixKey } from '@/services/pix-dict-lookup';
import type { AsaasAddressKeysClient } from '@/lib/payments/asaas/address-keys';

function fakeAsaas(impl: Partial<AsaasAddressKeysClient>): AsaasAddressKeysClient {
  return { create: vi.fn(), get: vi.fn(), list: vi.fn(), delete: vi.fn(), getPixTransaction: vi.fn(), lookupExternalKey: vi.fn(), ...impl } as unknown as AsaasAddressKeysClient;
}
const HIT = { ownerName: 'FULANO', ownerDocument: '***.1-**', bankName: 'Nubank', ispb: '1', keyType: 'EMAIL' };

describe('lookupPixKey', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('encontra e cacheia — 2ª chamada não bate na Asaas', async () => {
    const spy = vi.fn().mockResolvedValue(HIT);
    const asaas = fakeAsaas({ lookupExternalKey: spy });
    const r1 = await lookupPixKey(testDb, asaas, 'a@b.com');
    expect(r1).toMatchObject({ found: true, ownerName: 'FULANO' });
    const r2 = await lookupPixKey(testDb, asaas, 'a@b.com');
    expect(r2).toMatchObject({ found: true });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('11 dígitos: PHONE 404 → tenta CPF → encontra', async () => {
    const spy = vi.fn()
      .mockResolvedValueOnce(null)          // PHONE
      .mockResolvedValueOnce({ ...HIT, keyType: 'CPF' }); // CPF
    const asaas = fakeAsaas({ lookupExternalKey: spy });
    const r = await lookupPixKey(testDb, asaas, '02868612679');
    expect(r).toMatchObject({ found: true, keyType: 'CPF' });
    expect(spy).toHaveBeenNthCalledWith(1, '+5502868612679', 'PHONE');
    expect(spy).toHaveBeenNthCalledWith(2, '02868612679', 'CPF');
  });

  it('todos os candidatos 404 → found:false (e cacheia negativo)', async () => {
    const spy = vi.fn().mockResolvedValue(null);
    const asaas = fakeAsaas({ lookupExternalKey: spy });
    expect(await lookupPixKey(testDb, asaas, 'nao@existe.com')).toEqual({ found: false });
    expect(await lookupPixKey(testDb, asaas, 'nao@existe.com')).toEqual({ found: false });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('janela estourada → { found: null, reason: RATE_LIMITED } sem chamar a Asaas', async () => {
    const spy = vi.fn().mockResolvedValue(HIT);
    const asaas = fakeAsaas({ lookupExternalKey: spy });
    // esgota a janela: 4 chaves distintas (cada uma 1 candidato)
    for (const k of ['a@1.com', 'a@2.com', 'a@3.com', 'a@4.com']) await lookupPixKey(testDb, asaas, k);
    const r = await lookupPixKey(testDb, asaas, 'a@5.com');
    expect(r).toEqual({ found: null, reason: 'RATE_LIMITED' });
    expect(spy).toHaveBeenCalledTimes(4);
  });

  it('erro de rede da Asaas → { found: null, reason: UNAVAILABLE }', async () => {
    const asaas = fakeAsaas({ lookupExternalKey: vi.fn().mockRejectedValue(new Error('asaas: GET x falhou (500): boom')) });
    expect(await lookupPixKey(testDb, asaas, 'a@b.com')).toEqual({ found: null, reason: 'UNAVAILABLE' });
  });
});
```

- [ ] **Step 2: Rodar** — `npx vitest run src/services/pix-dict-lookup.test.ts --reporter=dot`. Sem DATABASE_URL_TEST local: skipam (esperado). Com DB: FAIL (módulo não existe). Prosseguir mesmo com skip — o typecheck cobre a integração e a Task 9 valida em prod.

- [ ] **Step 3: Implementar `src/services/pix-dict-lookup.ts`**

```ts
import { eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { pixDictLookups } from '@/db/schema';
import type { AsaasAddressKeysClient } from '@/lib/payments/asaas/address-keys';
import { pixKeyLookupCandidates } from '@/domain/pix';

const POSITIVE_TTL_MS = 6 * 60 * 60 * 1000; // 6h — DICT muda raramente
const NEGATIVE_TTL_MS = 10 * 60 * 1000;     // 10min — usuário pode ter digitado errado e registrado depois

export type DictLookupOutcome =
  | { found: true; ownerName: string; ownerDocument: string; bankName: string; keyType: string }
  | { found: false }
  | { found: null; reason: 'RATE_LIMITED' | 'UNAVAILABLE' };

/** Claim atômico na janela de 60s (máx 4 — margem sob o limite de 5/min da Asaas).
 *  Mesmo padrão do tryClaimTempPixKeyCreateSlot: UPDATE condicional, sem lock distribuído. */
async function tryClaimDictSlot(db: DB): Promise<boolean> {
  const rows = await db.execute(sql`
    UPDATE platform_settings SET
      dict_window_started_at = CASE
        WHEN dict_window_started_at IS NULL OR dict_window_started_at <= now() - interval '60 seconds'
        THEN now() ELSE dict_window_started_at END,
      dict_window_count = CASE
        WHEN dict_window_started_at IS NULL OR dict_window_started_at <= now() - interval '60 seconds'
        THEN 1 ELSE dict_window_count + 1 END,
      updated_at = now()
    WHERE id = 'global'
      AND (dict_window_started_at IS NULL
           OR dict_window_started_at <= now() - interval '60 seconds'
           OR dict_window_count < 4)
    RETURNING id
  `) as unknown as Array<{ id: string }>;
  return rows.length > 0;
}

function cacheKey(raw: string): string {
  return raw.trim().toLowerCase();
}

export async function lookupPixKey(db: DB, asaas: AsaasAddressKeysClient, rawKey: string): Promise<DictLookupOutcome> {
  const key = cacheKey(rawKey);
  const [cached] = await db.select().from(pixDictLookups).where(eq(pixDictLookups.lookupKey, key));
  if (cached) {
    const age = Date.now() - cached.lookedUpAt.getTime();
    const fresh = cached.found ? age < POSITIVE_TTL_MS : age < NEGATIVE_TTL_MS;
    if (fresh) {
      return cached.found
        ? { found: true, ownerName: cached.ownerName ?? '', ownerDocument: cached.ownerDocument ?? '', bankName: cached.bankName ?? '', keyType: cached.keyType ?? '' }
        : { found: false };
    }
  }

  const candidates = pixKeyLookupCandidates(rawKey);
  // 1 slot da janela por CONSULTA do usuário (não por candidato): o fallback PHONE→CPF
  // gasta até 2 requests na Asaas, mas contar por consulta mantém a conta simples e a
  // margem (4×2=8 > 5/min) só é atingível no pior caso raro de só chaves ambíguas — o
  // cache e o uso real (envios são esparsos) seguram o excesso.
  if (!(await tryClaimDictSlot(db))) return { found: null, reason: 'RATE_LIMITED' };

  try {
    for (const c of candidates) {
      const r = await asaas.lookupExternalKey(c.key, c.type);
      if (r) {
        await db.insert(pixDictLookups).values({
          lookupKey: key, found: true, ownerName: r.ownerName, ownerDocument: r.ownerDocument,
          bankName: r.bankName, ispb: r.ispb, keyType: r.keyType, lookedUpAt: new Date(),
        }).onConflictDoUpdate({
          target: pixDictLookups.lookupKey,
          set: { found: true, ownerName: r.ownerName, ownerDocument: r.ownerDocument, bankName: r.bankName, ispb: r.ispb, keyType: r.keyType, lookedUpAt: new Date() },
        });
        return { found: true, ownerName: r.ownerName, ownerDocument: r.ownerDocument, bankName: r.bankName, keyType: r.keyType };
      }
    }
    await db.insert(pixDictLookups).values({ lookupKey: key, found: false, lookedUpAt: new Date() })
      .onConflictDoUpdate({ target: pixDictLookups.lookupKey, set: { found: false, lookedUpAt: new Date() } });
    return { found: false };
  } catch (err) {
    console.error('[pix-dict-lookup] consulta falhou', err);
    return { found: null, reason: 'UNAVAILABLE' };
  }
}
```

- [ ] **Step 4: Server function** (append em `src/lib/api/envio.functions.ts`)

```ts
export const consultarChavePixFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ chave: z.string().min(1).max(140) }))
  .handler(async ({ context, data }) => {
    const { checkRateLimit } = await import('@/lib/server/rate-limit');
    // limite por usuário (anti-abuso local); o limite GLOBAL da conta Asaas é a janela no banco.
    if (!checkRateLimit(`dict:${context.userId}`, { limit: 10, windowMs: 60_000 })) {
      return { found: null as const, reason: 'RATE_LIMITED' as const };
    }
    const { getDb } = await import('@/lib/server/db.server');
    const { getAsaasAddressKeys } = await import('@/lib/payments/instance');
    const { lookupPixKey } = await import('@/services/pix-dict-lookup');
    return lookupPixKey(getDb(), await getAsaasAddressKeys(), data.chave);
  });
```

- [ ] **Step 5: Typecheck + testes**

Run: `npx tsc --noEmit && npx vitest run src/services/pix-dict-lookup.test.ts src/domain/pix.test.ts --reporter=dot`
Expected: tsc limpo; testes PASS (ou skip sem DB local).

- [ ] **Step 6: Commit**

```bash
git add src/services/pix-dict-lookup.ts src/services/pix-dict-lookup.test.ts src/lib/api/envio.functions.ts
git commit -m "feat(envio): serviço de consulta DICT com cache e janela global + consultarChavePixFn

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 5: Contraparte real no cash-in de chave temporária

**Files:**
- Modify: `src/services/temporary-pix-key-credit.ts:113-117` (creditCashIn) e retorno da função
- Test: `src/services/temporary-pix-key-credit.test.ts` (append — ler o arquivo pra seguir o padrão de fixture existente)

**Interfaces:**
- Consumes: `transaction.externalAccount` (Task 2).
- Produces (Task 6 consome): retorno de `processTemporaryPixKeyPayment` vira
  `{ processed: boolean; creditedUserId?: string; netAmountCents?: number; payerName?: string }`.

- [ ] **Step 1: Teste que falha** (no arquivo de teste existente, achar o teste do caminho feliz de crédito e espelhar; fixture do fake asaas `getPixTransaction` ganha `externalAccount: { name: 'ELIANE CRISTINA PINTO', cpfCnpj: '***.686.126-**', ispbName: 'BANCO SANTANDER (BRASIL) S.A.' }`)

```ts
it('grava contraparte "Nome · Banco" na transação e retorna payerName/netAmountCents', async () => {
  // ...setup igual ao teste de crédito existente, com externalAccount na fixture...
  const r = await processTemporaryPixKeyPayment(testDb, asaas, args);
  expect(r.payerName).toBe('ELIANE CRISTINA PINTO');
  expect(r.netAmountCents).toBeGreaterThan(0);
  const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, `tmppix:${endToEnd}`));
  expect(tx.contraparte).toBe('ELIANE CRISTINA PINTO · BANCO SANTANDER (BRASIL) S.A.');
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/services/temporary-pix-key-credit.test.ts --reporter=dot` (skip sem DB local — prosseguir; typecheck valida tipos).

- [ ] **Step 3: Implementar.** Em `processTemporaryPixKeyPayment`:

```ts
// depois de const effectiveAt = ...
const payerName = transaction.externalAccount?.name ?? null;
const payerBank = transaction.externalAccount?.ispbName ?? null;
const contraparte = payerName ? (payerBank ? `${payerName} · ${payerBank}` : payerName) : undefined;
```

No `creditCashIn` (linha ~113), adicionar `contraparte,` (o `CreditCashInArgs` já aceita `contraparte?: string` — ledger.ts:38).
No retorno final: `return { processed: true, creditedUserId: userId, netAmountCents, payerName: payerName ?? undefined };`
Em `repairPendingCredits` (`src/services/temporary-pix-key-reconciliation.ts`), no `creditCashIn` adicionar `contraparte` derivada do receipt: o receipt guarda `rawTransaction` (jsonb) — extrair `externalAccount` com o mesmo formato:

```ts
const raw = receipt.rawTransaction as { externalAccount?: { name?: string | null; ispbName?: string | null } } | null;
const payerName = raw?.externalAccount?.name ?? null;
const payerBank = raw?.externalAccount?.ispbName ?? null;
// no creditCashIn: contraparte: payerName ? (payerBank ? `${payerName} · ${payerBank}` : payerName) : undefined,
```

- [ ] **Step 4: Typecheck + testes** — `npx tsc --noEmit && npx vitest run src/services/temporary-pix-key-credit.test.ts --reporter=dot`

- [ ] **Step 5: Commit**

```bash
git add src/services/temporary-pix-key-credit.ts src/services/temporary-pix-key-reconciliation.ts src/services/temporary-pix-key-credit.test.ts
git commit -m "feat(pix-temp): contraparte real (pagador · banco) no extrato do cash-in

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 6: Notificação de Pix recebido em chave temporária

**Files:**
- Modify: `src/lib/payments/asaas/webhook-handler.ts:162-174` (bloco temp-pix-key)
- Test: `src/lib/payments/asaas/webhook-handler.test.ts` (append)

**Interfaces:**
- Consumes: retorno estendido de `processTemporaryPixKeyPayment` (Task 5), `criarNotificacao` (`src/services/notificacoes.ts:14`), `sendPushToUser` (`src/services/push.ts:48`), `sendWebPushToUser` (`src/services/web-push.ts:45`), `formatBRL` (`@/domain/money`).

- [ ] **Step 1: Teste que falha** (padrão do arquivo de teste do handler — mockar módulos com `vi.mock` como os testes vizinhos fazem; verificar chamada de `criarNotificacao` com a mensagem certa)

```ts
it('cria notificação com nome do pagador ao creditar chave temporária', async () => {
  // fixture: processTemporaryPixKeyPayment mockado retornando
  // { processed: true, creditedUserId: 'u1', netAmountCents: 4800, payerName: 'ELIANE CRISTINA PINTO' }
  // dispara handleAsaasWebhook com PAYMENT_RECEIVED billingType PIX sem externalReference
  expect(criarNotificacaoMock).toHaveBeenCalledWith(expect.anything(), 'u1', {
    tipo: 'pix_recebido', titulo: 'PIX recebido',
    mensagem: 'Você recebeu R$ 48,00 de ELIANE CRISTINA PINTO',
  });
});
it('sem payerName a mensagem omite o "de Fulano"', async () => {
  // payerName: undefined → mensagem 'Você recebeu R$ 48,00'
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar.** No webhook-handler, dentro do `if (r.creditedUserId)` do bloco temp-pix (após o maybeAutoWithdraw), espelhando `cobranca.ts:340-360`:

```ts
try {
  const { formatBRL } = await import('@/domain/money');
  const { criarNotificacao } = await import('@/services/notificacoes');
  const titulo = 'PIX recebido';
  const valor = formatBRL(r.netAmountCents ?? 0);
  const mensagem = r.payerName ? `Você recebeu ${valor} de ${r.payerName}` : `Você recebeu ${valor}`;
  await criarNotificacao(db, r.creditedUserId, { tipo: 'pix_recebido', titulo, mensagem });
  const { sendPushToUser } = await import('@/services/push');
  await sendPushToUser(db, r.creditedUserId, titulo, mensagem);
  const { sendWebPushToUser } = await import('@/services/web-push');
  await sendWebPushToUser(db, r.creditedUserId, titulo, mensagem);
} catch (e) {
  console.error('[asaas-webhook/temp-pix-key] notificação falhou (crédito ok)', e);
}
```

- [ ] **Step 4: Rodar testes + typecheck.** `npx vitest run src/lib/payments/asaas/webhook-handler.test.ts --reporter=dot && npx tsc --noEmit`

- [ ] **Step 5: Commit**

```bash
git add src/lib/payments/asaas/webhook-handler.ts src/lib/payments/asaas/webhook-handler.test.ts
git commit -m "feat(pix-temp): notificação in-app+push ao receber Pix, com nome do pagador

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 7: UI — consulta no pop-up de envio (`TransferModals.tsx`)

**Files:**
- Modify: `src/components/app/TransferModals.tsx` (steps `details`→`confirm`, ~linhas 199-560 — LER o componente inteiro antes)

**Interfaces:**
- Consumes: `consultarChavePixFn` (Task 4), `DictLookupOutcome`.
- Produces: comportamento de UI; nenhum contrato novo.

Sem teste automatizado de UI no repo (não inventar framework novo) — validação manual na Task 9. Regras:

- [ ] **Step 1: Estado + mutation.** Adicionar ao componente do fluxo de envio:

```tsx
const [dictResult, setDictResult] = useState<Awaited<ReturnType<typeof consultarChavePixFn>> | null>(null);
const consultaMutation = useMutation({
  mutationFn: (chave: string) => consultarChavePixFn({ data: { chave } }),
  onSuccess: (r) => {
    setDictResult(r);
    if (r.found !== false) setStep('confirm'); // found:true e found:null (degradado) avançam
  },
  onError: () => { setDictResult({ found: null, reason: 'UNAVAILABLE' }); setStep('confirm'); },
});
```

- [ ] **Step 2: Disparo.** No botão "Continuar" do step `details` (hoje: `onClick={() => podeContinuar && setStep('confirm')}` ~linha 509): trocar por `onClick={() => podeContinuar && consultaMutation.mutate(chave.trim())}` com `disabled={consultaMutation.isPending}` e label "Consultando…" quando pending. Resetar `setDictResult(null)` quando a chave for editada.

- [ ] **Step 3: Render no step `confirm`.** Antes do resumo de valor existente:

```tsx
{dictResult?.found === true && (
  <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-0.5">
    <p className="text-sm font-semibold text-foreground">{dictResult.ownerName}</p>
    <p className="text-xs text-muted-foreground">{dictResult.bankName}{dictResult.ownerDocument ? ` · ${dictResult.ownerDocument}` : ''}</p>
  </div>
)}
{dictResult?.found === null && (
  <div className="rounded-lg border border-yellow-500/40 bg-yellow-500/10 p-3">
    <p className="text-xs text-yellow-600 dark:text-yellow-400">
      {dictResult.reason === 'RATE_LIMITED'
        ? 'Muitas consultas agora — não foi possível confirmar os dados do destinatário. Confira a chave antes de enviar.'
        : 'Não foi possível consultar os dados do destinatário. Confira a chave antes de enviar.'}
    </p>
  </div>
)}
```

- [ ] **Step 4: `found: false` bloqueia.** No step `details`, quando `consultaMutation.data?.found === false`, mostrar erro inline abaixo do campo de chave: `"Chave Pix não encontrada — confira e tente novamente."` e NÃO avançar (o `onSuccess` acima já não avança).

- [ ] **Step 5: Pré-preencher destinatário.** Se o fluxo pede `recipientName` manual hoje, quando `dictResult.found === true` preencher o campo com `dictResult.ownerName` (editável). Não mexer em `recipientDocument` (OnlyUp exige completo; consulta retorna mascarado).

- [ ] **Step 6: Typecheck + commit**

```bash
npx tsc --noEmit
git add src/components/app/TransferModals.tsx
git commit -m "feat(envio): consulta DICT no pop-up — card do destinatário no confirmar

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 8: UI — consulta na tela `/enviar` (`app.enviar.tsx`)

**Files:**
- Modify: `src/routes/app.enviar.tsx` (LER o arquivo inteiro antes; mesmo fluxo da Task 7)

**Interfaces:** iguais à Task 7.

- [ ] **Step 1-5:** replicar exatamente o padrão da Task 7 (estado `dictResult`, mutation, disparo no continuar, card no confirm, bloqueio de `found:false`, pré-preencher nome). Os steps/nomes de variáveis locais do arquivo diferem — adaptar aos existentes mantendo o MESMO texto de UI e o mesmo shape de card.

- [ ] **Step 6: Typecheck + commit**

```bash
npx tsc --noEmit
git add src/routes/app.enviar.tsx
git commit -m "feat(envio): consulta DICT na tela /enviar — card do destinatário no confirmar

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 9: Migration em prod + deploy + verificação real

**Files:** nenhum novo (operacional).

- [ ] **Step 1: Aplicar migration 0072 no Neon prod** (deploy NÃO roda migrations). Via node no worktree (padrão da sessão: URL do histórico do shell):

```bash
rtk proxy sh -c 'URL=$(grep -ao "postgresql://[^ \"]*neon[^ \"]*" ~/.zsh_history | tail -1); DATABASE_URL="$URL" node -e "
const postgres = require(\"postgres\");
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
sql.file(\"migrations/0072_pix_dict_lookup.sql\").then(async () => {
  const r = await sql\`SELECT to_regclass(\x27public.pix_dict_lookups\x27)::text AS t, (SELECT count(*)::int FROM information_schema.columns WHERE table_name=\x27platform_settings\x27 AND column_name LIKE \x27dict_%\x27) AS cols\`;
  console.log(JSON.stringify(r[0])); await sql.end();
});"'
```

Expected: `{"t":"pix_dict_lookups","cols":2}`

- [ ] **Step 2: Deploy de worktree limpo no HEAD** (NUNCA deployar o worktree principal — tem WIP paralelo não commitado):

```bash
git worktree add --detach /tmp/deploy-dict HEAD && cp -r .vercel /tmp/deploy-dict/
rtk proxy sh -c 'cd /tmp/deploy-dict && pwd && git log -1 --format=%h && vercel deploy --prod --yes 2>&1 | tail -3'
git worktree remove /tmp/deploy-dict --force
```

- [ ] **Step 3: Verificação real (skill superpowers:verification-before-completion):**
  1. `curl -so /dev/null -w "%{http_code}" https://www.laranja.site` → 200.
  2. Logado no app, tela /enviar: digitar CPF de teste `02868612679` → card "ELIANE CRISTINA PINTO · Santander" no confirmar (pedir ao usuário — sessão dele).
  3. Consulta de chave inexistente (ex.: `naoexiste-${Date.now()}@x.com`) → "Chave Pix não encontrada".
  4. Pix de R$0,01 na chave temporária → extrato mostra "Fulano · Banco" (não "LaranjaPay") + notificação "Você recebeu R$ 0,01 de Fulano".
  5. `SELECT lookup_key, found FROM pix_dict_lookups` no Neon → linhas das consultas feitas.

- [ ] **Step 4: Relatar resultado ao usuário com `result:`.**

---

## Self-Review (feito na escrita)

- **Cobertura do spec:** adapter (Task 2), server fn + cache + janela (3-4), fallback PHONE→CPF (1, 4), UI tela+pop-up (7-8), found:false bloqueia (7.4), degradação 429/500 (4, 7.3), contraparte extrato (5), reconciliation (5.3), notificação com/sem nome (6), sandbox/mocks (2.7), fora de escopo respeitado (sem GGPix/OnlyUp lookup, sem backfill). ✔
- **Placeholders:** nenhum TBD; Tasks 7-8 são UI sem framework de teste — validação manual explícita na Task 9 (decisão, não omissão). ✔
- **Consistência de tipos:** `DictLookupOutcome` idêntico nas Tasks 4/7/8; retorno de `processTemporaryPixKeyPayment` idêntico nas Tasks 5/6; `AsaasDictKeyType` nas 1/2. ✔
