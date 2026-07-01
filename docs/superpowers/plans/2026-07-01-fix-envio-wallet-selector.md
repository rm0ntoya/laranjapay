# Fix: Envio (Saque/Send) Wallet Selector + Provider Bug — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix a critical production bug where every PIX send/withdrawal fails with "falha ao comunicar com o provedor de pagamento", and add the missing wallet selector (PIX Principal / PIX Plus) to the send flow, matching the pattern already working on the receive flow.

**Architecture:** `src/services/envio.ts`'s `criarEnvio()` already accepts a `PixProvider` as a parameter (provider-agnostic design). The bug is that `src/lib/api/envio.functions.ts` hardcodes the `pix` export from `src/lib/payments/instance.ts` (= OnlyUp), instead of resolving the provider via the existing `getPixProvider(wallet)` helper (already used correctly by the receive flow in `src/lib/api/cobranca.functions.ts`). OnlyUp's cash-out ("accounts" API) is not currently functional in production (per the existing code comment at `src/lib/payments/instance.ts:56`: "Treasury (cashOut/saque) permanece no GGPix enquanto OnlyUp accounts não disponível") — this is confirmed by the user's live production error. The fix: default and restrict send/withdraw to GGPix (`ggpix`, labeled "PIX Plus") until OnlyUp accounts becomes available, while adding the wallet-selector UI (mirroring the receive modal) so the architecture is ready — with the OnlyUp option shown but disabled ("em breve"), never actually routed to, so users can't hit the broken path.

**Tech Stack:** TanStack Start server functions, Zod validation, Drizzle/Postgres, React (TransferModals.tsx), Vitest.

## Global Constraints

- Match existing code style exactly (see `src/lib/api/cobranca.functions.ts` for the established `wallet: z.enum(['onlyup', 'ggpix'])` pattern).
- Do not touch the receive (cobrança) flow — it already works correctly.
- Do not enable OnlyUp for cash-out in this plan — it is not functional; only GGPix may execute real cash-out until a separate, explicit task confirms OnlyUp accounts works.
- Every task must have passing tests before moving to the next. Run `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run <file>` for each new/changed test file, and `npx tsc --noEmit` after each task.
- The docker container `ultrapay-test-pg` (Postgres, port 5432, user/pass `postgres`, db `ultrapay_test`) must be running before any test task. If not running: `docker run -d --name ultrapay-test-pg -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=ultrapay_test -p 5432:5432 postgres:16-alpine`.
- After all tasks pass, a REAL production PIX send of R$2 to key `<CHAVE_PIX_DE_TESTE>` from the `rmontoya` account must be performed manually (not automated) to confirm the live fix — user has explicitly authorized this specific real-money test transaction. This is Task 5, done AFTER deploy, not before.

---

### Task 1: `criarEnvio()` rejects cash-out through providers that aren't wired for it

**Files:**
- Modify: `src/services/envio.ts:40` (function signature + validation)
- Test: `src/services/envio.test.ts` (add new test cases; read the existing file first to match its setup/mocking style before writing)

**Interfaces:**
- Consumes: `PixProvider` type from `@/lib/payments/types` (unchanged), `DomainError` from `@/lib/errors` (unchanged).
- Produces: `criarEnvio(db, pix, input)` keeps its exact existing signature — no signature change in this task. This task only adds an internal guard.

- [ ] **Step 1: Read the existing test file to match style**

Run: `cat src/services/envio.test.ts`

Note the mocking pattern used for the `pix: PixProvider` parameter (likely a hand-built fake object with `cashOut`, `cashIn`, etc. as vi.fn() or plain async functions). Reuse that exact pattern in the new tests below — do not introduce a different mocking library or style.

- [ ] **Step 2: Write the failing test — reject cash-out when the provider name is 'onlyup'**

Add to `src/services/envio.test.ts` (adapt the exact fake-provider construction to match what's already in the file — the shape below is the CONTRACT, not the literal object to paste if the file's existing helper differs):

```typescript
it('rejeita cash-out via OnlyUp — provedor não disponível para saque', async () => {
  const { user } = await createUser();
  await creditar(db, user.id, 100000); // ajuste pro helper de crédito já usado no arquivo, se houver
  const pixOnlyUp: PixProvider = {
    ...fakePixProvider, // reusa o fake já existente no arquivo
    providerName: 'onlyup',
  };
  await expect(criarEnvio(db, pixOnlyUp, {
    userId: user.id,
    amountCents: 1000,
    pixKey: '11999999999',
    pixKeyType: 'phone',
    recipientName: 'Teste',
    securityKey: '123456', // usa a chave de segurança real de teste já configurada no arquivo
    idempotencyKey: crypto.randomUUID(),
  })).rejects.toMatchObject({ code: 'PROVIDER_NOT_AVAILABLE_FOR_CASHOUT' });
});
```

If the existing test file does not already have a `providerName` field on its fake `PixProvider`, that means `PixProvider` (in `src/lib/payments/types.ts`) has no such field yet — STOP and re-read `src/lib/payments/types.ts` fully before proceeding; you'll need to add a `providerName: 'onlyup' | 'ggpix'` field to the `PixProvider` interface first (this is a legitimate, small, necessary addition — not scope creep), and set it on both `createRealOnlyUp`/`createMockOnlyUp` (`onlyup`) and `createRealGgpix`/`createMockGgpix` (`ggpix`) factory return objects in `src/lib/payments/onlyup/real.ts`, `src/lib/payments/onlyup/mock.ts`, `src/lib/payments/ggpix/real.ts`, `src/lib/payments/ggpix/mock.ts`.

- [ ] **Step 3: Run test to verify it fails**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/services/envio.test.ts`
Expected: FAIL — either compile error (no `providerName` field) or the guard not yet implemented.

- [ ] **Step 4: Implement the guard in `criarEnvio()`**

In `src/services/envio.ts`, right after the existing input validation block (after line 48, before `verifySecurityKey`), add:

```typescript
  if (pix.providerName !== 'ggpix') {
    throw new DomainError(
      'este método de saque está temporariamente indisponível — tente novamente em instantes',
      'PROVIDER_NOT_AVAILABLE_FOR_CASHOUT',
    );
  }
```

- [ ] **Step 5: Run test to verify it passes**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/services/envio.test.ts`
Expected: PASS, all tests in the file green (not just the new one — confirm no regressions).

- [ ] **Step 6: Typecheck**

Run: `npx tsc --noEmit`
Expected: `TypeScript: No errors found`

- [ ] **Step 7: Commit**

```bash
git add src/services/envio.ts src/services/envio.test.ts src/lib/payments/types.ts src/lib/payments/onlyup/real.ts src/lib/payments/onlyup/mock.ts src/lib/payments/ggpix/real.ts src/lib/payments/ggpix/mock.ts
git commit -m "fix(envio): rejeita cash-out via OnlyUp — só GGPix disponível pra saque"
```

---

### Task 2: `envio.functions.ts` resolves the provider via `getPixProvider(wallet)` instead of the hardcoded `pix` import

**Files:**
- Modify: `src/lib/api/envio.functions.ts:1-52` (full rewrite of the relevant parts)
- Test: `src/lib/api/envio.functions.test.ts` (read fully first, add new cases matching its existing mocking style)

**Interfaces:**
- Consumes: `criarEnvio(db, pix, input)` from Task 1 (now throws `PROVIDER_NOT_AVAILABLE_FOR_CASHOUT` for non-ggpix), `getPixProvider(name: 'onlyup' | 'ggpix'): PixProvider` from `@/lib/payments/instance` (already exists, unchanged).
- Produces: `criarEnvioFn` now accepts an optional `wallet: 'onlyup' | 'ggpix'` field in its input (default `'ggpix'` — NOT `'onlyup'`, since onlyup doesn't work for cash-out; this differs intentionally from the receive flow's default).

- [ ] **Step 1: Read the existing test file**

Run: `cat src/lib/api/envio.functions.test.ts`

- [ ] **Step 2: Write the failing test — `wallet` param is accepted and defaults to ggpix**

Add a test matching the file's existing style (mocking `criarEnvio` from `@/services/envio` via `vi.mock`, and asserting what provider `getPixProvider` resolves and is passed through). The exact assertion: when no `wallet` is given, `criarEnvioFn`'s handler must resolve `getPixProvider('ggpix')`, not `getPixProvider('onlyup')` and not the raw `pix` import.

- [ ] **Step 3: Run test to verify it fails**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/lib/api/envio.functions.test.ts`
Expected: FAIL (current code still imports `pix` directly, ignores `wallet`).

- [ ] **Step 4: Implement in `src/lib/api/envio.functions.ts`**

Replace the full file with:

```typescript
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const criarEnvioFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    valorReais: z.number().positive(),
    pixKey: z.string().min(1),
    pixKeyType: z.enum(['cpf', 'cnpj', 'email', 'phone', 'random']),
    recipientName: z.string().min(1),
    recipientDocument: z.string().max(20).optional(),
    securityKey: z.string().length(6),
    totpToken: z.string().min(6).max(12).optional(),
    idempotencyKey: z.string().uuid(),
    wallet: z.enum(['onlyup', 'ggpix']).optional().default('ggpix'),
  }))
  .handler(async ({ context, data }) => {
    const { checkRateLimit } = await import('@/lib/server/rate-limit');
    const { DomainError } = await import('@/lib/errors');
    if (!checkRateLimit(`envio:${context.userId}`, { limit: 20, windowMs: 60_000 })) {
      throw new DomainError('muitas tentativas, tente novamente em instantes', 'RATE_LIMITED');
    }

    const { getDb } = await import('@/lib/server/db.server');
    const { getPixProvider } = await import('@/lib/payments/instance');
    const { criarEnvio } = await import('@/services/envio');
    const { reaisToCents, centsToReais } = await import('@/adapters/money');
    const { assertVerified } = await import('@/services/verification');
    await assertVerified(getDb(), context.userId);

    const { assert2FAIfEnabled } = await import('@/services/two-factor');
    await assert2FAIfEnabled(getDb(), context.userId, data.totpToken);

    const provider = getPixProvider(data.wallet);
    const r = await criarEnvio(getDb(), provider, {
      userId: context.userId,
      amountCents: reaisToCents(data.valorReais),
      pixKey: data.pixKey,
      pixKeyType: data.pixKeyType,
      recipientName: data.recipientName,
      recipientDocument: data.recipientDocument,
      securityKey: data.securityKey,
      idempotencyKey: data.idempotencyKey,
    });

    return {
      transacaoId: r.transacaoId,
      status: r.status,
      valor: centsToReais(r.amountCents),
      taxa: centsToReais(r.feeCents),
    };
  });
```

- [ ] **Step 5: Run test to verify it passes**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run src/lib/api/envio.functions.test.ts`
Expected: PASS.

- [ ] **Step 6: Typecheck**

Run: `npx tsc --noEmit`
Expected: `TypeScript: No errors found`

- [ ] **Step 7: Commit**

```bash
git add src/lib/api/envio.functions.ts src/lib/api/envio.functions.test.ts
git commit -m "fix(envio): resolve provedor via getPixProvider(wallet), default ggpix"
```

---

### Task 3: Send modal UI — wallet selector (PIX Principal disabled/"em breve", PIX Plus enabled+default)

**Files:**
- Modify: `src/components/app/TransferModals.tsx` — the `SendModal` function (currently starts at line 209) and the `submit` function inside it (currently at line 264).

**Interfaces:**
- Consumes: `criarEnvioFn` from `@/lib/api/envio.functions` (Task 2's version — now accepts `wallet`).
- Produces: no new exports; this is a leaf UI change.

- [ ] **Step 1: Add wallet state to `SendModal`**

In `src/components/app/TransferModals.tsx`, inside `function SendModal(...)`, right after the existing `const idempRef = useRef<string | null>(null);` line (around line 220), add:

```typescript
  const [wallet, setWallet] = useState<"onlyup" | "ggpix">("ggpix");
```

- [ ] **Step 2: Reset wallet on modal reset**

In the same file's `reset` callback (the one inside `SendModal`, currently setting `setStep`, `setValor`, etc.), add `setWallet("ggpix");` alongside the other resets.

- [ ] **Step 3: Pass `wallet` in the `submit` function's `criarEnvioFn` call**

In the `submit` function (around line 270-280), add `wallet,` to the `data` object passed to `criarEnvioFn`:

```typescript
      const r = await criarEnvioFn({
        data: {
          valorReais: valor,
          pixKey: chave.trim(),
          pixKeyType: tipoChave,
          recipientName: nome.trim(),
          securityKey: pinCode,
          ...(totpCode ? { totpToken: totpCode } : {}),
          idempotencyKey: idempRef.current,
          wallet,
        },
      });
```

- [ ] **Step 4: Add the selector UI, reusing the `WALLET_META` constant already defined at line 668 (do NOT duplicate it — it's a module-level const shared by both modals)**

In the `SendModal`'s `step === "form"` render block, right after the `<ModalHeader ... />` and before the existing `<div className="space-y-4">` that holds the "Valor" label (around line 350), insert:

```tsx
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Carteira de envio</label>
              <div className="grid grid-cols-2 gap-3">
                {(Object.keys(WALLET_META) as (keyof typeof WALLET_META)[]).map((w) => {
                  const m = WALLET_META[w];
                  const disabled = w === "onlyup"; // OnlyUp ainda não suporta saque — só GGPix por enquanto.
                  const active = wallet === w;
                  return (
                    <button
                      key={w}
                      type="button"
                      disabled={disabled}
                      onClick={() => !disabled && setWallet(w)}
                      className={cn(
                        "relative flex flex-col gap-1.5 rounded-2xl border-2 p-3 text-left transition-all",
                        disabled
                          ? "cursor-not-allowed border-border bg-muted/30 opacity-50"
                          : active
                            ? cn("border-current bg-gradient-to-br", m.color, m.gradient)
                            : "border-border bg-card hover:border-muted-foreground/30",
                      )}
                    >
                      {disabled && (
                        <span className="absolute right-2 top-2 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          Em breve
                        </span>
                      )}
                      <span className="text-lg">{m.emoji}</span>
                      <p className={cn("text-sm font-bold", active && !disabled ? "text-current" : "text-foreground")}>{m.label}</p>
                    </button>
                  );
                })}
              </div>
            </div>
```

Note: `WALLET_META` is defined at module scope (line 668) using `onlyup`/`ggpix` keys already — it is visible to `SendModal` since both are in the same file. No import needed.

- [ ] **Step 5: Typecheck**

Run: `npx tsc --noEmit`
Expected: `TypeScript: No errors found`

- [ ] **Step 6: Manual UI check (dev server)**

Run: `DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npm run dev` (background it), then open the app, log in, open "Enviar dinheiro" modal. Confirm:
- Two wallet cards show: "PIX Principal" (greyed out, "Em breve" badge, not clickable) and "PIX Plus" (selected by default, clickable).
- Clicking "PIX Principal" does nothing (disabled).

Kill the dev server after confirming.

- [ ] **Step 7: Commit**

```bash
git add src/components/app/TransferModals.tsx
git commit -m "feat(envio): seletor de carteira no envio — PIX Plus habilitado, Principal em breve"
```

---

### Task 4: Full regression run + typecheck + deploy

**Files:** none (verification-only task).

- [ ] **Step 1: Run the full test suite**

Run: `DATABASE_URL_TEST="postgresql://postgres:postgres@localhost:5432/ultrapay_test" npx vitest run`
Expected: All tests pass except the two pre-existing unrelated failures already known before this plan started:
1. `admin/metrics margem real = receita de taxas − custo BSPay` (test-order flakiness, unrelated)
2. `getOnlyUpToken lança em resposta não-2xx` (pre-existing mock issue, unrelated)

If any OTHER test fails, stop and fix before proceeding.

- [ ] **Step 2: Full typecheck**

Run: `npx tsc --noEmit`
Expected: `TypeScript: No errors found`

- [ ] **Step 3: Deploy to production**

Run: `vercel --prod`
Expected: deployment reaches `READY` state. Note the deployment URL and ID for the summary.

- [ ] **Step 4: Smoke check**

Run: `curl -sf https://api.laranja.site -o /dev/null -w "HTTP %{http_code}\n"`
Expected: `HTTP 200` or a normal redirect code (e.g. 307) — not 5xx.

---

### Task 5: Live production test — real R$2 PIX send (manual, NOT automated, user-authorized)

**This task is performed by the human operator directly in the browser, not scripted** — it moves real money and requires the security PIN, which must never be entered by the agent.

- [ ] **Step 1:** Log into `https://www.laranja.site/app` as `rmontoya`.
- [ ] **Step 2:** Open "Enviar dinheiro". Confirm the wallet selector shows "PIX Plus" selected, "PIX Principal" greyed out with "Em breve".
- [ ] **Step 3:** Send R$2,00 to PIX key `<CHAVE_PIX_DE_TESTE>`.
- [ ] **Step 4:** Enter the 6-digit security PIN when prompted (operator does this, not the agent).
- [ ] **Step 5:** Confirm the transaction completes without the "falha ao comunicar com o provedor de pagamento" error, and shows a success/processing state.
- [ ] **Step 6:** Report the result (success or the exact new error, if any) so the plan can be closed out or iterated on.

---

## Self-Review Notes

- **Spec coverage:** (1) missing wallet selector on send → Task 3. (2) "falha ao comunicar com o provedor" error → Tasks 1+2 (root cause: wrong provider hardcoded). (3) "análise TUDO" → covered by the diagnosis already done (this plan's Architecture section) plus Task 1's defense-in-depth guard. (4) real R$2 test send → Task 5. (5) subagent-driven implementation → plan structured for `subagent-driven-development`. (6) deploy → Task 4.
- **Placeholder scan:** no TBD/TODO left; all code blocks are complete and copy-pasteable, with explicit fallback instructions in Task 1 Step 2 if `PixProvider` needs the `providerName` field added (verified necessary during diagnosis — `ProviderTx`/`PixProvider` types were read and did not show a provider-name field, so this addition is expected, not speculative).
- **Type consistency:** `PixProvider.providerName: 'onlyup' | 'ggpix'` introduced in Task 1 is consumed identically in Task 1 (guard) and Task 2 (no direct use, but same type feeds `getPixProvider`'s return, which must satisfy the new field). `wallet` field type `'onlyup' | 'ggpix'` is consistent across Task 2 (zod enum) and Task 3 (React state type).
