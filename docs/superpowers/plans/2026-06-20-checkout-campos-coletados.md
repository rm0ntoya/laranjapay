# Checkout — Campos Coletados (Spec 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single `collectPayerName` boolean on payment links with three independent tri-state fields (nome/email/CPF — cada um `off`/`optional`/`required`), validate them server-side as the authoritative boundary, and update both the link editor and public checkout UI accordingly.

**Architecture:** A new `field_mode` Postgres enum backs three columns on `payment_links` (`name_field_mode`, `email_field_mode`, `cpf_field_mode`), replacing `collect_payer_name`. A new pure domain module `src/domain/checkout-fields.ts` exposes `effectiveFieldModes` (isolates the future digital-delivery email override, not implemented yet) and `validateCheckoutFields` (the single source of truth for required/format validation, used by the server function). `link_payments` gains nullable `payer_email`/`payer_cpf` columns to persist what was actually collected. CPF format validation reuses the existing `src/domain/cpf.ts` (`isValidCPF`/`normalizeCPF`).

**Tech Stack:** TanStack Start server functions (`createServerFn`), Drizzle ORM (Postgres), Zod, Vitest, React (no new libraries).

## Global Constraints

- CPF is **not** hardcoded mandatory — it gets the same tri-state treatment as name/email (per approved spec).
- Three modes per field: `off` (never collected, never persisted even if sent), `optional` (collected, validated for format if present, not required), `required` (must be present and valid).
- Server-side validation in `criarCheckoutCobranca` is the authoritative boundary — client-side validation is UX only and must never be trusted alone.
- The digital-delivery email-override rule (forcing `email_field_mode` to `required` when a link has digital delivery) is **out of scope** for this spec — only the hook (`effectiveFieldModes` accepting a `hasDigitalDelivery` flag, always `false` for now) is built, so Spec 3 can wire it in later without touching validation logic.
- No free-form custom fields — only the three predefined fields (nome/email/CPF).
- No visual/customization changes in this spec (template, banner position, theme, CTA text) — that is Spec 2.

---

### Task 1: Schema migration — `field_mode` enum + columns

**Files:**
- Modify: `src/db/schema/payment-links.ts`
- Create: `migrations/0014_checkout_campos_coletados.sql`
- Modify: `migrations/meta/_journal.json`

**Interfaces:**
- Produces: `fieldMode` pgEnum (values `'off' | 'optional' | 'required'`), exported from `src/db/schema/payment-links.ts`. Columns `paymentLinks.nameFieldMode`, `paymentLinks.emailFieldMode`, `paymentLinks.cpfFieldMode` (all `fieldMode`, `notNull`). Columns `linkPayments.payerEmail`, `linkPayments.payerCpf` (both nullable `text`). `paymentLinks.collectPayerName` is removed. These names are consumed by every later task.

- [ ] **Step 1: Edit the schema file**

Open `src/db/schema/payment-links.ts`. Add the enum next to the other enums (line 11), replace the `collectPayerName` column (line 28) with the three new columns, and add the two new columns to `linkPayments` (after line 61):

```ts
export const fieldMode = pgEnum('field_mode', ['off', 'optional', 'required']);
```
(add this line directly below `export const linkPaymentStatus = pgEnum('link_payment_status', ['pending', 'paid', 'expired']);`)

Replace:
```ts
  collectPayerName: boolean('collect_payer_name').notNull().default(true),
```
with:
```ts
  nameFieldMode: fieldMode('name_field_mode').notNull().default('required'),
  emailFieldMode: fieldMode('email_field_mode').notNull().default('off'),
  cpfFieldMode: fieldMode('cpf_field_mode').notNull().default('off'),
```

In `linkPayments`, replace:
```ts
  payerName: text('payer_name'),
```
with:
```ts
  payerName: text('payer_name'),
  payerEmail: text('payer_email'),
  payerCpf: text('payer_cpf'),
```

The `boolean` import on line 1 stays — `coupons.active` still uses it.

- [ ] **Step 2: Write the migration SQL by hand**

Create `migrations/0014_checkout_campos_coletados.sql`:

```sql
CREATE TYPE "field_mode" AS ENUM ('off', 'optional', 'required');
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "name_field_mode" "field_mode" NOT NULL DEFAULT 'required';
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "email_field_mode" "field_mode" NOT NULL DEFAULT 'off';
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "cpf_field_mode" "field_mode" NOT NULL DEFAULT 'off';
--> statement-breakpoint
UPDATE "payment_links" SET "name_field_mode" = CASE WHEN "collect_payer_name" THEN 'required' ELSE 'off' END;
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN "collect_payer_name";
--> statement-breakpoint
ALTER TABLE "link_payments" ADD COLUMN "payer_email" text;
--> statement-breakpoint
ALTER TABLE "link_payments" ADD COLUMN "payer_cpf" text;
```

This is hand-authored to match the project's existing pattern (see `migrations/0013_api_request_logs.sql`, also hand-authored). The `UPDATE` runs before the `DROP COLUMN` so the data mapping (`collect_payer_name=true → 'required'`, `false → 'off'`) is preserved.

- [ ] **Step 3: Register the migration in the journal**

Open `migrations/meta/_journal.json`. The `entries` array currently ends at `idx: 12` (`0012_burly_sunspot`) — note `0013_api_request_logs.sql` exists as a file but was never journaled; that is a pre-existing inconsistency, not something to fix here. Append one new entry to the array (after the `idx: 12` object, before the closing `]`):

```json
    {
      "idx": 13,
      "version": "7",
      "when": 1781920000000,
      "tag": "0014_checkout_campos_coletados",
      "breakpoints": true
    }
```

Don't forget the comma after the previous entry's closing `}`.

- [ ] **Step 4: Verify the migration applies cleanly**

Run: `npm test -- src/services/payment-link-checkout.test.ts`

This suite calls `ensureMigrated()` in `beforeAll`, which runs `drizzle-orm`'s `migrate()` against `DATABASE_URL_TEST` using `./migrations` — it will pick up the new file via the journal entry just added.

Expected: all existing tests in that file still PASS (they don't reference `collectPayerName` directly, only `criarLink`/`criarCheckoutCobranca`, which Task 3 will update — if this task runs before Task 3, the file may show TypeScript errors referencing the now-removed `collectPayerName` field; that's expected and resolved in Task 3, not a regression to fix here). If the migration itself fails to apply (SQL error), fix the SQL in `migrations/0014_checkout_campos_coletados.sql` and re-run.

- [ ] **Step 5: Commit**

```bash
git add src/db/schema/payment-links.ts migrations/0014_checkout_campos_coletados.sql migrations/meta/_journal.json
git commit -m "feat(db): substitui collect_payer_name por 3 campos tri-state (nome/email/cpf)"
```

---

### Task 2: Domain module — `effectiveFieldModes` + `validateCheckoutFields`

**Files:**
- Create: `src/domain/checkout-fields.ts`
- Create: `src/domain/checkout-fields.test.ts`

**Interfaces:**
- Consumes: `isValidCPF`, `normalizeCPF` from `src/domain/cpf.ts` (signatures: `normalizeCPF(cpf: string): string`, `isValidCPF(input: string): boolean`). `DomainError` from `src/lib/errors` (constructor `(message: string, code: string)`).
- Produces: `export type FieldMode = 'off' | 'optional' | 'required'`. `export interface FieldModesInput { nameFieldMode: FieldMode; emailFieldMode: FieldMode; cpfFieldMode: FieldMode; hasDigitalDelivery?: boolean }`. `export interface EffectiveFieldModes { name: FieldMode; email: FieldMode; cpf: FieldMode }`. `export function effectiveFieldModes(link: FieldModesInput): EffectiveFieldModes`. `export interface CheckoutPayerInput { payerName?: string; payerEmail?: string; payerCpf?: string }`. `export interface ValidatedPayerFields { payerName: string | null; payerEmail: string | null; payerCpf: string | null }`. `export function validateCheckoutFields(modes: EffectiveFieldModes, input: CheckoutPayerInput): ValidatedPayerFields` (throws `DomainError` with codes `NAME_REQUIRED`, `EMAIL_REQUIRED`, `INVALID_EMAIL`, `CPF_REQUIRED`, `INVALID_CPF`). These exact names are consumed by Task 3 (service layer) and Task 6 (checkout UI, for client-side mirroring).

- [ ] **Step 1: Write the failing tests**

Create `src/domain/checkout-fields.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { effectiveFieldModes, validateCheckoutFields } from './checkout-fields';

describe('effectiveFieldModes', () => {
  it('repassa os modos tal como configurados, sem entrega digital', () => {
    const r = effectiveFieldModes({ nameFieldMode: 'required', emailFieldMode: 'off', cpfFieldMode: 'optional' });
    expect(r).toEqual({ name: 'required', email: 'off', cpf: 'optional' });
  });

  it('força email para required quando há entrega digital, mesmo configurado como off', () => {
    const r = effectiveFieldModes({ nameFieldMode: 'off', emailFieldMode: 'off', cpfFieldMode: 'off', hasDigitalDelivery: true });
    expect(r.email).toBe('required');
  });

  it('não rebaixa email já required quando há entrega digital', () => {
    const r = effectiveFieldModes({ nameFieldMode: 'off', emailFieldMode: 'required', cpfFieldMode: 'off', hasDigitalDelivery: true });
    expect(r.email).toBe('required');
  });

  it('não afeta nome nem cpf quando há entrega digital', () => {
    const r = effectiveFieldModes({ nameFieldMode: 'optional', emailFieldMode: 'off', cpfFieldMode: 'required', hasDigitalDelivery: true });
    expect(r.name).toBe('optional');
    expect(r.cpf).toBe('required');
  });
});

describe('validateCheckoutFields', () => {
  const offAll = { name: 'off' as const, email: 'off' as const, cpf: 'off' as const };

  it('campos off são ignorados mesmo se vierem preenchidos', () => {
    const r = validateCheckoutFields(offAll, { payerName: 'João', payerEmail: 'joao@x.com', payerCpf: '52998224725' });
    expect(r).toEqual({ payerName: null, payerEmail: null, payerCpf: null });
  });

  it('campo required ausente lança DomainError com código específico', () => {
    expect(() => validateCheckoutFields({ ...offAll, name: 'required' }, {})).toThrow('nome obrigatório');
    try {
      validateCheckoutFields({ ...offAll, name: 'required' }, {});
      throw new Error('deveria ter lançado');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('NAME_REQUIRED');
    }
  });

  it('email required ausente lança EMAIL_REQUIRED', () => {
    try {
      validateCheckoutFields({ ...offAll, email: 'required' }, {});
      throw new Error('deveria ter lançado');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('EMAIL_REQUIRED');
    }
  });

  it('email presente mas mal formado lança INVALID_EMAIL mesmo se optional', () => {
    try {
      validateCheckoutFields({ ...offAll, email: 'optional' }, { payerEmail: 'não-é-email' });
      throw new Error('deveria ter lançado');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('INVALID_EMAIL');
    }
  });

  it('cpf required ausente lança CPF_REQUIRED', () => {
    try {
      validateCheckoutFields({ ...offAll, cpf: 'required' }, {});
      throw new Error('deveria ter lançado');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('CPF_REQUIRED');
    }
  });

  it('cpf presente mas com checksum inválido lança INVALID_CPF mesmo se optional', () => {
    try {
      validateCheckoutFields({ ...offAll, cpf: 'optional' }, { payerCpf: '111.111.111-11' });
      throw new Error('deveria ter lançado');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('INVALID_CPF');
    }
  });

  it('cpf válido com máscara é normalizado (só dígitos) no retorno', () => {
    const r = validateCheckoutFields({ ...offAll, cpf: 'required' }, { payerCpf: '529.982.247-25' });
    expect(r.payerCpf).toBe('52998224725');
  });

  it('payload completo e válido retorna os 3 campos normalizados', () => {
    const r = validateCheckoutFields(
      { name: 'required', email: 'required', cpf: 'required' },
      { payerName: '  Maria  ', payerEmail: 'maria@example.com', payerCpf: '52998224725' }
    );
    expect(r).toEqual({ payerName: 'Maria', payerEmail: 'maria@example.com', payerCpf: '52998224725' });
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -- src/domain/checkout-fields.test.ts`
Expected: FAIL — `Cannot find module './checkout-fields'` (file doesn't exist yet).

- [ ] **Step 3: Write the implementation**

Create `src/domain/checkout-fields.ts`:

```ts
import { DomainError } from '@/lib/errors';
import { isValidCPF, normalizeCPF } from '@/domain/cpf';

export type FieldMode = 'off' | 'optional' | 'required';

export interface FieldModesInput {
  nameFieldMode: FieldMode;
  emailFieldMode: FieldMode;
  cpfFieldMode: FieldMode;
  hasDigitalDelivery?: boolean;
}

export interface EffectiveFieldModes {
  name: FieldMode;
  email: FieldMode;
  cpf: FieldMode;
}

/**
 * Modos efetivos de coleta. Isola a futura regra da spec 3 (entrega digital
 * força email para 'required') para que essa spec só precise alimentar
 * `hasDigitalDelivery` sem tocar em validação.
 */
export function effectiveFieldModes(link: FieldModesInput): EffectiveFieldModes {
  return {
    name: link.nameFieldMode,
    email: link.hasDigitalDelivery ? 'required' : link.emailFieldMode,
    cpf: link.cpfFieldMode,
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CheckoutPayerInput {
  payerName?: string;
  payerEmail?: string;
  payerCpf?: string;
}

export interface ValidatedPayerFields {
  payerName: string | null;
  payerEmail: string | null;
  payerCpf: string | null;
}

/** Boundary autoritativo: campos 'off' são descartados mesmo se vierem preenchidos. */
export function validateCheckoutFields(modes: EffectiveFieldModes, input: CheckoutPayerInput): ValidatedPayerFields {
  const payerName = modes.name === 'off' ? null : (input.payerName?.trim() || null);
  if (modes.name === 'required' && !payerName) throw new DomainError('nome obrigatório', 'NAME_REQUIRED');

  const payerEmail = modes.email === 'off' ? null : (input.payerEmail?.trim() || null);
  if (modes.email === 'required' && !payerEmail) throw new DomainError('email obrigatório', 'EMAIL_REQUIRED');
  if (payerEmail && !EMAIL_RE.test(payerEmail)) throw new DomainError('email inválido', 'INVALID_EMAIL');

  const cpfRaw = modes.cpf === 'off' ? null : (input.payerCpf ? normalizeCPF(input.payerCpf) : null);
  if (modes.cpf === 'required' && !cpfRaw) throw new DomainError('CPF obrigatório', 'CPF_REQUIRED');
  if (cpfRaw && !isValidCPF(cpfRaw)) throw new DomainError('CPF inválido', 'INVALID_CPF');

  return { payerName, payerEmail, payerCpf: cpfRaw };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -- src/domain/checkout-fields.test.ts`
Expected: PASS (12 tests).

- [ ] **Step 5: Commit**

```bash
git add src/domain/checkout-fields.ts src/domain/checkout-fields.test.ts
git commit -m "feat(domain): effectiveFieldModes + validateCheckoutFields para campos do checkout"
```

---

### Task 3: Service layer — `criarLink`/`atualizarLink`/`getCheckoutView`/`criarCheckoutCobranca`

**Files:**
- Modify: `src/services/payment-link.ts`
- Modify: `src/services/payment-link-checkout.test.ts`

**Interfaces:**
- Consumes: `FieldMode`, `effectiveFieldModes`, `validateCheckoutFields` from `src/domain/checkout-fields.ts` (Task 2). Schema columns `nameFieldMode`/`emailFieldMode`/`cpfFieldMode`/`payerEmail`/`payerCpf` (Task 1).
- Produces: `CriarLinkArgs.nameFieldMode?: FieldMode`, `.emailFieldMode?: FieldMode`, `.cpfFieldMode?: FieldMode` (replacing `.collectPayerName?: boolean`). `CheckoutView.fields: { name: FieldMode; email: FieldMode; cpf: FieldMode }` (replacing `.collectPayerName: boolean`). `CriarCheckoutArgs.payerEmail?: string`, `.payerCpf?: string`. These are consumed by Task 4 (server functions) and Task 6 (checkout UI reads `view.fields`).

- [ ] **Step 1: Update `CriarLinkArgs` and `criarLink`**

In `src/services/payment-link.ts`, replace the import line and the `CriarLinkArgs` interface:

```ts
import { eq, and, desc, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { BspayClient } from '@/lib/bspay/types';
import { paymentLinks, products, cobrancas, linkPayments, users, type PaymentLink } from '@/db/schema';
import { generateSlug, isValidHexColor, resolveBasePriceCents, type PriceMode } from '@/domain/payment-link';
import { cashInFace, cashInNet } from '@/domain/fee/fee-engine';
import { validateCoupon } from '@/services/coupon';
import { DomainError, NotFoundError } from '@/lib/errors';
import { effectiveFieldModes, validateCheckoutFields, type FieldMode } from '@/domain/checkout-fields';

export interface CriarLinkArgs {
  userId: string;
  title: string;
  description?: string;
  priceMode: PriceMode;
  productId?: string | null;
  amountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
  feeMode?: 'absorb' | 'pass';
  bannerAssetId?: string | null;
  primaryColor?: string;
  accentColor?: string;
  nameFieldMode?: FieldMode;
  emailFieldMode?: FieldMode;
  cpfFieldMode?: FieldMode;
  expiresAt?: Date | null;
  maxUses?: number | null;
}
```

In `criarLink`, replace:
```ts
        collectPayerName: args.collectPayerName ?? true,
```
with:
```ts
        nameFieldMode: args.nameFieldMode ?? 'required',
        emailFieldMode: args.emailFieldMode ?? 'off',
        cpfFieldMode: args.cpfFieldMode ?? 'off',
```

- [ ] **Step 2: Update `atualizarLink`**

In the `db.update(paymentLinks).set({...})` call inside `atualizarLink`, replace:
```ts
    collectPayerName: args.collectPayerName ?? existing.collectPayerName,
```
with:
```ts
    nameFieldMode: args.nameFieldMode ?? existing.nameFieldMode,
    emailFieldMode: args.emailFieldMode ?? existing.emailFieldMode,
    cpfFieldMode: args.cpfFieldMode ?? existing.cpfFieldMode,
```

`AtualizarLinkArgs extends Partial<CriarLinkArgs>` already picks up the new optional fields automatically — no change needed there.

- [ ] **Step 3: Update `CheckoutView` and `getCheckoutView`**

Replace the `CheckoutView` interface:
```ts
export interface CheckoutView {
  slug: string;
  title: string;
  description: string | null;
  priceMode: PriceMode;
  amountCents: number | null;
  minAmountCents: number | null;
  maxAmountCents: number | null;
  feeMode: 'absorb' | 'pass';
  bannerAssetId: string | null;
  primaryColor: string;
  accentColor: string;
  fields: { name: FieldMode; email: FieldMode; cpf: FieldMode };
  expired: boolean;
  paused: boolean;
  exhausted: boolean;
}
```

Replace the return statement inside `getCheckoutView`:
```ts
  return {
    slug: l.slug, title: l.title, description: l.description,
    priceMode: l.priceMode, amountCents, minAmountCents: l.minAmountCents, maxAmountCents: l.maxAmountCents,
    feeMode: l.feeMode, bannerAssetId: l.bannerAssetId,
    primaryColor: l.primaryColor, accentColor: l.accentColor,
    fields: effectiveFieldModes({
      nameFieldMode: l.nameFieldMode, emailFieldMode: l.emailFieldMode, cpfFieldMode: l.cpfFieldMode,
      hasDigitalDelivery: false,
    }),
    expired: !!l.expiresAt && l.expiresAt.getTime() <= Date.now(),
    paused: l.status === 'paused',
    exhausted: l.maxUses != null && l.usedCount >= l.maxUses,
  };
```

(`hasDigitalDelivery: false` is the Spec-3 hook — hardcoded for now since no `delivery_type` column exists yet.)

- [ ] **Step 4: Update `CriarCheckoutArgs` and `criarCheckoutCobranca`**

Replace `CriarCheckoutArgs`:
```ts
export interface CriarCheckoutArgs {
  slug: string;
  payerName?: string;
  payerEmail?: string;
  payerCpf?: string;
  amountCents?: number;     // só modo open
  couponCode?: string;
  postbackUrl: string;
}
```

Inside `criarCheckoutCobranca`, right after the three existing link-state checks (`status`/`expiresAt`/`maxUses`) and before `let productPriceCents`, insert the validation call:

```ts
    const modes = effectiveFieldModes({
      nameFieldMode: l.nameFieldMode, emailFieldMode: l.emailFieldMode, cpfFieldMode: l.cpfFieldMode,
      hasDigitalDelivery: false,
    });
    const payer = validateCheckoutFields(modes, {
      payerName: args.payerName, payerEmail: args.payerEmail, payerCpf: args.payerCpf,
    });
```

Replace the `tx.insert(linkPayments).values({...})` call:
```ts
    await tx.insert(linkPayments).values({
      paymentLinkId: l.id, cobrancaId: cob.id, couponId,
      payerName: payer.payerName,
      payerEmail: payer.payerEmail,
      payerCpf: payer.payerCpf,
      grossAmountCents: result.payerPaysCents, discountCents,
    });
```

And replace the two places that currently reference `args.payerName` for the BSPay QR payload (inside the `return` of the transaction):
```ts
      payerName: payer.payerName ?? seller?.name ?? 'Cliente',
```
(was `args.payerName ?? seller?.name ?? 'Cliente'` — same fallback, now reading the validated/normalized value).

- [ ] **Step 5: Add failing tests for the new validation boundary**

Append to `src/services/payment-link-checkout.test.ts` (after the existing `it('getCheckoutStatus retorna status da cobrança', ...)` block, before the closing `});` of the `describe`):

```ts

  it('rejeita quando email é required e não foi enviado', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000, emailFieldMode: 'required' });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow('email obrigatório');
  });

  it('rejeita CPF com checksum inválido mesmo quando opcional', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000, cpfFieldMode: 'optional' });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', payerCpf: '111.111.111-11', postbackUrl: POSTBACK })).rejects.toThrow('CPF inválido');
  });

  it('persiste payerEmail e payerCpf normalizados quando válidos', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, {
      userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000,
      emailFieldMode: 'required', cpfFieldMode: 'required',
    });
    const r = await criarCheckoutCobranca(testDb, bspay, {
      slug: l.slug, payerName: 'J', payerEmail: 'j@example.com', payerCpf: '529.982.247-25', postbackUrl: POSTBACK,
    });
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.payerEmail).toBe('j@example.com');
    expect(lp.payerCpf).toBe('52998224725');
  });

  it('campo off é ignorado mesmo se enviado no payload', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000 }); // emailFieldMode default 'off'
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', payerEmail: 'should-be-dropped@x.com', postbackUrl: POSTBACK });
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.payerEmail).toBeNull();
  });
```

- [ ] **Step 6: Run tests to verify they fail, then pass**

Run: `npm test -- src/services/payment-link-checkout.test.ts`
Expected before the Step 1-4 edits are saved: compile/type errors (`collectPayerName` no longer exists). After Steps 1-4 are saved: FAIL only on the 4 new tests (function doesn't validate yet) — but since Steps 1-5 are done together in this task, run once at the end.
Expected final: PASS, all tests (8 existing + 4 new = 12) green.

- [ ] **Step 7: Commit**

```bash
git add src/services/payment-link.ts src/services/payment-link-checkout.test.ts
git commit -m "feat(service): valida e persiste payerEmail/payerCpf no checkout, tri-state em vez de collectPayerName"
```

---

### Task 4: Server functions — `payment-link.functions.ts`

**Files:**
- Modify: `src/lib/api/payment-link.functions.ts`

**Interfaces:**
- Consumes: `CriarLinkArgs`/`AtualizarLinkArgs`/`CriarCheckoutArgs` shapes from Task 3 (fields `nameFieldMode`/`emailFieldMode`/`cpfFieldMode`/`payerEmail`/`payerCpf`, all optional strings constrained to `'off'|'optional'|'required'` for the modes).
- Produces: no new exports — same five exported function names (`criarLinkFn`, `atualizarLinkFn`, `criarCheckoutCobrancaFn`, etc.) with updated input shape, consumed by Task 5 (`LinkEditor.tsx`) and Task 6 (`pay.$slug.tsx`).

- [ ] **Step 1: Update `baseLinkInput`**

Replace:
```ts
  collectPayerName: z.boolean().optional(),
```
with:
```ts
  nameFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  emailFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  cpfFieldMode: z.enum(['off', 'optional', 'required']).optional(),
```

- [ ] **Step 2: Update `criarCheckoutCobrancaFn`'s input validator and handler**

Replace the `.inputValidator(...)` call on `criarCheckoutCobrancaFn`:
```ts
  .inputValidator(z.object({
    slug: z.string().min(1).max(64),
    payerName: z.string().max(120).optional(),
    payerEmail: z.string().max(160).optional(),
    payerCpf: z.string().max(20).optional(),
    amountCents: z.number().int().positive().optional(),
    couponCode: z.string().max(40).optional(),
  }))
```

Replace the handler body's call to `criarCheckoutCobranca` to forward the two new fields:
```ts
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { criarCheckoutCobranca } = await import('@/services/payment-link');
    const { centsToReais } = await import('@/adapters/money');
    const r = await criarCheckoutCobranca(getDb(), bspay, {
      slug: data.slug,
      payerName: data.payerName,
      payerEmail: data.payerEmail,
      payerCpf: data.payerCpf,
      amountCents: data.amountCents,
      couponCode: data.couponCode,
      postbackUrl: `${process.env.APP_URL}/api/webhook/bspay`,
    });
    return { cobrancaId: r.cobrancaId, qrCode: r.qrCode, valorExibicao: centsToReais(r.valorExibicaoCents) };
  });
```

- [ ] **Step 3: Verify with the type checker and existing tests**

Run: `npm test -- src/services/payment-link-checkout.test.ts`
Expected: PASS (this file doesn't go through the server function layer directly, but confirms `criarCheckoutCobranca`'s shape still matches what Task 4 now sends).

Run: `npx tsc --noEmit`
Expected: no errors referencing `payment-link.functions.ts` or `collectPayerName`. (If the project has no standalone `tsc --noEmit` script, run `npm run build` instead and confirm it completes without type errors in this file.)

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/payment-link.functions.ts
git commit -m "feat(api): server functions repassam nameFieldMode/emailFieldMode/cpfFieldMode e payerEmail/payerCpf"
```

---

### Task 5: `LinkEditor.tsx` — 3 selects replacing the checkbox

**Files:**
- Modify: `src/components/app/LinkEditor.tsx`
- Create: `src/components/app/LinkEditor.test.tsx`

**Interfaces:**
- Consumes: `criarLinkFn`, `atualizarLinkFn` from Task 4 (now accept `nameFieldMode`/`emailFieldMode`/`cpfFieldMode` instead of `collectPayerName`).
- Produces: `LinkEditorInitial.nameFieldMode?: "off" | "optional" | "required"`, `.emailFieldMode?: ...`, `.cpfFieldMode?: ...` (replacing `.collectPayerName?: boolean`) — consumed by whichever route renders `<LinkEditor initial={...} />` (the "editar" route passes the loaded link's current values).

- [ ] **Step 1: Write the failing test**

Create `src/components/app/LinkEditor.test.tsx`. This project has no existing component-test file to mirror exactly, so this follows the same `describe`/`it`/`expect` Vitest convention used everywhere else, using `@testing-library/react` (already a transitive concern of the React 18 setup — if `@testing-library/react` and `@testing-library/user-event` are not yet installed, install them: `npm install -D @testing-library/react @testing-library/user-event jsdom`; check `vite.config.ts`/`vitest` config has `environment: 'jsdom'` for component tests — if not, add `// @vitest-environment jsdom` as the first line of this file, which is the file-local way to opt a single test file into jsdom without changing global config):

```tsx
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const criarLinkFn = vi.fn().mockResolvedValue({ id: 'new-id' });
vi.mock('@/lib/api/payment-link.functions', () => ({
  criarLinkFn: (...args: unknown[]) => criarLinkFn(...args),
  atualizarLinkFn: vi.fn(),
}));
vi.mock('@/lib/api/product.functions', () => ({ listarProdutosFn: vi.fn().mockResolvedValue([]) }));
vi.mock('@/lib/api/coupon.functions', () => ({
  listarCuponsFn: vi.fn().mockResolvedValue([]),
  criarCupomFn: vi.fn(),
  excluirCupomFn: vi.fn(),
}));
vi.mock('@/lib/api/link-asset.functions', () => ({ uploadAssetFn: vi.fn() }));
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }));

import { LinkEditor } from './LinkEditor';

function renderEditor() {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <LinkEditor initial={{ title: 'Meu link' }} mode="novo" />
    </QueryClientProvider>
  );
}

describe('LinkEditor — aba Regras', () => {
  beforeEach(() => { criarLinkFn.mockClear(); });

  it('envia os 3 selects de campo no payload ao salvar', async () => {
    renderEditor();
    fireEvent.click(screen.getByText('Regras'));

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'optional' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'required' } });
    fireEvent.change(screen.getByLabelText('CPF'), { target: { value: 'required' } });

    fireEvent.click(screen.getByText('Criar link'));

    await waitFor(() => expect(criarLinkFn).toHaveBeenCalledTimes(1));
    const payload = (criarLinkFn.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(payload.nameFieldMode).toBe('optional');
    expect(payload.emailFieldMode).toBe('required');
    expect(payload.cpfFieldMode).toBe('required');
  });

  it('valores default ao criar: nome required, email e cpf off', async () => {
    renderEditor();
    fireEvent.click(screen.getByText('Criar link'));
    await waitFor(() => expect(criarLinkFn).toHaveBeenCalledTimes(1));
    const payload = (criarLinkFn.mock.calls[0][0] as { data: Record<string, unknown> }).data;
    expect(payload.nameFieldMode).toBe('required');
    expect(payload.emailFieldMode).toBe('off');
    expect(payload.cpfFieldMode).toBe('off');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- src/components/app/LinkEditor.test.tsx`
Expected: FAIL — `getByLabelText('Nome')` not found (selects don't exist yet), or a missing-dependency error if `@testing-library/react` isn't installed (install it per Step 1's note, then re-run).

- [ ] **Step 3: Update `LinkEditorInitial` and component state**

Replace:
```ts
  collectPayerName?: boolean;
```
with:
```ts
  nameFieldMode?: "off" | "optional" | "required";
  emailFieldMode?: "off" | "optional" | "required";
  cpfFieldMode?: "off" | "optional" | "required";
```

Add a shared type alias near `type FeeMode = "absorb" | "pass";`:
```ts
type FieldMode = "off" | "optional" | "required";
```

Replace:
```ts
  const [collectPayerName, setCollectPayerName] = useState(initial.collectPayerName ?? true);
```
with:
```ts
  const [nameFieldMode, setNameFieldMode] = useState<FieldMode>(initial.nameFieldMode ?? "required");
  const [emailFieldMode, setEmailFieldMode] = useState<FieldMode>(initial.emailFieldMode ?? "off");
  const [cpfFieldMode, setCpfFieldMode] = useState<FieldMode>(initial.cpfFieldMode ?? "off");
```

- [ ] **Step 4: Update `buildPayload`**

Replace:
```ts
    collectPayerName,
```
with:
```ts
    nameFieldMode,
    emailFieldMode,
    cpfFieldMode,
```

- [ ] **Step 5: Replace the checkbox in the "Regras" tab**

Replace:
```tsx
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={collectPayerName} onChange={(e) => setCollectPayerName(e.target.checked)} /> Pedir o nome do cliente no checkout</label>
```
with:
```tsx
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-sm" htmlFor="field-mode-name">Nome
                <select id="field-mode-name" aria-label="Nome" value={nameFieldMode} onChange={(e) => setNameFieldMode(e.target.value as FieldMode)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
                  <option value="off">Não coletar</option>
                  <option value="optional">Opcional</option>
                  <option value="required">Obrigatório</option>
                </select>
              </label>
              <label className="block text-sm" htmlFor="field-mode-email">Email
                <select id="field-mode-email" aria-label="Email" value={emailFieldMode} onChange={(e) => setEmailFieldMode(e.target.value as FieldMode)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
                  <option value="off">Não coletar</option>
                  <option value="optional">Opcional</option>
                  <option value="required">Obrigatório</option>
                </select>
              </label>
              <label className="block text-sm" htmlFor="field-mode-cpf">CPF
                <select id="field-mode-cpf" aria-label="CPF" value={cpfFieldMode} onChange={(e) => setCpfFieldMode(e.target.value as FieldMode)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
                  <option value="off">Não coletar</option>
                  <option value="optional">Opcional</option>
                  <option value="required">Obrigatório</option>
                </select>
              </label>
            </div>
```

(Each `<select>` carries `aria-label` matching its visual label text so `getByLabelText` in the test resolves it — the wrapping `<label>` text node plus a nested control is ambiguous for testing-library without an explicit `aria-label`.)

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm test -- src/components/app/LinkEditor.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 7: Commit**

```bash
git add src/components/app/LinkEditor.tsx src/components/app/LinkEditor.test.tsx
git commit -m "feat(ui): aba Regras troca checkbox collectPayerName por 3 selects tri-state"
```

---

### Task 6: `pay.$slug.tsx` — conditional inputs + required-field gating

**Files:**
- Modify: `src/routes/pay.$slug.tsx`

**Interfaces:**
- Consumes: `view.fields: { name: FieldMode; email: FieldMode; cpf: FieldMode }` from Task 3's `CheckoutView` (replacing `view.collectPayerName: boolean`). `isValidCPF` from `src/domain/cpf.ts` for client-side UX validation (mirrors, does not replace, server validation from Task 2/3).

- [ ] **Step 1: Add state and client-side validity for the new fields**

Replace:
```ts
  const [payerName, setPayerName] = useState("");
  const [amount, setAmount] = useState("");
  const [coupon, setCoupon] = useState("");
```
with:
```ts
  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerCpf, setPayerCpf] = useState("");
  const [amount, setAmount] = useState("");
  const [coupon, setCoupon] = useState("");
```

Add this import at the top, alongside the existing `getCheckoutFn, criarCheckoutCobrancaFn, getCheckoutStatusFn` import:
```ts
import { isValidCPF } from "@/domain/cpf";
```

- [ ] **Step 2: Update the mutation to send the new fields**

Replace:
```ts
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      payerName: payerName || undefined,
      amountCents: view?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined,
      couponCode: coupon || undefined,
    } }),
```
with:
```ts
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      payerName: payerName || undefined,
      payerEmail: payerEmail || undefined,
      payerCpf: payerCpf || undefined,
      amountCents: view?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined,
      couponCode: coupon || undefined,
    } }),
```

- [ ] **Step 3: Render the conditional inputs**

Replace:
```tsx
              {view.collectPayerName && (
                <input value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="Seu nome" className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
              )}
```
with:
```tsx
              {view.fields.name !== "off" && (
                <input value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder={view.fields.name === "required" ? "Seu nome *" : "Seu nome (opcional)"} className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
              )}
              {view.fields.email !== "off" && (
                <input value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} type="email" placeholder={view.fields.email === "required" ? "Seu email *" : "Seu email (opcional)"} className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
              )}
              {view.fields.cpf !== "off" && (
                <input value={payerCpf} onChange={(e) => setPayerCpf(e.target.value)} placeholder={view.fields.cpf === "required" ? "Seu CPF *" : "Seu CPF (opcional)"} className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
              )}
```

- [ ] **Step 4: Gate the submit button on required-field validity**

Replace:
```tsx
              <button onClick={() => criar.mutate()} disabled={criar.isPending || (view.collectPayerName && !payerName) || (view.priceMode === "open" && !amount)} className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold text-white disabled:opacity-60" style={{ background: primary }}>
```
with:
```tsx
              <button onClick={() => criar.mutate()} disabled={criar.isPending || !canSubmit} className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold text-white disabled:opacity-60" style={{ background: primary }}>
```

Add `canSubmit` right before the `return (` of the component (after the `banner` const):
```ts
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const nameOk = view.fields.name !== "required" || !!payerName.trim();
  const emailOk = view.fields.email !== "required" ? (!payerEmail || EMAIL_RE.test(payerEmail)) : (!!payerEmail && EMAIL_RE.test(payerEmail));
  const cpfOk = view.fields.cpf !== "required" ? (!payerCpf || isValidCPF(payerCpf)) : (!!payerCpf && isValidCPF(payerCpf));
  const amountOk = view.priceMode !== "open" || !!amount;
  const canSubmit = nameOk && emailOk && cpfOk && amountOk;
```

(`nameOk`/`emailOk`/`cpfOk` each enforce two things: if `required`, must be present and valid; if `optional` or already filled, must still be format-valid when non-empty — mirrors the server's `validateCheckoutFields`, but is UX-only; the server function remains the authoritative boundary per the Global Constraints.)

- [ ] **Step 5: Manual verification (no component test harness for `pay.$slug.tsx` exists yet — this route is excluded from this task's automated test scope; verify by running the dev server)**

Run: `npm run dev`

Then, in a browser, navigate to a checkout link whose `email_field_mode`/`cpf_field_mode` are `'required'` (create one via the app UI using Task 5's new selects, or update a row directly: `UPDATE payment_links SET email_field_mode = 'required', cpf_field_mode = 'required' WHERE slug = '<your-test-slug>';`). Confirm:
- Email and CPF inputs render.
- The pay button stays disabled until a syntactically valid email and a checksum-valid CPF are entered.
- Submitting with a valid payload succeeds and the row in `link_payments` has `payer_email`/`payer_cpf` populated (verify via `SELECT payer_email, payer_cpf FROM link_payments ORDER BY created_at DESC LIMIT 1;`).

Stop the dev server when done.

- [ ] **Step 6: Commit**

```bash
git add src/routes/pay.\$slug.tsx
git commit -m "feat(checkout): renderiza email/CPF condicionalmente e bloqueia submit até campos obrigatórios válidos"
```

---

## Self-Review Notes

- **Spec coverage:** data model (Task 1) ✅, override hook isolated in `effectiveFieldModes` (Task 2) ✅, CPF reuses `src/domain/cpf.ts` (Task 2) ✅, email via regex equivalent to format validation (Task 2 — note: spec says "Zod padrão" for email; implemented as an equivalent inline regex in the domain module to avoid adding a Zod dependency to a pure domain file that has no other Zod usage — the *behavior* matches `z.string().email()`'s default RFC-lite check; the actual Zod boundary still exists one layer up in `payment-link.functions.ts`'s `z.string().max(160)` input shape, which is the literal wire-format boundary) ✅, server-side authoritative boundary in `criarCheckoutCobranca` (Task 3) ✅, `LinkEditor.tsx` 3 selects (Task 5) ✅, `pay.$slug.tsx` conditional render + required gating (Task 6) ✅, off-field payload dropped server-side (Task 2 + Task 3 test) ✅, migration data mapping `collect_payer_name` → `name_field_mode` (Task 1) ✅.
- **Out of scope confirmed not touched:** no template/theme/banner-position code touched (Spec 2), no `delivery_type` column added (Spec 3 — only the `hasDigitalDelivery` parameter exists, hardcoded `false`), no crypto payment code touched (Spec 4), no custom free-form fields added.
- **Type consistency:** `FieldMode` defined once in `src/domain/checkout-fields.ts` (Task 2) and re-imported in `src/services/payment-link.ts` (Task 3); `LinkEditor.tsx` (Task 5) defines its own local `"off" | "optional" | "required"` union (component files in this codebase don't import domain types — matches the existing pattern where `PriceMode`/`FeeMode` are also locally redeclared rather than imported from `@/domain/payment-link`).
