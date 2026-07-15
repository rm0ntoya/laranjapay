# Configuração de Credenciais de Provedor via Admin — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tela no admin pra configurar as credenciais de Asaas, GGPix e Didit sem precisar redeployar — banco vence, env var como fallback.

**Architecture:** Tabela genérica `provider_credentials` (provider + key_name + valor cifrado) lida por um serviço com cache in-memory de 60s; `src/lib/payments/instance.ts` e `src/lib/didit/instance.ts` passam a resolver a credencial via esse serviço (async) em vez de ler `process.env` direto no module load; nova tela de admin + server functions pra escrever nessa tabela.

**Tech Stack:** Drizzle ORM/Postgres, `src/lib/crypto/secret-box.ts` (AES-256-GCM já existente), TanStack Start server functions, React Query.

**Spec:** `docs/superpowers/specs/2026-07-10-config-provedores-admin-design.md` — ler antes de começar.

## Global Constraints

- Gerenciador de pacotes: **pnpm**. Testes: `npx vitest run <arquivo>`.
- **Baseline de testes conhecido nesta sessão**: suite completa roda com 17 falhas pré-existentes (não relacionadas) quando `DATABASE_URL_TEST` está disponível; sem banco alcançável, testes de DB são skipped — isso NÃO é regressão.
- Segredos de infraestrutura da aplicação (`SESSION_SECRET`, `MOBILE_JWT_SECRET`, `TOKEN_ENC_KEY`, `CRON_SECRET`) **nunca** entram na tabela `provider_credentials` nem na UI — só env var, sempre. Nenhuma task deste plano deve tocar nesses 4 nomes.
- OnlyUp fica **fora de escopo** de credencial-por-banco nesta v1 (certificado PFX/mTLS). O único ajuste em `buildOnlyUp`/`onlyup` é de assinatura (async), sem mudança de comportamento interno.
- Toda mudança em `src/lib/payments/instance.ts` e `src/lib/didit/instance.ts` deve manter `npx tsc --noEmit` limpo em todo o repo ao final da task — o compilador é o oráculo de completude do refactor de call sites (chamar método num `Promise<T>` sem `await` é erro de build).
- Nunca logar ou retornar a chave completa pro client — só `maskToken(valor)` (já existe em `secret-box.ts`, mostra só os 4 últimos caracteres).
- Commits: conventional commits em PT-BR, mensagem curta.

---

### Task 1: Schema `provider_credentials` + migration 0065

**Files:**
- Create: `src/db/schema/provider-credentials.ts`
- Modify: `src/db/schema/index.ts`
- Create: `migrations/0065_provider_credentials.sql`
- Modify: `src/test/db.ts` (adicionar `provider_credentials` ao `truncateAll`)

**Interfaces:**
- Produces: tabela `providerCredentials` (drizzle) com colunas `id, provider, keyName, valueEncrypted, updatedAt, updatedBy`; unique `(provider, key_name)`.

- [ ] **Step 1: Criar `src/db/schema/provider-credentials.ts`**

```ts
import { pgTable, uuid, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

/**
 * Credenciais de provedor externo (Asaas, GGPix, Didit) configuráveis pelo admin sem
 * redeploy. `value_encrypted` sempre passa por secret-box.ts (AES-256-GCM) — mesmo campo
 * não-sensível como BASE_URL é cifrado, por uniformidade de código. Banco vence sobre env
 * var; ausência de linha aqui faz o serviço cair no fallback `process.env`.
 */
export const providerCredentials = pgTable(
  'provider_credentials',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    provider: text('provider').notNull(),
    keyName: text('key_name').notNull(),
    valueEncrypted: text('value_encrypted').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid('updated_by').references(() => users.id),
  },
  (t) => [uniqueIndex('provider_credentials_provider_key_uq').on(t.provider, t.keyName)],
);

export type ProviderCredentialRow = typeof providerCredentials.$inferSelect;
```

> Confira o padrão de PK usado em `src/db/schema/asaas-customers.ts` ou outro schema recente
> antes de escrever — se o repo usa `uuid('id').defaultRandom().primaryKey()` em vez de
> `.default(sql\`gen_random_uuid()\`)`, use a forma já estabelecida (achado real da Task 1 da
> feature Asaas: `defaultRandom()` é o padrão real do repo, não o `sql\`gen_random_uuid()\``
> usado em specs anteriores — confirmado em `account-setup-tokens.ts`/`funnel-bots.ts`).
> Mesma checagem pro formato do callback de índice único (array vs objeto).

- [ ] **Step 2: Exportar em `src/db/schema/index.ts`**

Adicionar `export * from './provider-credentials';` (mesma posição/estilo dos exports vizinhos).

- [ ] **Step 3: Criar `migrations/0065_provider_credentials.sql`**

Antes, confirme o último número real: `ls migrations | tail -3` (nesta sessão o último era
`0064_saldo_asaas.sql`; se já existir 0065 no momento da execução, use 0066 e ajuste o nome
em toda a task).

```sql
CREATE TABLE IF NOT EXISTS provider_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL,
  key_name text NOT NULL,
  value_encrypted text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES users(id)
);

CREATE UNIQUE INDEX IF NOT EXISTS provider_credentials_provider_key_uq
  ON provider_credentials (provider, key_name);
```

Registrar no journal (`migrations/meta/_journal.json`) seguindo exatamente o padrão da
entrada anterior (`0064_saldo_asaas` — mesma estrutura idx/version/when/tag/breakpoints,
idx sequencial, `when` maior que o anterior).

- [ ] **Step 4: Adicionar `provider_credentials` ao `truncateAll` em `src/test/db.ts`**

Adicionar `provider_credentials` à lista de tabelas do `TRUNCATE TABLE` existente (qualquer
posição na lista — é um único statement `CASCADE`, ordem não importa pra correção).

- [ ] **Step 5: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 6: Validar migration no banco de teste** (se `DATABASE_URL_TEST` alcançável nesta sessão; senão documentar e seguir — mesma limitação de sandbox já registrada nas tasks anteriores desta feature)

Run: `npx vitest run src/lib/server/db.server.test.ts`
Expected: PASS (ou ECONNREFUSED documentado)

- [ ] **Step 7: Commit**

```bash
git add src/db/schema/provider-credentials.ts src/db/schema/index.ts migrations/0065_provider_credentials.sql src/test/db.ts
git commit -m "feat(config-provedores): schema provider_credentials (migration 0065)"
```

---

### Task 2: Serviço `src/services/provider-credentials.ts`

**Files:**
- Create: `src/services/provider-credentials.ts`
- Test: `src/services/provider-credentials.test.ts`

**Interfaces:**
- Consumes: `providerCredentials` (Task 1), `encryptSecret`/`decryptSecret`/`maskToken` (`src/lib/crypto/secret-box.ts`, já existe).
- Produces:
  - `export type Provider = 'asaas' | 'ggpix' | 'didit';`
  - `export const ENV_VAR_MAP: Record<Provider, Record<string, string>>` — mapa fixo `provider.keyName -> nome da env var`, ver tabela abaixo.
  - `export async function getCredential(db: DB, provider: Provider, keyName: string): Promise<string | undefined>`
  - `export async function setCredential(db: DB, provider: Provider, keyName: string, value: string, updatedBy?: string): Promise<void>`
  - `export async function clearCredential(db: DB, provider: Provider, keyName: string): Promise<void>`
  - `export interface CredentialInfo { masked: string | null; source: 'db' | 'env' | 'none' }`
  - `export async function listCredentials(db: DB, provider: Provider): Promise<Record<string, CredentialInfo>>`
  - `export function invalidateCredentialCache(provider: Provider, keyName: string): void` (exportado só pra uso interno de `setCredential`/`clearCredential`, mas exposto pra o teste poder inspecionar isolamento de cache sem esperar TTL)

Mapa `ENV_VAR_MAP` (todas as chaves da spec §3):

```ts
export const ENV_VAR_MAP: Record<Provider, Record<string, string>> = {
  asaas: {
    API_KEY: 'ASAAS_API_KEY',
    WEBHOOK_TOKEN: 'ASAAS_WEBHOOK_TOKEN',
    BASE_URL: 'ASAAS_BASE_URL',
  },
  ggpix: {
    API_KEY: 'GGPIXAPI_API_KEY',
    WEBHOOK_TOKEN: 'GGPIXAPI_WEBHOOK_TOKEN',
    WEBHOOK_BEARER_TOKEN: 'GGPIXAPI_WEBHOOK_BEARER_TOKEN',
    WEBHOOK_HMAC_SECRET: 'GGPIXAPI_WEBHOOK_HMAC_SECRET',
    BASE_URL: 'GGPIXAPI_BASE_URL',
  },
  didit: {
    API_KEY: 'DIDIT_API_KEY',
    WEBHOOK_SECRET: 'DIDIT_WEBHOOK_SECRET',
  },
};
```

- [ ] **Step 1: Escrever testes que falham** (`src/services/provider-credentials.test.ts`)

```ts
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq, and } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { providerCredentials } from '@/db/schema';
import {
  getCredential,
  setCredential,
  clearCredential,
  listCredentials,
} from './provider-credentials';

describe('provider-credentials', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    vi.unstubAllEnvs();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sem banco e sem env var: retorna undefined', async () => {
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBeUndefined();
  });

  it('sem banco, com env var: cai no fallback', async () => {
    vi.stubEnv('ASAAS_API_KEY', 'env-value-123');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('env-value-123');
  });

  it('setCredential grava cifrado; getCredential decifra e prioriza banco sobre env var', async () => {
    vi.stubEnv('ASAAS_API_KEY', 'env-value-should-lose');
    await setCredential(testDb, 'asaas', 'API_KEY', 'db-value-wins');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('db-value-wins');

    const [row] = await testDb.select().from(providerCredentials)
      .where(and(eq(providerCredentials.provider, 'asaas'), eq(providerCredentials.keyName, 'API_KEY')));
    expect(row.valueEncrypted).not.toBe('db-value-wins');
    expect(row.valueEncrypted.startsWith('v1.')).toBe(true);
  });

  it('clearCredential remove a linha do banco e volta a cair no fallback env var', async () => {
    vi.stubEnv('ASAAS_API_KEY', 'env-fallback');
    await setCredential(testDb, 'asaas', 'API_KEY', 'db-value');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('db-value');

    await clearCredential(testDb, 'asaas', 'API_KEY');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('env-fallback');
  });

  it('setCredential invalida só a entrada específica do cache, não as outras', async () => {
    await setCredential(testDb, 'asaas', 'API_KEY', 'v1');
    await setCredential(testDb, 'ggpix', 'API_KEY', 'ggpix-v1');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('v1');
    expect(await getCredential(testDb, 'ggpix', 'API_KEY')).toBe('ggpix-v1');

    await setCredential(testDb, 'asaas', 'API_KEY', 'v2');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('v2');
    expect(await getCredential(testDb, 'ggpix', 'API_KEY')).toBe('ggpix-v1');
  });

  it('listCredentials retorna masked + source para cada key_name do provider', async () => {
    vi.stubEnv('ASAAS_WEBHOOK_TOKEN', 'env-webhook-token-xyz');
    await setCredential(testDb, 'asaas', 'API_KEY', 'abcd1234');

    const list = await listCredentials(testDb, 'asaas');
    expect(list.API_KEY).toEqual({ masked: '****1234', source: 'db' });
    expect(list.WEBHOOK_TOKEN).toEqual({ masked: '****-xyz', source: 'env' });
    expect(list.BASE_URL).toEqual({ masked: null, source: 'none' });
  });
});
```

> `vi.stubEnv`/`vi.unstubAllEnvs` são utilitários nativos do Vitest — confirmar que o
> arquivo de setup do projeto não já faz algo incompatível (ler `vitest.config.ts` antes).
> Adaptar `criarUsuario`/factories se algum teste precisar de um `updatedBy` real — os casos
> acima não precisam (passam `updatedBy` undefined, coluna é nullable).

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/provider-credentials.test.ts`
Expected: FAIL — módulo `./provider-credentials` não existe

- [ ] **Step 3: Implementar `src/services/provider-credentials.ts`**

```ts
import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { providerCredentials } from '@/db/schema';
import { encryptSecret, decryptSecret, maskToken } from '@/lib/crypto/secret-box';

export type Provider = 'asaas' | 'ggpix' | 'didit';

export const ENV_VAR_MAP: Record<Provider, Record<string, string>> = {
  asaas: {
    API_KEY: 'ASAAS_API_KEY',
    WEBHOOK_TOKEN: 'ASAAS_WEBHOOK_TOKEN',
    BASE_URL: 'ASAAS_BASE_URL',
  },
  ggpix: {
    API_KEY: 'GGPIXAPI_API_KEY',
    WEBHOOK_TOKEN: 'GGPIXAPI_WEBHOOK_TOKEN',
    WEBHOOK_BEARER_TOKEN: 'GGPIXAPI_WEBHOOK_BEARER_TOKEN',
    WEBHOOK_HMAC_SECRET: 'GGPIXAPI_WEBHOOK_HMAC_SECRET',
    BASE_URL: 'GGPIXAPI_BASE_URL',
  },
  didit: {
    API_KEY: 'DIDIT_API_KEY',
    WEBHOOK_SECRET: 'DIDIT_WEBHOOK_SECRET',
  },
};

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { value: string | undefined; expiresAt: number }>();

function cacheKey(provider: Provider, keyName: string): string {
  return `${provider}:${keyName}`;
}

export function invalidateCredentialCache(provider: Provider, keyName: string): void {
  cache.delete(cacheKey(provider, keyName));
}

/** Banco vence sobre env var. Cache de 60s por (provider, keyName) — evita 1 SELECT por
 *  chamada de adapter sem exigir redeploy pra propagar uma troca feita no admin. */
export async function getCredential(db: DB, provider: Provider, keyName: string): Promise<string | undefined> {
  const key = cacheKey(provider, keyName);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const [row] = await db.select().from(providerCredentials)
    .where(and(eq(providerCredentials.provider, provider), eq(providerCredentials.keyName, keyName)));

  const value = row ? decryptSecret(row.valueEncrypted) : process.env[ENV_VAR_MAP[provider][keyName]];
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

export async function setCredential(
  db: DB, provider: Provider, keyName: string, value: string, updatedBy?: string,
): Promise<void> {
  const values = {
    provider, keyName, valueEncrypted: encryptSecret(value),
    updatedAt: new Date(), updatedBy: updatedBy ?? null,
  };
  await db.insert(providerCredentials).values(values)
    .onConflictDoUpdate({ target: [providerCredentials.provider, providerCredentials.keyName], set: values });
  invalidateCredentialCache(provider, keyName);
}

export async function clearCredential(db: DB, provider: Provider, keyName: string): Promise<void> {
  await db.delete(providerCredentials)
    .where(and(eq(providerCredentials.provider, provider), eq(providerCredentials.keyName, keyName)));
  invalidateCredentialCache(provider, keyName);
}

export interface CredentialInfo {
  masked: string | null;
  source: 'db' | 'env' | 'none';
}

/** Não usa o cache de getCredential (precisa saber a ORIGEM, não só o valor resolvido). */
export async function listCredentials(db: DB, provider: Provider): Promise<Record<string, CredentialInfo>> {
  const rows = await db.select().from(providerCredentials).where(eq(providerCredentials.provider, provider));
  const byKey = new Map(rows.map((r) => [r.keyName, r]));

  const result: Record<string, CredentialInfo> = {};
  for (const keyName of Object.keys(ENV_VAR_MAP[provider])) {
    const row = byKey.get(keyName);
    if (row) {
      result[keyName] = { masked: maskToken(decryptSecret(row.valueEncrypted)), source: 'db' };
      continue;
    }
    const envValue = process.env[ENV_VAR_MAP[provider][keyName]];
    result[keyName] = envValue
      ? { masked: maskToken(envValue), source: 'env' }
      : { masked: null, source: 'none' };
  }
  return result;
}
```

> Confira a assinatura real de `maskToken` antes de escrever o teste de `listCredentials`
> acima — o exemplo assume `'****' + últimos 4 chars`; o teste usa `'abcd1234'` →
> `'****1234'` e `'env-webhook-token-xyz'` → `'****-xyz'`, que batem com a implementação já
> lida em `secret-box.ts` (`"****" + plain.slice(-4)`). Se divergir, ajuste os valores
> esperados do teste, não a lógica do serviço.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/provider-credentials.test.ts`
Expected: PASS (6 testes)

- [ ] **Step 5: Commit**

```bash
git add src/services/provider-credentials.ts src/services/provider-credentials.test.ts
git commit -m "feat(config-provedores): serviço getCredential/setCredential com cache 60s + fallback env var"
```

---

### Task 3: Refactor `src/lib/payments/instance.ts` pra credenciais assíncronas + todos os call sites

**Files:**
- Modify: `src/lib/payments/instance.ts`
- Modify: todo call site que importa `getPixProvider`, `onlyup`, `ggpix`, `asaas`, `asaasCustomers`, `pix` ou `treasury` de `@/lib/payments/instance` (grep no Step 4)
- Test: `src/lib/payments/instance.test.ts` (novo — a suite existente de `src/lib/payments`
  testa os adapters `createRealAsaas`/`createRealGgpix` diretamente com config injetada, mas
  ninguém hoje testa a ponte `getCredential -> getAsaas/getGgpix` que esta task introduz)

**Interfaces:**
- Consumes: `getCredential` (Task 2).
- Produces:
  - `export function getPixProvider(name: WalletId): Promise<PixProvider>` (assinatura muda de sync pra async — nome igual)
  - `export async function getGgpix(): Promise<PixProvider & TreasuryProvider>`
  - `export async function getOnlyup(): Promise<PixProvider>`
  - `export async function getAsaas(): Promise<PixProvider>`
  - `export async function getAsaasCustomers(): Promise<AsaasCustomersClient>`
  - `export async function getPix(): Promise<PixProvider>` (alias de `getOnlyup`, mesmo papel do antigo `pix`)
  - `export async function getTreasury(): Promise<TreasuryProvider>` (mesmo papel do antigo `treasury`)
  - Os antigos exports `ggpix`, `onlyup`, `asaas`, `asaasCustomers`, `pix`, `treasury` (const, valor síncrono) **deixam de existir** — todo consumidor passa a chamar a função `getX()`.

**Nota de risco (spec §9):** este é o task de maior raio de alcance do plano — toca todo
call site do módulo mais usado de pagamento do repo. É mecânico e **type-safe por
construção**: `tsc` recusa compilar qualquer chamada de método num `Promise<PixProvider>`
sem `await`, então não tem como esquecer um site silenciosamente. Trabalhe author-by-file,
rodando `npx tsc --noEmit` depois de cada arquivo pra ver a lista de erros encolher.

- [ ] **Step 1: Reescrever `src/lib/payments/instance.ts`**

```ts
import { db } from '@/db/client';
import type { PixProvider, TreasuryProvider, WalletId } from './types';
import { createRealGgpix } from './ggpix/real';
import { createMockGgpix } from './ggpix/mock';
import { createRealOnlyUp } from './onlyup/real';
import { createMockOnlyUp } from './onlyup/mock';
import { createOnlyUpAuth } from './onlyup/auth';
import { createRealAsaas } from './asaas/real';
import { createMockAsaas, createMockAsaasCustomers } from './asaas/mock';
import { createAsaasCustomers, type AsaasCustomersClient } from './asaas/customers';
import { getCredential } from '@/services/provider-credentials';

const CACHE_TTL_MS = 60_000;
interface Cached<T> { value: T; expiresAt: number; }

async function buildGgpix(): Promise<PixProvider & TreasuryProvider> {
  const apiKey = await getCredential(db, 'ggpix', 'API_KEY');
  if (!apiKey) return createMockGgpix();
  const baseUrl = (await getCredential(db, 'ggpix', 'BASE_URL')) ?? 'https://ggatepixapi.com/api/v1';
  const webhookToken = await getCredential(db, 'ggpix', 'WEBHOOK_TOKEN');
  return createRealGgpix({
    baseUrl,
    apiKey,
    webhookUrl: `${process.env.APP_URL}/api/webhook/ggpix/${webhookToken}`,
    proxyUrl: process.env.FIXIE_URL,
  });
}

let ggpixCache: Cached<PixProvider & TreasuryProvider> | null = null;
export async function getGgpix(): Promise<PixProvider & TreasuryProvider> {
  if (ggpixCache && ggpixCache.expiresAt > Date.now()) return ggpixCache.value;
  const value = await buildGgpix();
  ggpixCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

/**
 * accounts.onlyup.com.br e secureapi.onlyup-prod.onz.software resolvem pro MESMO servidor
 * (mesmo IP) — mas só secureapi aceita nosso certificado de cash-out no handshake mTLS.
 * As rotas documentadas (token e transferência), porém, só respondem sob o header
 * Host: accounts.onlyup.com.br. Confirmado testando manualmente linha a linha — sem essa
 * combinação exata, a API de accounts nunca autentica nem processa pagamento.
 */
const ONLYUP_ACCOUNTS_HOST = 'secureapi.onlyup-prod.onz.software';
const ONLYUP_ACCOUNTS_HOST_HEADER = 'accounts.onlyup.com.br';

function buildOnlyUp(): PixProvider {
  const clientId = process.env.ONLYUP_CLIENT_ID;
  const clientSecret = process.env.ONLYUP_CLIENT_SECRET;
  const pfxB64 = process.env.ONLYUP_CASHIN_PFX_B64;
  const pfxPass = process.env.ONLYUP_CASHIN_PFX_PASS;
  const accountsPfxB64 = process.env.ONLYUP_CASHOUT_PFX_B64;
  const accountsPfxPass = process.env.ONLYUP_CASHOUT_PFX_PASS;
  const accountsClientId = process.env.ONLYUP_ACCOUNTS_CLIENT_ID;
  const accountsClientSecret = process.env.ONLYUP_ACCOUNTS_CLIENT_SECRET;

  if (!clientId || !clientSecret || !pfxB64) return createMockOnlyUp();

  const auth = createOnlyUpAuth({
    clientId, clientSecret, tokenUrl: 'https://api.pix.onlyup.com.br/oauth/token',
    pfxB64, pfxPass: pfxPass ?? '',
  });

  const accountsProxyUrl = process.env.FIXIE_URL;
  const accountsAuth = (accountsPfxB64 && accountsClientId && accountsClientSecret)
    ? createOnlyUpAuth({
        clientId: accountsClientId, clientSecret: accountsClientSecret,
        tokenUrl: `https://${ONLYUP_ACCOUNTS_HOST}/api/v2/oauth/token`,
        pfxB64: accountsPfxB64, pfxPass: accountsPfxPass ?? '',
        hostHeaderOverride: ONLYUP_ACCOUNTS_HOST_HEADER, proxyUrl: accountsProxyUrl,
      })
    : auth;

  const pixKey = process.env.ONLYUP_CASHIN_PIX_KEY ?? '';
  if (!pixKey) console.warn('[onlyup] ONLYUP_CASHIN_PIX_KEY não definido — cashIn vai falhar');
  if (!accountsPfxB64 || !accountsClientId || !accountsClientSecret) {
    console.warn('[onlyup] credenciais/certificado de accounts incompletos — cashOut via OnlyUp vai falhar');
  }

  return createRealOnlyUp({
    pixBaseUrl: 'https://api.pix.onlyup.com.br',
    accountsBaseUrl: `https://${ONLYUP_ACCOUNTS_HOST}/api/v2`,
    pixKey, auth, pfxB64, pfxPass: pfxPass ?? '',
    accountsAuth, accountsPfxB64, accountsPfxPass,
    accountsHostHeaderOverride: ONLYUP_ACCOUNTS_HOST_HEADER, accountsProxyUrl,
  });
}

// OnlyUp fica fora do escopo de credencial-por-banco (certificado PFX/mTLS — spec §9).
// Constrói 1x no module load, igual sempre foi; só o wrapper vira async pra manter uma
// assinatura uniforme com getGgpix/getAsaas em getPixProvider.
const onlyupInstance: PixProvider = buildOnlyUp();
export async function getOnlyup(): Promise<PixProvider> {
  return onlyupInstance;
}

const ASAAS_DEFAULT_BASE_URL = 'https://api.asaas.com/v3';

async function asaasConfig(): Promise<{ baseUrl: string; apiKey: string } | null> {
  const apiKey = await getCredential(db, 'asaas', 'API_KEY');
  if (!apiKey) return null;
  const baseUrl = (await getCredential(db, 'asaas', 'BASE_URL')) ?? ASAAS_DEFAULT_BASE_URL;
  return { baseUrl, apiKey };
}

let asaasCache: Cached<PixProvider> | null = null;
export async function getAsaas(): Promise<PixProvider> {
  if (asaasCache && asaasCache.expiresAt > Date.now()) return asaasCache.value;
  const cfg = await asaasConfig();
  const value = cfg ? createRealAsaas(cfg) : createMockAsaas();
  asaasCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

let asaasCustomersCache: Cached<AsaasCustomersClient> | null = null;
/** Client de customers Asaas (real ou mock in-memory). Usado por src/services/asaas-customer.ts. */
export async function getAsaasCustomers(): Promise<AsaasCustomersClient> {
  if (asaasCustomersCache && asaasCustomersCache.expiresAt > Date.now()) return asaasCustomersCache.value;
  const cfg = await asaasConfig();
  const value = cfg ? createAsaasCustomers(cfg) : createMockAsaasCustomers();
  asaasCustomersCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

/** Provedor PIX ativo — OnlyUp (cash-in). */
export async function getPix(): Promise<PixProvider> {
  return getOnlyup();
}

export async function getTreasury(): Promise<TreasuryProvider> {
  return getGgpix();
}

export async function getPixProvider(name: WalletId): Promise<PixProvider> {
  if (name === 'ggpix') return getGgpix();
  if (name === 'asaas') return getAsaas();
  return getOnlyup();
}
```

> `db` importado de `@/db/client` (não `getDb()` de `@/lib/server/db.server`) — este módulo
> não é uma server function, é acessado via `await import(...)` dentro de outras funções,
> mesmo padrão já usado por `src/lib/payments/asaas/webhook-handler.ts` (`import { db } from
> '@/db/client'`).

- [ ] **Step 2: Typecheck pra ver a lista de call sites quebrados**

Run: `npx tsc --noEmit`
Expected: uma lista de erros, um por call site que ainda usa a API síncrona antiga. Cada
erro aponta arquivo:linha — essa lista é o seu checklist de correção.

- [ ] **Step 3: Corrigir cada call site (padrão mecânico)**

Para achar todos de uma vez (a lista do tsc já cobre isso, mas grep ajuda a ver o volume
antes de começar):

```bash
grep -rln "from '@/lib/payments/instance'" src --include="*.ts" --include="*.tsx" | grep -v test
```

5 padrões de destructuring encontrados nesta sessão (podem ter mudado — confie no tsc, não
nesta lista, pra saber quando terminou):

| Padrão antigo | Padrão novo |
|---|---|
| `const { getPixProvider } = await import(...); const pix = getPixProvider(wallet);` | `const { getPixProvider } = await import(...); const pix = await getPixProvider(wallet);` |
| `const { asaasCustomers } = await import(...);` | `const { getAsaasCustomers } = await import(...); const asaasCustomers = await getAsaasCustomers();` |
| `const { onlyup, ggpix } = await import(...);` | `const { getOnlyup, getGgpix } = await import(...); const [onlyup, ggpix] = await Promise.all([getOnlyup(), getGgpix()]);` |
| `const { pix } = await import(...);` | `const { getPix } = await import(...); const pix = await getPix();` |
| `const { treasury } = await import(...);` | `const { getTreasury } = await import(...); const treasury = await getTreasury();` |
| `import { getPixProvider } from '@/lib/payments/instance';` (estático) | mesmo import; só o `getPixProvider(wallet)` no corpo da função ganha `await` (a função que o envolve já deve ser `async` — confira) |

Corrija um arquivo, rode `npx tsc --noEmit`, veja a contagem de erros cair, repita até
zero. **Não pule pro Step 4 com qualquer erro de tsc pendente.**

- [ ] **Step 4: Grep final de confirmação (nenhum resultado esperado)**

```bash
grep -rn "= getPixProvider(" src --include="*.ts" --include="*.tsx" | grep -v "await getPixProvider(" | grep -v test
```

Expected: vazio (toda chamada de `getPixProvider` tem `await` na frente).

- [ ] **Step 5: Typecheck final limpo**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 6: Escrever teste da ponte `getCredential -> getAsaas/getGgpix`**

Cria `src/lib/payments/instance.test.ts`. Usa `vi.mock` no módulo de credenciais (não bate
em banco, não precisa de `testDb`) — prova que `getAsaas`/`getGgpix` caem no mock quando
`getCredential` não acha nada, e que passam a config certa pro adapter real quando acha.

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/services/provider-credentials', () => ({
  getCredential: vi.fn(),
}));
vi.mock('@/db/client', () => ({ db: {} }));

describe('instance.ts — ponte getCredential -> adapters', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('getAsaas sem API_KEY no getCredential retorna o mock (providerName asaas, sem chamada de rede)', async () => {
    const { getCredential } = await import('@/services/provider-credentials');
    vi.mocked(getCredential).mockResolvedValue(undefined);
    const { getAsaas } = await import('./instance');
    const asaas = await getAsaas();
    expect(asaas.providerName).toBe('asaas');
    // mock não lança em cashIn sem rede real — real.ts exigiria fetch de verdade.
  });

  it('getAsaas com API_KEY presente constrói o adapter real (não o mock)', async () => {
    const { getCredential } = await import('@/services/provider-credentials');
    vi.mocked(getCredential).mockImplementation(async (_db, provider, keyName) => {
      if (provider === 'asaas' && keyName === 'API_KEY') return 'real-key-123';
      if (provider === 'asaas' && keyName === 'BASE_URL') return undefined;
      return undefined;
    });
    const { getAsaas } = await import('./instance');
    const asaas = await getAsaas();
    expect(asaas.providerName).toBe('asaas');
    // getCredential foi chamado com os 2 argumentos certos — prova a ponte, não o transporte HTTP.
    expect(getCredential).toHaveBeenCalledWith(expect.anything(), 'asaas', 'API_KEY');
    expect(getCredential).toHaveBeenCalledWith(expect.anything(), 'asaas', 'BASE_URL');
  });

  it('getGgpix sem API_KEY retorna o mock', async () => {
    const { getCredential } = await import('@/services/provider-credentials');
    vi.mocked(getCredential).mockResolvedValue(undefined);
    const { getGgpix } = await import('./instance');
    const ggpix = await getGgpix();
    expect(ggpix.providerName).toBe('ggpix');
  });

  it('getPixProvider(wallet) resolve pro provider certo pra cada WalletId', async () => {
    const { getCredential } = await import('@/services/provider-credentials');
    vi.mocked(getCredential).mockResolvedValue(undefined);
    const { getPixProvider } = await import('./instance');
    expect((await getPixProvider('asaas')).providerName).toBe('asaas');
    expect((await getPixProvider('ggpix')).providerName).toBe('ggpix');
    expect((await getPixProvider('onlyup')).providerName).toBe('onlyup');
  });
});
```

> `vi.mock('@/db/client', ...)` evita que o módulo real tente abrir conexão Postgres no
> import (ele lança se `DATABASE_URL` ausente — visto nesta sessão) — só precisamos de um
> objeto qualquer pra satisfazer o parâmetro `db` que `getCredential` (mockado) recebe e
> ignora. Confira se `buildOnlyUp()` (que roda no module load mesmo mockado) não lança nesse
> ambiente de teste — se lançar por falta de env vars de certificado, é comportamento
> herdado (cai no mock via `if (!clientId || !clientSecret || !pfxB64) return
> createMockOnlyUp();`), não bug desta task.

- [ ] **Step 7: Rodar e ver passar**

Run: `npx vitest run src/lib/payments/instance.test.ts`
Expected: PASS (4 testes, puro, sem DB — deve passar de verdade, não skipar)

- [ ] **Step 8: Rodar suite de payments inteira como regressão**

Run: `npx vitest run src/lib/payments`
Expected: mesmos resultados de antes desta task (asaas/ggpix/onlyup real+mock testes,
puros, sem DB — devem passar de verdade, não skipar) + os 4 novos

- [ ] **Step 9: Commit**

```bash
git add -A
git commit -m "feat(config-provedores): instance.ts lê credenciais via getCredential (async) + atualiza todos os call sites"
```

---

### Task 4: Refactor `src/lib/didit/instance.ts` pra credencial assíncrona

**Files:**
- Modify: `src/lib/didit/instance.ts`
- Modify: `src/lib/api/kyc.functions.ts` (único call site conhecido)

**Interfaces:**
- Consumes: `getCredential` (Task 2).
- Produces: `export async function getDidit(): Promise<DiditClient>` (troca o antigo `export const didit`).

- [ ] **Step 1: Reescrever `src/lib/didit/instance.ts`**

```ts
import { db } from '@/db/client';
import { createDiditClient, type DiditClient } from './client';
import { getCredential } from '@/services/provider-credentials';

const CACHE_TTL_MS = 60_000;
let cache: { value: DiditClient; expiresAt: number } | null = null;

async function buildDidit(): Promise<DiditClient> {
  const apiKey = await getCredential(db, 'didit', 'API_KEY');
  return createDiditClient({
    baseUrl: process.env.DIDIT_BASE_URL!,
    apiKey: apiKey!,
    workflowId: process.env.DIDIT_WORKFLOW_ID!,
  });
}

export async function getDidit(): Promise<DiditClient> {
  if (cache && cache.expiresAt > Date.now()) return cache.value;
  const value = await buildDidit();
  cache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}
```

> `apiKey!` mantém o comportamento não-nulo já existente hoje (`process.env.DIDIT_API_KEY!`)
> — não é regressão introduzida por esta task, é o comportamento herdado. Se quiser
> endurecer isso depois (throw explícito com mensagem melhor), é um item separado, fora do
> escopo desta spec.

- [ ] **Step 2: Grep e corrigir o call site**

```bash
grep -rn "await import('@/lib/didit/instance')" src --include="*.ts"
```

Em `src/lib/api/kyc.functions.ts` (achado nesta sessão — confirme com o grep acima, pode
ter mudado):

Trocar:
```ts
const { didit } = await import('@/lib/didit/instance');
```
por:
```ts
const { getDidit } = await import('@/lib/didit/instance');
const didit = await getDidit();
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 4: Commit**

```bash
git add src/lib/didit/instance.ts src/lib/api/kyc.functions.ts
git commit -m "feat(config-provedores): didit/instance.ts lê API_KEY via getCredential (async)"
```

---

### Task 5: Webhook GGPix lê credenciais via `getCredential`

**Files:**
- Modify: `src/routes/api/webhook/ggpix.$token.ts`
- Test: `src/routes/api/webhook/ggpix.$token.test.ts` (novo — segue exatamente o padrão já
  usado em `src/routes/api/webhook/didit.test.ts`, que importa `Route` e chama
  `Route.options.server.handlers.POST` direto)

**Interfaces:**
- Consumes: `getCredential` (Task 2), `getDb` (`@/lib/server/db.server`, já existe).

- [ ] **Step 1: Reescrever o handler**

Trocar as 3 leituras de `process.env.GGPIXAPI_WEBHOOK_*` por `getCredential`:

```ts
import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { timingSafeEqual } from "node:crypto";
import { validateHmac } from "@/lib/payments/ggpix/webhook";
import { handleGgpixWebhook } from "@/lib/payments/ggpix/webhook-handler";

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/**
 * Webhook da GGPixAPI.
 *
 * Tripla defesa (agora lida via provider_credentials, com fallback env var — ver
 * src/services/provider-credentials.ts):
 *  1) Token no PATH (ggpix.WEBHOOK_TOKEN).
 *  2) Bearer token (ggpix.WEBHOOK_BEARER_TOKEN) — header `Authorization: Bearer ...`.
 *  3) HMAC-SHA256 (ggpix.WEBHOOK_HMAC_SECRET) sobre o corpo bruto, header
 *     `X-Webhook-Signature: t=,v1=`, janela anti-replay de 300s.
 *
 * Falha em qualquer um -> 401. Autêntico -> 200 (evita retries de 24h da GGPix).
 */
export const Route = createFileRoute("/api/webhook/ggpix/$token")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const unauthorized = (error: string) =>
          new Response(JSON.stringify({ error }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });

        const { getDb } = await import("@/lib/server/db.server");
        const { getCredential } = await import("@/services/provider-credentials");
        const db = getDb();

        const expectedToken = await getCredential(db, "ggpix", "WEBHOOK_TOKEN");
        if (!expectedToken || params.token !== expectedToken) {
          return unauthorized("unauthorized");
        }

        const bearer = await getCredential(db, "ggpix", "WEBHOOK_BEARER_TOKEN");
        if (bearer) {
          const auth = request.headers.get("authorization") ?? "";
          if (!safeEqual(auth, `Bearer ${bearer}`)) return unauthorized("invalid bearer");
        }

        const rawBody = await request.text();

        const secret = await getCredential(db, "ggpix", "WEBHOOK_HMAC_SECRET");
        if (secret && !validateHmac(rawBody, request.headers.get("x-webhook-signature"), secret)) {
          return unauthorized("invalid signature");
        }

        if (!bearer && !secret) return unauthorized("auth not configured");

        return handleGgpixWebhook(rawBody);
      },
    },
  },
});
```

- [ ] **Step 2: Escrever teste da rota** (`src/routes/api/webhook/ggpix.$token.test.ts`,
mesmo molde de `didit.test.ts` já lido — importa `Route`, chama o handler `POST` direto,
mocka `getCredential` pra não depender de banco nesses casos de auth)

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/services/provider-credentials', () => ({
  getCredential: vi.fn(),
}));
vi.mock('@/lib/server/db.server', () => ({ getDb: () => ({}) }));
vi.mock('@/lib/payments/ggpix/webhook-handler', () => ({
  handleGgpixWebhook: vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 })),
}));

import { Route } from './ggpix.$token';
import { getCredential } from '@/services/provider-credentials';

const handlers = Route.options.server!.handlers as unknown as {
  POST: (ctx: { request: Request; params: { token: string } }) => Promise<Response>;
};
const POST = handlers.POST;

function req(headers: Record<string, string> = {}, body = '{}') {
  return new Request('http://localhost/api/webhook/ggpix/tok', {
    method: 'POST', headers, body,
  });
}

describe('POST /api/webhook/ggpix/$token', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sem WEBHOOK_TOKEN configurado (nem banco nem env): rejeita 401', async () => {
    vi.mocked(getCredential).mockResolvedValue(undefined);
    const res = await POST({ request: req(), params: { token: 'anything' } });
    expect(res.status).toBe(401);
  });

  it('token do path não bate com o configurado: rejeita 401', async () => {
    vi.mocked(getCredential).mockImplementation(async (_db, _p, keyName) =>
      keyName === 'WEBHOOK_TOKEN' ? 'expected-token' : undefined,
    );
    const res = await POST({ request: req(), params: { token: 'wrong-token' } });
    expect(res.status).toBe(401);
  });

  it('token certo mas sem bearer nem HMAC configurados: rejeita (auth not configured)', async () => {
    vi.mocked(getCredential).mockImplementation(async (_db, _p, keyName) =>
      keyName === 'WEBHOOK_TOKEN' ? 'tok' : undefined,
    );
    const res = await POST({ request: req(), params: { token: 'tok' } });
    expect(res.status).toBe(401);
  });

  it('token certo + bearer certo: aceita e chama handleGgpixWebhook (200)', async () => {
    vi.mocked(getCredential).mockImplementation(async (_db, _p, keyName) => {
      if (keyName === 'WEBHOOK_TOKEN') return 'tok';
      if (keyName === 'WEBHOOK_BEARER_TOKEN') return 'secret-bearer';
      return undefined;
    });
    const res = await POST({
      request: req({ authorization: 'Bearer secret-bearer' }),
      params: { token: 'tok' },
    });
    expect(res.status).toBe(200);
  });

  it('token certo + bearer errado: rejeita 401', async () => {
    vi.mocked(getCredential).mockImplementation(async (_db, _p, keyName) => {
      if (keyName === 'WEBHOOK_TOKEN') return 'tok';
      if (keyName === 'WEBHOOK_BEARER_TOKEN') return 'secret-bearer';
      return undefined;
    });
    const res = await POST({
      request: req({ authorization: 'Bearer wrong' }),
      params: { token: 'tok' },
    });
    expect(res.status).toBe(401);
  });
});
```

> Ajuste o caminho do `import { Route } from './ggpix.$token'` se o nome real do arquivo
> divergir (o `$` no nome de arquivo TanStack Router às vezes exige o import via caminho
> relativo exato — confira como `didit.test.ts` importa `./didit` e replique a convenção).

- [ ] **Step 3: Rodar e ver passar**

Run: `npx vitest run src/routes/api/webhook/ggpix.\$token.test.ts`
Expected: PASS (5 testes, puro — `getCredential` mockado, sem banco real)

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 5: Commit**

```bash
git add src/routes/api/webhook/ggpix.\$token.ts src/routes/api/webhook/ggpix.\$token.test.ts
git commit -m "feat(config-provedores): webhook GGPix valida token/bearer/HMAC via getCredential"
```

---

### Task 6: Server functions `src/lib/api/provider-credentials.functions.ts`

**Files:**
- Create: `src/lib/api/provider-credentials.functions.ts`

**Interfaces:**
- Consumes: `listCredentials`/`setCredential`/`clearCredential` (Task 2), `adminMiddleware` (`./admin.functions`, já existe), `adminAudit` (`@/services/admin/access`, já existe).
- Produces:
  - `getProviderCredentialsFn` (GET, admin-only): `{ asaas: Record<string, CredentialInfo>, ggpix: ..., didit: ... }`
  - `setProviderCredentialFn` (POST, admin-only, audit)
  - `clearProviderCredentialFn` (POST, admin-only, audit)

- [ ] **Step 1: Implementar** (mesmo padrão exato de `setWalletSettingsFn` em `admin-platform.functions.ts`)

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const providerSchema = z.enum(['asaas', 'ggpix', 'didit']);

export const getProviderCredentialsFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listCredentials } = await import('@/services/provider-credentials');
    const db = getDb();
    const [asaas, ggpix, didit] = await Promise.all([
      listCredentials(db, 'asaas'),
      listCredentials(db, 'ggpix'),
      listCredentials(db, 'didit'),
    ]);
    return { asaas, ggpix, didit };
  });

export const setProviderCredentialFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    provider: providerSchema,
    keyName: z.string().min(1),
    value: z.string().min(1),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setCredential } = await import('@/services/provider-credentials');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setCredential(db, data.provider, data.keyName, data.value, context.adminUserId);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.provider_credentials.set',
      resource: `${data.provider}.${data.keyName}`,
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });

export const clearProviderCredentialFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    provider: providerSchema,
    keyName: z.string().min(1),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { clearCredential } = await import('@/services/provider-credentials');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await clearCredential(db, data.provider, data.keyName);
    await adminAudit(db, {
      actorUserId: context.adminUserId,
      action: 'admin.provider_credentials.clear',
      resource: `${data.provider}.${data.keyName}`,
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'success',
    });
    return { ok: true as const };
  });
```

> Confirme o import exato de `adminMiddleware` (`./admin.functions`, mesmo diretório) —
> mesmo caminho relativo usado por `admin-platform.functions.ts`, já lido nesta sessão.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/provider-credentials.functions.ts
git commit -m "feat(config-provedores): server functions getProviderCredentialsFn/setProviderCredentialFn/clearProviderCredentialFn"
```

---

### Task 7: Admin UI — tela `admin.integracoes.tsx`

**Files:**
- Create: `src/routes/admin.integracoes.tsx`

**Interfaces:**
- Consumes: `getProviderCredentialsFn`/`setProviderCredentialFn`/`clearProviderCredentialFn` (Task 6).

- [ ] **Step 1: Ler `src/routes/admin.configuracoes.tsx` inteiro** antes de escrever — a nova
tela deve reusar exatamente os mesmos componentes (`Switch` não se aplica aqui, mas o
padrão de `Card`, `useMutation` + `qc.setQueryData` + `toast`, layout de página) já visto
nesta sessão nas Tasks 12/13 da feature Asaas.

- [ ] **Step 2: Implementar a rota**

```tsx
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { KeyRound } from 'lucide-react';
import {
  getProviderCredentialsFn,
  setProviderCredentialFn,
  clearProviderCredentialFn,
} from '@/lib/api/provider-credentials.functions';

export const Route = createFileRoute('/admin/integracoes')({
  head: () => ({ meta: [{ title: 'Admin — Integrações' }] }),
  component: Integracoes,
});

const PROVIDER_LABELS = { asaas: 'Asaas', ggpix: 'GGPix', didit: 'Didit (KYC)' } as const;
const FIELD_LABELS: Record<string, string> = {
  API_KEY: 'API Key',
  WEBHOOK_TOKEN: 'Webhook Token',
  WEBHOOK_BEARER_TOKEN: 'Webhook Bearer Token',
  WEBHOOK_HMAC_SECRET: 'Webhook HMAC Secret',
  WEBHOOK_SECRET: 'Webhook Secret',
  BASE_URL: 'Base URL',
};

type Provider = keyof typeof PROVIDER_LABELS;

function SOURCE_LABEL(source: 'db' | 'env' | 'none'): string {
  if (source === 'db') return 'configurado (banco)';
  if (source === 'env') return 'usando variável de ambiente';
  return 'não configurado';
}

function Integracoes() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-provider-credentials'],
    queryFn: () => getProviderCredentialsFn(),
  });
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: (input: { provider: Provider; keyName: string; value: string }) =>
      setProviderCredentialFn({ data: input }),
    onSuccess: (_r, input) => {
      qc.invalidateQueries({ queryKey: ['admin-provider-credentials'] });
      setDrafts((d) => ({ ...d, [`${input.provider}.${input.keyName}`]: '' }));
      toast.success('Credencial atualizada.');
    },
    onError: () => toast.error('Não foi possível salvar a credencial.'),
  });

  const clear = useMutation({
    mutationFn: (input: { provider: Provider; keyName: string }) =>
      clearProviderCredentialFn({ data: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-provider-credentials'] });
      toast.success('Override removido — voltando a usar variável de ambiente.');
    },
    onError: () => toast.error('Não foi possível remover o override.'),
  });

  if (isLoading || !data) return <div className="p-6 text-sm text-muted-foreground">Carregando…</div>;

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Integrações</h1>
        <p className="text-sm text-muted-foreground">
          Credenciais de provedores externos. Um valor salvo aqui tem prioridade sobre a
          variável de ambiente correspondente — a chave completa nunca é mostrada de volta.
        </p>
      </div>

      {(Object.keys(PROVIDER_LABELS) as Provider[]).map((provider) => (
        <div key={provider} className="rounded-2xl border border-border bg-card p-5">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-muted-foreground" />
            <p className="text-sm font-semibold text-foreground">{PROVIDER_LABELS[provider]}</p>
          </div>
          <div className="space-y-3">
            {Object.entries(data[provider]).map(([keyName, info]) => {
              const draftKey = `${provider}.${keyName}`;
              return (
                <div key={keyName} className="flex flex-wrap items-center gap-2">
                  <label className="w-48 text-xs font-medium text-muted-foreground">
                    {FIELD_LABELS[keyName] ?? keyName}
                  </label>
                  <input
                    type="password"
                    placeholder={info.masked ?? SOURCE_LABEL(info.source)}
                    value={drafts[draftKey] ?? ''}
                    onChange={(e) => setDrafts((d) => ({ ...d, [draftKey]: e.target.value }))}
                    className="flex-1 min-w-[200px] rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
                  />
                  <button
                    disabled={!drafts[draftKey]}
                    onClick={() => save.mutate({ provider, keyName, value: drafts[draftKey] })}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                  >
                    Salvar
                  </button>
                  {info.source === 'db' && (
                    <button
                      onClick={() => clear.mutate({ provider, keyName })}
                      className="rounded-lg border border-destructive px-3 py-1.5 text-xs text-destructive"
                    >
                      Remover override
                    </button>
                  )}
                  <span className="text-xs text-muted-foreground">{SOURCE_LABEL(info.source)}</span>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
```

> Ajuste classes Tailwind/componentes pro que o repo já usa de fato (confira
> `admin.configuracoes.tsx` pros nomes reais de classe — `rounded-2xl border border-border
> bg-card p-5` é o padrão visto nesta sessão, mas confirme antes de copiar cego). Campo vazio
> no submit não é enviado (botão desabilitado) — implementa a regra da spec §6 de "não
> apagar sem querer".

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: `No errors found` (rota nova precisa do `routeTree.gen.ts` regenerado — rodar
`npx vite build` uma vez se o tsc reclamar de rota ausente no tree, mesmo procedimento já
usado nas tasks de rota da feature Asaas)

- [ ] **Step 4: Commit**

```bash
git add src/routes/admin.integracoes.tsx src/routeTree.gen.ts
git commit -m "feat(config-provedores): tela admin de integrações (Asaas/GGPix/Didit)"
```

---

### Task 8: Validação final

**Files:** nenhum novo.

- [ ] **Step 1: Typecheck full-repo**

Run: `npx tsc --noEmit`
Expected: `No errors found`

- [ ] **Step 2: Suite completa**

Run: `npx vitest run`
Expected: comparar com o baseline conhecido desta sessão (17 falhas pré-existentes, resto
skip sem `DATABASE_URL_TEST`). Nenhuma falha NOVA. Todos os testes novos desta feature
(Task 2: `provider-credentials.test.ts`; Task 3: `instance.test.ts`; Task 5:
`ggpix.$token.test.ts`) PASS de verdade — nenhum precisa de banco real, todos mockam
`getCredential`.

- [ ] **Step 3: Grep de regressão — nenhum segredo de infra vazou pra `ENV_VAR_MAP`**

```bash
grep -n "SESSION_SECRET\|MOBILE_JWT_SECRET\|TOKEN_ENC_KEY\|CRON_SECRET" src/services/provider-credentials.ts
```

Expected: vazio (nenhum desses 4 nomes deve aparecer no `ENV_VAR_MAP`).

- [ ] **Step 4: Build**

Run: `pnpm build`
Expected: sucesso, OU falha idêntica à já documentada como limitação de ambiente do sandbox
(Rollup/`@tanstack/query-core`, confirmada nesta sessão como pré-existente e não relacionada
a este código — se aparecer um erro DIFERENTE desse, investigar antes de seguir).

- [ ] **Step 5: Commit final (se sobrou ajuste)**

```bash
git add -A && git commit -m "chore(config-provedores): ajustes finais"
```

---

### Task 8b: Fecha gaps da revisão final — webhooks Asaas/Didit + nav do admin

> **Adicionada após a revisão final do feature.** A própria spec (§5) pedia migrar "Rotas de
> webhook Asaas/Didit (se tiverem verificação de segredo por env var direta) — mesma troca,
> mesmo padrão fail-closed", mas o plano (Task 5) só cobriu GGPix — gap meu, não do
> implementer. Resultado real: `ENV_VAR_MAP` já lista `asaas.WEBHOOK_TOKEN` e
> `didit.WEBHOOK_SECRET`, então a UI do Task 7 mostra os dois como editáveis, o admin salva
> e recebe toast de sucesso — mas as rotas (`asaas.$token.ts`, `didit.ts`) continuam lendo
> `process.env` direto, então o valor salvo nunca é usado. Pior cenário: admin roda o token
> na Asaas, atualiza a UI, mas a rota valida contra o env var velho -> todo webhook Asaas
> passa a dar 403. Fix: migrar as 2 rotas pro mesmo padrão já usado no GGPix (Task 5).
>
> Segundo achado: a tela nova (`admin.integracoes.tsx`, Task 7) nunca foi linkada no menu
> do admin (`AdminShell.tsx`) — só acessível digitando a URL direto. Fix: 1 linha no array
> de nav.

**Files:**
- Modify: `src/routes/api/webhook/asaas.$token.ts`
- Modify: `src/routes/api/webhook/didit.ts`
- Modify: `src/components/admin/AdminShell.tsx`
- Test: `src/routes/api/webhook/asaas.$token.test.ts` (se já existir teste da rota, estender;
  senão criar novo, mesmo molde de `src/routes/api/webhook/ggpix.$token.test.ts`, Task 5)
- Test: `src/routes/api/webhook/didit.test.ts` (já existe — ler e adaptar; ver nota abaixo)

**Interfaces:**
- Consumes: `getCredential` (`@/services/provider-credentials`, já existe e aprovado).

- [ ] **Step 1: Migrar `src/routes/api/webhook/asaas.$token.ts`**

Trocar:
```ts
        const expected = process.env.ASAAS_WEBHOOK_TOKEN;
```
por:
```ts
        const { getDb } = await import("@/lib/server/db.server");
        const { getCredential } = await import("@/services/provider-credentials");
        const db = getDb();

        const expected = await getCredential(db, "asaas", "WEBHOOK_TOKEN");
```

(Mesmo padrão de `getDb()` já usado no GGPix — Task 5 — não `@/db/client` direto, já que este
arquivo é um request handler.) O resto da lógica (`safeEqual`, comparação de path token e do
header `asaas-access-token`) fica byte-a-byte igual — só a fonte de `expected` muda.

- [ ] **Step 2: Migrar `src/routes/api/webhook/didit.ts`**

Este arquivo já importa `db` de `@/db/client` no topo (padrão diferente do GGPix — usado
aqui porque `processKycWebhook` também precisa de `db`). Trocar:
```ts
        const valid = verifyWebhookSignature({
          rawBody,
          signature,
          timestamp,
          secret: process.env.DIDIT_WEBHOOK_SECRET!,
        });
```
por:
```ts
        const { getCredential } = await import("@/services/provider-credentials");
        const secret = await getCredential(db, "didit", "WEBHOOK_SECRET");

        const valid = !!secret && verifyWebhookSignature({
          rawBody, signature, timestamp, secret,
        });
```

> Nota: o código original usa `process.env.DIDIT_WEBHOOK_SECRET!` (non-null assertion) —
> comportamento herdado assumia que a env var SEMPRE existe. Com `getCredential`, o valor
> pode genuinamente ser `undefined` (nem banco nem env configurados) — por isso o `!!secret
> &&` explícito, que preserva fail-closed (sem segredo configurado, `valid` vira `false`,
> webhook rejeitado com 401, igual ao comportamento de hoje se a env var estivesse vazia e
> `verifyWebhookSignature` recebesse string vazia).

- [ ] **Step 3: Adicionar item de nav em `src/components/admin/AdminShell.tsx`**

Adicionar ao array de nav (mesma posição relativa, junto de "Configurações" — usar o ícone
`KeyRound` já usado em `admin.integracoes.tsx`, Task 7):

```ts
  { to: '/admin/integracoes', label: 'Integrações', icon: KeyRound, enabled: true },
```

Adicionar `KeyRound` ao import de `lucide-react` no topo do arquivo, se ainda não estiver
importado.

- [ ] **Step 4: Testes das 2 rotas**

Pra `didit.ts`: ler `src/routes/api/webhook/didit.test.ts` (já existe, usa `Route.options
.server.handlers.POST` + `SECRET = process.env.DIDIT_WEBHOOK_SECRET!` no topo do arquivo de
teste). Adicionar mock de `getCredential` (mesmo padrão do `ggpix.$token.test.ts`, Task 5)
retornando esse mesmo `SECRET`, garantindo que os testes existentes continuem passando com a
nova fonte de credencial. Adicionar 1 caso novo: `getCredential` retorna `undefined` ->
webhook rejeita (401), mesmo com uma assinatura válida calculada localmente (prova fail-closed
quando nem banco nem env têm o segredo).

Pra `asaas.$token.ts`: se não existir teste, criar `asaas.$token.test.ts` seguindo o molde
exato de `ggpix.$token.test.ts` (Task 5) — mock `getCredential`/`getDb`/`handleAsaasWebhook`,
casos: token ausente -> 401; token do path errado -> 403 (nota: Asaas usa 403, não 401, pra
falha de auth — confirmar no código atual antes de escrever a asserção); token certo + header
`asaas-access-token` certo -> chama `handleAsaasWebhook`; header errado -> 403.

- [ ] **Step 5: Typecheck + rodar os testes novos/ajustados**

Run: `npx tsc --noEmit`
Expected: `No errors found`

Run: `npx vitest run src/routes/api/webhook/asaas.\$token.test.ts src/routes/api/webhook/didit.test.ts`
Expected: PASS (todos, incluindo os novos casos — testes mockam `getCredential`, não
precisam de banco real, devem passar ao vivo de verdade)

- [ ] **Step 6: Commit**

```bash
git add src/routes/api/webhook/asaas.\$token.ts src/routes/api/webhook/didit.ts src/routes/api/webhook/asaas.\$token.test.ts src/routes/api/webhook/didit.test.ts src/components/admin/AdminShell.tsx
git commit -m "fix(config-provedores): migra webhooks Asaas/Didit pra getCredential (spec §5 cobria os 2, plano só migrou GGPix) + adiciona link de nav pra tela de integrações"
```
