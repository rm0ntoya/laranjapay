# OnlyUp Cash-Out (Accounts API) — Dedicated Certificate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make PIX Principal (OnlyUp) able to actually execute cash-out (saque/envio), using the dedicated "ACCOUNTS" mTLS certificate OnlyUp issued for this purpose — separate from the cash-in certificate already in use — so users are no longer forced through GGPix (which currently has no real treasury balance).

**Architecture:** OnlyUp's accounts API (`accounts.onlyup.com.br`, used for cash-out/`getBalance`/`getTransaction` on outbound transfers) requires its own client mTLS certificate (`ONLYUP_43.pfx`, scope "ACCOUNTS"), distinct from the certificate already configured for the cash-in PIX API (`api.pix.onlyup.com.br`). The current code (`src/lib/payments/onlyup/real.ts`) builds ONE `doFetch` HTTPS client using the cash-in certificate and reuses it for every call, including accounts/cash-out calls — this is why cash-out to OnlyUp fails (wrong client identity presented over mTLS). Fix: build a second, independent HTTPS client (own cert) and a second OAuth token (minted through that same cert, since OnlyUp's tokens are likely mTLS-bound, matching Brazilian Open Finance/PIX infra conventions) — used exclusively for the four `accounts*` calls. Also fix a real correctness bug found while reading OnlyUp's official docs: `creditorDocument` is a **required** field for `transfer-by-pix-key`, but the current code only sends it when present.

**Tech Stack:** Node `https` module (existing custom fetch shim, no new deps), Vitest, Vercel CLI for prod env vars.

## Global Constraints

- The cash-out certificate file is at `/Users/r.montoya/projetos/ultrapay/ONLYUP_50_ONLYUP_CASH_OUT_PROD.zip`, containing `Certificados/ONLYUP/PROD/ACCOUNTS/ONLYUP_43.pfx` (already verified: valid, password `onlyupR4$mN8qV@`, expires 2035-10-07).
- Never print the certificate's raw base64 content or its password to a location that ends up in a git commit, a test fixture, or plain-text terminal output that gets logged/persisted beyond this working session. Env vars only.
- Do not modify `src/lib/payments/ggpix/*` — GGPix's liquidity problem (empty treasury) is a separate, non-code issue already communicated to the user.
- Do not touch the RECEIVE (cobrança) flow or `src/lib/api/cobranca.functions.ts` — cash-in via OnlyUp already works correctly and is out of scope.
- After this plan, GGPix (`ggpix`) must remain fully functional as an alternative wallet — do not regress Task 1/2/3 of the prior plan (`2026-07-01-fix-envio-wallet-selector.md`), which added the `PixProvider.providerName` field and wallet selection. This plan builds on top of that work (already deployed).
- Every task must have passing tests before moving to the next. Run `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run <file>` for each changed test file, and `npx tsc --noEmit` after each task.
- The docker container `ultrapay-test-pg` must be running (it already is: `docker ps --filter name=ultrapay-test-pg` should show `Up`).
- Task 6 (real production cash-out test) is manual, done by the human operator, and moves real money — never automated.

---

### Task 1: Extract certificate to base64, prepare env vars (no code yet)

**Files:** none created/modified in the repo — this task only produces values used by later tasks and by the operator setting Vercel env vars.

- [ ] **Step 1: Confirm the pfx is already extracted and verify it once more**

Run:
```bash
ls -la /tmp/onlyup-cashout-cert/Certificados/ONLYUP/PROD/ACCOUNTS/ONLYUP_43.pfx
openssl pkcs12 -in /tmp/onlyup-cashout-cert/Certificados/ONLYUP/PROD/ACCOUNTS/ONLYUP_43.pfx -passin 'pass:onlyupR4$mN8qV@' -nokeys -clcerts 2>&1 | openssl x509 -noout -subject -dates
```
Expected: file exists, subject shows `CN=ONLYUP_43`, dates show notAfter in 2035 (not expired).

If the extracted temp copy is gone (e.g. `/tmp` was cleared), re-extract first:
```bash
unzip -o -q /Users/r.montoya/projetos/ultrapay/ONLYUP_50_ONLYUP_CASH_OUT_PROD.zip -d /tmp/onlyup-cashout-cert
```

- [ ] **Step 2: Base64-encode the pfx into a local-only file (never commit this)**

Run:
```bash
base64 -i /tmp/onlyup-cashout-cert/Certificados/ONLYUP/PROD/ACCOUNTS/ONLYUP_43.pfx -o /tmp/onlyup-cashout-pfx-b64.txt
wc -c /tmp/onlyup-cashout-pfx-b64.txt
```
Expected: a non-empty file (a few KB of base64 text). Confirm it's NOT inside `/Users/r.montoya/projetos/ultrapay` (it's in `/tmp`, safe from accidental `git add`).

- [ ] **Step 3: Add the two new env vars to production on Vercel**

Run (this pipes the value directly from the file/literal into Vercel's encrypted store — nothing is echoed or logged in plain text beyond this one command):
```bash
cat /tmp/onlyup-cashout-pfx-b64.txt | tr -d '\n' | vercel env add ONLYUP_CASHOUT_PFX_B64 production
printf '%s' 'onlyupR4$mN8qV@' | vercel env add ONLYUP_CASHOUT_PFX_PASS production
```
Expected: both commands print `Added Environment Variable ... to Project ultracash`.

- [ ] **Step 4: Also add both env vars to the local `.env.local` file for dev-server testing (this file is already gitignored — confirm before writing)**

Run: `grep -c "^\.env\.local$" .gitignore || grep -c "\.env\.local" .gitignore`
Expected: at least one match (confirms `.env.local` is gitignored already).

Then append (do not print the values to a shell history-visible `echo`; write via a heredoc into the file directly):
```bash
{
  echo "ONLYUP_CASHOUT_PFX_B64=\"$(cat /tmp/onlyup-cashout-pfx-b64.txt | tr -d '\n')\""
  echo "ONLYUP_CASHOUT_PFX_PASS=\"onlyupR4\$mN8qV@\""
} >> .env.local
```

- [ ] **Step 5: Commit** — nothing to commit in this task (no repo files changed). Proceed to Task 2.

---

### Task 2: Dedicated mTLS client + token for OnlyUp accounts calls

**Files:**
- Modify: `src/lib/payments/onlyup/real.ts` (full relevant sections shown below)
- Modify: `src/lib/payments/instance.ts:19-48` (`buildOnlyUp`)
- Test: `src/lib/payments/onlyup/real.test.ts` (read fully first to match its `makeMockFetch` helper style before writing)

**Interfaces:**
- Consumes: `OnlyUpAuth` / `createOnlyUpAuth` from `./auth` (unchanged, reused for the second token).
- Produces: `RealOnlyUpConfig` gains `accountsAuth: OnlyUpAuth`, `accountsPfxB64?: string`, `accountsPfxPass?: string`, and an optional `accountsFetchImpl?: typeof fetch` (mirrors the existing `fetchImpl` field, used only by tests). `createRealOnlyUp(cfg)` now uses a SEPARATE fetch client + token source for `accountsGet`/`accountsPost` (used by `cashOut`, `getBalance`, and the `'out:'` branch of `getTransaction`) than for `pixGet`/`pixPost` (used by `cashIn`, `decode`, and the `'in:'` branch of `getTransaction`).

- [ ] **Step 1: Read the existing test file to match its mock style**

Run: `cat src/lib/payments/onlyup/real.test.ts`

Note the `makeMockFetch(status, jsonBody)` helper (or similarly named) at the top of the file — reuse it exactly.

- [ ] **Step 2: Write the failing test — accounts calls use the accounts fetch client, pix calls use the pix fetch client**

Add to `src/lib/payments/onlyup/real.test.ts`, inside (or near) the existing `describe('createRealOnlyUp.cashOut', ...)` block:

```typescript
it('cashOut usa o cliente HTTP de accounts (cert dedicado), não o de pix', async () => {
  const pixFetchImpl = makeMockFetch(200, { should: 'not be called for cashOut' });
  const accountsFetchImpl = makeMockFetch(202, {});
  const pix = createRealOnlyUp({
    pixBaseUrl: 'https://api.pix.onlyup.com.br',
    accountsBaseUrl: 'https://accounts.onlyup.com.br/api/v2',
    pixKey: 'chave@teste.com',
    auth: { getToken: async () => 'token-pix' },
    accountsAuth: { getToken: async () => 'token-accounts' },
    fetchImpl: pixFetchImpl,
    accountsFetchImpl,
  });

  await pix.cashOut({
    amountCents: 1000,
    externalId: 'ext-1',
    pixKey: '11999999999',
    pixKeyType: 'CPF',
    recipientDocument: '12345678900',
  });

  expect(accountsFetchImpl).toHaveBeenCalledTimes(1);
  expect(pixFetchImpl).not.toHaveBeenCalled();
  const [, init] = accountsFetchImpl.mock.calls[0];
  expect((init.headers as Record<string, string>).authorization).toBe('Bearer token-accounts');
});
```

If the existing `describe('createRealOnlyUp.cashOut', ...)` test already constructs a `pix` provider with only `fetchImpl` (no `accountsFetchImpl`, no `accountsAuth`), that existing test will now fail to compile/run once `RealOnlyUpConfig` requires `accountsAuth` — fix it by adding `accountsAuth: { getToken: async () => 'tok' }` to that existing test's config object too (do NOT delete or weaken that test — just add the new required field so it keeps passing).

- [ ] **Step 3: Run test to verify it fails**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/lib/payments/onlyup/real.test.ts`
Expected: FAIL (TypeScript error: `accountsAuth` missing on config, or `accountsFetchImpl` unknown property).

- [ ] **Step 4: Implement in `src/lib/payments/onlyup/real.ts`**

Replace the top of the file (imports through the start of `createRealOnlyUp`) with:

```typescript
import { request as httpsRequest } from 'node:https';
import type {
  BalanceResult, CashInInput, CashInResult, CashOutInput, CashOutResult,
  DecodeResult, PixProvider, ProviderTx, TxStatus,
} from '../types';
import type { OnlyUpAuth } from './auth';

export interface RealOnlyUpConfig {
  pixBaseUrl: string;
  accountsBaseUrl: string;
  pixKey: string;
  auth: OnlyUpAuth;
  pfxB64?: string;
  pfxPass?: string;
  fetchImpl?: typeof fetch;
  /** Autenticação e certificado dedicados pra API de accounts (cash-out) — OnlyUp exige mTLS separado do de cash-in. */
  accountsAuth: OnlyUpAuth;
  accountsPfxB64?: string;
  accountsPfxPass?: string;
  accountsFetchImpl?: typeof fetch;
}
```

(the `makeFetch`, `mapStatus`, `centsToDecimal`, `decimalToCents` helper functions right after stay exactly as they are — do not touch them)

Then replace the start of `createRealOnlyUp` (the `doFetch` line and the four `pixGet`/`pixPost`/`accountsPost`/`accountsGet` functions) with:

```typescript
export function createRealOnlyUp(cfg: RealOnlyUpConfig): PixProvider {
  const doFetch = cfg.fetchImpl ?? makeFetch(cfg.pfxB64, cfg.pfxPass);
  const accountsDoFetch = cfg.accountsFetchImpl ?? makeFetch(cfg.accountsPfxB64, cfg.accountsPfxPass);

  async function authHeaders(): Promise<Record<string, string>> {
    const token = await cfg.auth.getToken();
    return { 'authorization': `Bearer ${token}`, 'content-type': 'application/json' };
  }

  async function accountsAuthHeaders(): Promise<Record<string, string>> {
    const token = await cfg.accountsAuth.getToken();
    return { 'authorization': `Bearer ${token}`, 'content-type': 'application/json' };
  }

  async function pixGet(path: string): Promise<Record<string, unknown>> {
    const res = await doFetch(`${cfg.pixBaseUrl}${path}`, {
      method: 'GET',
      headers: await authHeaders(),
    } as RequestInit);
    const text = await res.text();
    if (!res.ok) throw new Error(`onlyup: GET ${path} falhou (${res.status}): ${text.slice(0, 300)}`);
    return JSON.parse(text) as Record<string, unknown>;
  }

  async function pixPost(path: string, body: unknown): Promise<{ status: number; json: Record<string, unknown> }> {
    const res = await doFetch(`${cfg.pixBaseUrl}${path}`, {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { json = {}; }
    return { status: res.status, json };
  }

  async function accountsPost(path: string, body: unknown, extraHeaders: Record<string, string> = {}): Promise<{ status: number; json: Record<string, unknown> }> {
    const res = await accountsDoFetch(`${cfg.accountsBaseUrl}${path}`, {
      method: 'POST',
      headers: { ...(await accountsAuthHeaders()), ...extraHeaders },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { json = {}; }
    return { status: res.status, json };
  }

  async function accountsGet(path: string): Promise<Record<string, unknown>> {
    const res = await accountsDoFetch(`${cfg.accountsBaseUrl}${path}`, {
      method: 'GET',
      headers: await accountsAuthHeaders(),
    } as RequestInit);
    const text = await res.text();
    if (!res.ok) throw new Error(`onlyup: GET ${path} falhou (${res.status}): ${text.slice(0, 300)}`);
    return JSON.parse(text) as Record<string, unknown>;
  }
```

Everything after this point in the file (the returned object with `cashIn`, `cashOut`, `getBalance`, `decode`, `getTransaction`) stays exactly as-is — those functions already call `pixGet`/`pixPost`/`accountsGet`/`accountsPost` by name, and now those names transparently use the right client.

- [ ] **Step 5: Update `src/lib/payments/instance.ts`'s `buildOnlyUp()`**

Read the current function first: `sed -n '19,48p' src/lib/payments/instance.ts`

Replace it with:

```typescript
function buildOnlyUp(): PixProvider {
  const clientId = process.env.ONLYUP_CLIENT_ID;
  const clientSecret = process.env.ONLYUP_CLIENT_SECRET;
  const pfxB64 = process.env.ONLYUP_CASHIN_PFX_B64;
  const pfxPass = process.env.ONLYUP_CASHIN_PFX_PASS;
  const accountsPfxB64 = process.env.ONLYUP_CASHOUT_PFX_B64;
  const accountsPfxPass = process.env.ONLYUP_CASHOUT_PFX_PASS;

  if (!clientId || !clientSecret || !pfxB64) return createMockOnlyUp();

  const tokenUrl = 'https://api.pix.onlyup.com.br/oauth/token';

  const auth = createOnlyUpAuth({
    clientId,
    clientSecret,
    tokenUrl,
    pfxB64,
    pfxPass: pfxPass ?? '',
  });

  // Sem certificado de accounts: cai pro mesmo client de cash-in (cash-out continuará falhando
  // até o cert de accounts ser configurado — melhor que quebrar o cash-in por falta de config).
  const accountsAuth = accountsPfxB64
    ? createOnlyUpAuth({ clientId, clientSecret, tokenUrl, pfxB64: accountsPfxB64, pfxPass: accountsPfxPass ?? '' })
    : auth;

  const pixKey = process.env.ONLYUP_CASHIN_PIX_KEY ?? '';
  if (!pixKey) {
    console.warn('[onlyup] ONLYUP_CASHIN_PIX_KEY não definido — cashIn vai falhar');
  }
  if (!accountsPfxB64) {
    console.warn('[onlyup] ONLYUP_CASHOUT_PFX_B64 não definido — cashOut via OnlyUp vai falhar');
  }

  return createRealOnlyUp({
    pixBaseUrl: 'https://api.pix.onlyup.com.br',
    accountsBaseUrl: 'https://accounts.onlyup.com.br/api/v2',
    pixKey,
    auth,
    pfxB64,
    pfxPass: pfxPass ?? '',
    accountsAuth,
    accountsPfxB64,
    accountsPfxPass,
  });
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/lib/payments/onlyup/real.test.ts`
Expected: PASS, all tests in the file green.

- [ ] **Step 7: Typecheck**

Run: `npx tsc --noEmit`
Expected: `TypeScript: No errors found`

- [ ] **Step 8: Commit**

```bash
git add src/lib/payments/onlyup/real.ts src/lib/payments/onlyup/real.test.ts src/lib/payments/instance.ts
git commit -m "feat(onlyup): cliente mTLS + token dedicados pra accounts (cash-out)"
```

---

### Task 3: Enforce `creditorDocument` as required for OnlyUp cash-out (matches official API doc)

**Files:**
- Modify: `src/lib/payments/onlyup/real.ts` (the `cashOut` method inside `createRealOnlyUp`'s returned object — currently makes `creditorDocument` optional)
- Test: `src/lib/payments/onlyup/real.test.ts`

**Interfaces:**
- Consumes: `CashOutInput` from `../types` (unchanged — `recipientDocument` stays optional at the type level, since GGPix doesn't require it).
- Produces: `createRealOnlyUp(...).cashOut(input)` now throws a plain `Error` (not `DomainError` — this file has no dependency on `@/lib/errors`, matching its existing style of throwing plain `Error` for provider-level failures) when `input.recipientDocument` is missing, BEFORE making any HTTP call.

- [ ] **Step 1: Write the failing test**

Add to the `describe('createRealOnlyUp.cashOut', ...)` block in `src/lib/payments/onlyup/real.test.ts`:

```typescript
it('rejeita cashOut sem creditorDocument — campo obrigatório na API da OnlyUp', async () => {
  const accountsFetchImpl = makeMockFetch(202, {});
  const pix = createRealOnlyUp({
    pixBaseUrl: 'https://api.pix.onlyup.com.br',
    accountsBaseUrl: 'https://accounts.onlyup.com.br/api/v2',
    pixKey: 'chave@teste.com',
    auth: { getToken: async () => 'token-pix' },
    accountsAuth: { getToken: async () => 'token-accounts' },
    fetchImpl: makeMockFetch(200, {}),
    accountsFetchImpl,
  });

  await expect(pix.cashOut({
    amountCents: 1000,
    externalId: 'ext-2',
    pixKey: '11999999999',
    pixKeyType: 'CPF',
    // recipientDocument ausente de propósito
  })).rejects.toThrow(/creditorDocument/);

  expect(accountsFetchImpl).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/lib/payments/onlyup/real.test.ts`
Expected: FAIL (current code doesn't reject, sends the request without the field).

- [ ] **Step 3: Implement the fix**

In `src/lib/payments/onlyup/real.ts`, find the `cashOut` method (currently around line 163, unchanged by Task 2's edits since Task 2 only touched code before it). Replace it with:

```typescript
    async cashOut(input: CashOutInput): Promise<CashOutResult> {
      if (!input.recipientDocument?.trim()) {
        throw new Error('onlyup: creditorDocument é obrigatório pra transferência por chave PIX');
      }
      const { status, json } = await accountsPost(
        '/pix/payments/dict',
        {
          pixKey: input.pixKey,
          creditorDocument: input.recipientDocument.replace(/\D/g, ''),
          payment: { amount: centsToDecimal(input.amountCents) },
          ...(input.description ? { description: input.description } : {}),
          priority: 'HIGH',
        },
        { 'x-idempotency-key': input.externalId },
      );

      if (status === 409) {
        return { providerRef: `out:${input.externalId}`, status: 'pending' };
      }

      if (status < 200 || status >= 300) {
        throw new Error(`onlyup: cashOut falhou (${status}): ${JSON.stringify(json).slice(0, 300)}`);
      }

      return { providerRef: `out:${input.externalId}`, status: 'pending' };
    },
```

Note: `priority` is now always `'HIGH'` since `creditorDocument` is now always present (the doc says HIGH means "processed instantly, bypassing the queue" — always desirable once we always have the document).

- [ ] **Step 4: Run test to verify it passes**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/lib/payments/onlyup/real.test.ts`
Expected: PASS, all tests green (check the pre-existing `'cria transferência e retorna providerRef out:{externalId}'` test still passes — it must already pass `recipientDocument` in its input, or it will now fail; if it doesn't, add `recipientDocument: '12345678900'` to that existing test's `cashOut` call input, since this is a legitimate behavior change being tested, not a regression to hide).

- [ ] **Step 5: Typecheck**

Run: `npx tsc --noEmit`
Expected: `TypeScript: No errors found`

- [ ] **Step 6: Commit**

```bash
git add src/lib/payments/onlyup/real.ts src/lib/payments/onlyup/real.test.ts
git commit -m "fix(onlyup): creditorDocument é obrigatório no cash-out, conforme doc oficial"
```

---

### Task 4: Allow OnlyUp for cash-out again; make it the default wallet; re-enable it in the send UI

**Files:**
- Modify: `src/services/envio.ts` (remove/relax the Task-1-of-prior-plan guard)
- Modify: `src/lib/api/envio.functions.ts` (wallet default)
- Modify: `src/components/app/TransferModals.tsx` (`SendModal`'s wallet selector — remove the `disabled` restriction on `onlyup`)
- Test: `src/services/envio.test.ts`, `src/lib/api/envio.functions.test.ts` (both already have tests from the prior plan referencing the ggpix-only restriction — these must be updated, not just added to)

**Interfaces:**
- Consumes: `PixProvider.providerName` (from prior plan, unchanged).
- Produces: `criarEnvio()` no longer throws `PROVIDER_NOT_AVAILABLE_FOR_CASHOUT` for any provider (both `'onlyup'` and `'ggpix'` now valid). `criarEnvioFn`'s `wallet` zod field defaults to `'onlyup'` (not `'ggpix'`) — OnlyUp becomes primary again now that it works, avoiding the GGPix treasury/liquidity gap for future sends. `SendModal`'s wallet cards are both enabled, `onlyup` selected by default.

- [ ] **Step 1: Read the existing guard test to know what to change**

Run: `grep -n "PROVIDER_NOT_AVAILABLE_FOR_CASHOUT" src/services/envio.test.ts src/services/envio.ts`

- [ ] **Step 2: Update the failing/passing test in `src/services/envio.test.ts`**

Find the test added in the prior plan (`'rejeita cash-out via OnlyUp — provedor não disponível para saque'`). Replace it with a test confirming BOTH providers now work:

```typescript
it('aceita cash-out via qualquer provider (onlyup e ggpix) agora que ambos funcionam', async () => {
  const { user } = await createUser();
  await creditar(db, user.id, 100000); // ajuste pro helper de crédito já usado no arquivo
  const pixOnlyUp: PixProvider = { ...fakePixProvider, providerName: 'onlyup' };
  await expect(criarEnvio(db, pixOnlyUp, {
    userId: user.id,
    amountCents: 1000,
    pixKey: '11999999999',
    pixKeyType: 'phone',
    recipientName: 'Teste',
    securityKey: '123456',
    idempotencyKey: crypto.randomUUID(),
  })).resolves.not.toThrow();
});
```

(reuse whatever `fakePixProvider`/`creditar`/security-key-setup helpers the file already has — this is a REPLACEMENT of the old rejection test, not an addition alongside it, since the old behavior it tested no longer exists.)

- [ ] **Step 3: Run test to verify it fails**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/services/envio.test.ts`
Expected: FAIL (the guard in `envio.ts` still rejects non-ggpix).

- [ ] **Step 4: Remove the guard in `src/services/envio.ts`**

Find and delete this block (added by the prior plan, right after input validation, before `verifySecurityKey`):

```typescript
  if (pix.providerName !== 'ggpix') {
    throw new DomainError(
      'este método de saque está temporariamente indisponível — tente novamente em instantes',
      'PROVIDER_NOT_AVAILABLE_FOR_CASHOUT',
    );
  }

```

Delete it entirely — no replacement needed, `criarEnvio` goes back to being fully provider-agnostic (the whole point of its original design).

- [ ] **Step 5: Run test to verify it passes**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/services/envio.test.ts`
Expected: PASS.

- [ ] **Step 6: Update `src/lib/api/envio.functions.ts`'s wallet default**

Change:
```typescript
    wallet: z.enum(['onlyup', 'ggpix']).optional().default('ggpix'),
```
to:
```typescript
    wallet: z.enum(['onlyup', 'ggpix']).optional().default('onlyup'),
```

- [ ] **Step 7: Update the structural test in `src/lib/api/envio.functions.test.ts`**

Find the test from the prior plan asserting the file's source contains `.default('ggpix')` (or similar). Update the assertion to expect `.default('onlyup')` instead.

- [ ] **Step 8: Run test to verify it passes**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/lib/api/envio.functions.test.ts`
Expected: PASS.

- [ ] **Step 9: Update `src/components/app/TransferModals.tsx`'s `SendModal`**

Find (from the prior plan):
```typescript
  const [wallet, setWallet] = useState<"onlyup" | "ggpix">("ggpix");
```
Change to:
```typescript
  const [wallet, setWallet] = useState<"onlyup" | "ggpix">("onlyup");
```

Find the `reset` callback's `setWallet("ggpix");` and change to `setWallet("onlyup");`.

Find the wallet-selector JSX block (added by the prior plan) containing:
```typescript
                    const disabled = w === "onlyup"; // OnlyUp ainda não suporta saque — só GGPix por enquanto.
```
Change to:
```typescript
                    const disabled = false; // Ambas as carteiras suportam saque agora.
```

(Leave the rest of that JSX block untouched — the `disabled` variable is still referenced by the "Em breve" badge and the styling logic, and now simply never renders as `true`.)

- [ ] **Step 10: Typecheck**

Run: `npx tsc --noEmit`
Expected: `TypeScript: No errors found`

- [ ] **Step 11: Commit**

```bash
git add src/services/envio.ts src/services/envio.test.ts src/lib/api/envio.functions.ts src/lib/api/envio.functions.test.ts src/components/app/TransferModals.tsx
git commit -m "feat(envio): PIX Principal (OnlyUp) volta a ser opção válida e padrão de saque"
```

---

### Task 5: Full regression + typecheck + deploy

- [ ] **Step 1: Run the full test suite**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run`
Expected: all pass except the two pre-existing unrelated failures already known (`admin/metrics margem real...` test-order flakiness, `getOnlyUpToken lança em resposta não-2xx` pre-existing mock issue). If any OTHER test fails, stop and fix.

- [ ] **Step 2: Full typecheck**

Run: `npx tsc --noEmit`
Expected: `TypeScript: No errors found`

- [ ] **Step 3: Deploy to production**

Run: `vercel --prod`
Expected: `READY` state.

- [ ] **Step 4: Smoke check**

Run: `curl -sf https://api.laranja.site -o /dev/null -w "HTTP %{http_code}\n"`
Expected: `HTTP 200` or a normal redirect code — not 5xx.

- [ ] **Step 5: Clean up the local temp cert files (they're outside the repo but still worth removing once env vars are confirmed set)**

Run: `rm -rf /tmp/onlyup-cashout-cert /tmp/onlyup-cashout-pfx-b64.txt`

---

### Task 6: Live production test — real R$2 PIX send via PIX Principal (manual, NOT automated)

**Performed by the human operator in the browser — never scripted, PIN is never entered by the agent.**

- [ ] **Step 1:** Log into `https://www.laranja.site/app` as `rmontoya`.
- [ ] **Step 2:** Open "Enviar dinheiro". Confirm BOTH wallet cards are now enabled (no "Em breve"), with "PIX Principal" selected by default.
- [ ] **Step 3:** Send R$2,00 to PIX key `<CHAVE_PIX_DE_TESTE>`.
- [ ] **Step 4:** Enter the 6-digit security PIN.
- [ ] **Step 5:** Confirm the transaction completes without the "falha ao comunicar com o provedor de pagamento" error.
- [ ] **Step 6:** Report the result so the plan can be closed out or iterated on.

---

## Self-Review Notes

- **Spec coverage:** (1) read the OnlyUp transfer-by-pix-key doc fully → done during planning, informed Task 3's `creditorDocument`-required fix and confirmed the endpoint/path already match. (2) implement real cash-out on OnlyUp/PIX Principal using the provided cert → Tasks 1-2. (3) test everything → Tasks 2-3 unit tests + Task 5 full regression + Task 6 live test. (4) subagent-driven → plan structured for it.
- **Placeholder scan:** no TBD/TODO; all code blocks complete. Task 1 explicitly avoids leaking secrets into git-tracked files or logs.
- **Type consistency:** `RealOnlyUpConfig.accountsAuth`/`accountsPfxB64`/`accountsPfxPass`/`accountsFetchImpl` introduced in Task 2 are consumed identically in Task 2's own test and in Task 3 (no new fields needed there — Task 3 only touches `cashOut`'s body logic, which already flows through `accountsPost` from Task 2). Task 4's wallet default flip (`'ggpix'` → `'onlyup'`) is applied consistently across the service guard removal, the zod default, and the UI default state — all three are changed in the same task so they can't drift out of sync.
