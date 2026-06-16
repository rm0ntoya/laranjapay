# Sistema de Link de Pagamento — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Vendedores cadastram produtos, geram links PIX com checkout personalizável (banner+cores), repassam taxa opcionalmente, definem validade/limite e cupons; o checkout público gera QR PIX pela infra BSPay existente e o webhook credita o vendedor.

**Architecture:** Reaproveita `cobrancas` + `bspay.createQrCode` + `processCobrancaWebhook` + `creditCashIn`. Um checkout pago é uma cobrança do `userId` do vendedor; nova tabela `link_payments` liga cobrança↔link↔cupom; `processCobrancaWebhook` é estendido para marcar pago e incrementar contadores na mesma transação. Domain puro para math; serviços com Drizzle; server fns com `authMiddleware` (vendedor) ou públicas (checkout).

**Tech Stack:** TanStack Start v1, React 19, Drizzle ORM + Postgres (Neon), Zod v3, `createServerFn`, `nanoid`, Vitest.

---

## Convenções do projeto (ler antes de começar)

- **Money:** sempre centavos (`bigint mode:'number'`). `reaisToCents`/`centsToReais` em `src/adapters/money.ts`.
- **Erros:** lançar `DomainError(msg, code)`, `ConflictError(msg)`, `NotFoundError(msg)` de `@/lib/errors`. Nunca retornar erro como valor.
- **Server fns:** `createServerFn({ method }).middleware([authMiddleware]).inputValidator(zod).handler(async ({ context, data }) => {...})`. `userId` SEMPRE de `context.userId`, nunca de `data`. Imports server-only (`@/lib/server/db.server`, serviços, bspay) via `await import()` dentro do handler.
- **DB nos serviços:** funções recebem `db: DB` (ou `AnyDb` para rodar em tx) como 1º parâmetro. Padrão em `src/services/*.ts`.
- **Migrations:** após editar schema, rodar `npx drizzle-kit generate` (gera SQL em `migrations/`) e aplicar com `DATABASE_URL=... npx drizzle-kit migrate`. Em teste, `src/test/db.ts::ensureMigrated()` aplica.
- **Testes:** Vitest. Integração usa `testDb`, `ensureMigrated`, `truncateAll` de `@/test/db` e factories de `@/test/factories`. Rodar um arquivo: `npx vitest run caminho/arquivo.test.ts`. Tudo: `npm test -- --run`.
- **Commits:** terminar mensagem com `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.

## Mapa de arquivos

**Domain (puro):**
- `src/domain/payment-link.ts` — slug, cor, resolução de preço-base.
- `src/domain/coupon.ts` — normalização de código, cálculo de desconto.

**Schema (Drizzle):**
- `src/db/schema/link-assets.ts` — tabela `link_assets`.
- `src/db/schema/products.ts` — tabela `products`.
- `src/db/schema/payment-links.ts` — `payment_links`, `coupons`, `link_payments` + enums.
- `src/db/schema/cobrancas.ts` — +coluna `paymentLinkId`.
- `src/db/schema/index.ts` — re-export dos novos.

**Services:**
- `src/services/link-asset.ts`
- `src/services/product.ts`
- `src/services/coupon.ts`
- `src/services/payment-link.ts`
- `src/services/cobranca.ts` — estender `processCobrancaWebhook`.

**API (server fns + rota):**
- `src/lib/api/product.functions.ts`
- `src/lib/api/coupon.functions.ts`
- `src/lib/api/link-asset.functions.ts`
- `src/lib/api/payment-link.functions.ts`
- `src/routes/api/link-asset.$id.ts`

**UI:**
- `src/routes/app.links.tsx` — lista real (substitui mock).
- `src/routes/app.links.novo.tsx` + `src/routes/app.links.$linkId.tsx` — editor.
- `src/routes/app.produtos.tsx` — produtos.
- `src/routes/pay.$slug.tsx` — checkout público.
- `src/components/app/AppShell.tsx` — +item nav "Produtos".

---

## Task 1: Dependência `nanoid` + domínio do link

**Files:**
- Create: `src/domain/payment-link.ts`
- Test: `src/domain/payment-link.test.ts`

- [ ] **Step 1: Instalar nanoid**

```bash
npm install nanoid
```
Expected: adiciona `nanoid` ao package.json.

- [ ] **Step 2: Escrever teste falhando**

Criar `src/domain/payment-link.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { generateSlug, isValidHexColor, resolveBasePriceCents } from './payment-link';

describe('generateSlug', () => {
  it('gera 12 chars URL-safe', () => {
    const s = generateSlug();
    expect(s).toMatch(/^[0-9a-zA-Z]{12}$/);
  });
  it('gera valores distintos', () => {
    expect(generateSlug()).not.toBe(generateSlug());
  });
});

describe('isValidHexColor', () => {
  it('aceita #rrggbb', () => { expect(isValidHexColor('#10b981')).toBe(true); });
  it('rejeita sem #', () => { expect(isValidHexColor('10b981')).toBe(false); });
  it('rejeita tamanho errado', () => { expect(isValidHexColor('#fff')).toBe(false); });
  it('rejeita não-hex', () => { expect(isValidHexColor('#zzzzzz')).toBe(false); });
});

describe('resolveBasePriceCents', () => {
  it('modo fixed usa amountCents', () => {
    expect(resolveBasePriceCents({ priceMode: 'fixed', amountCents: 5000 })).toBe(5000);
  });
  it('modo product usa productPriceCents', () => {
    expect(resolveBasePriceCents({ priceMode: 'product', productPriceCents: 3000 })).toBe(3000);
  });
  it('modo open usa o valor do comprador dentro da faixa', () => {
    expect(resolveBasePriceCents({ priceMode: 'open', buyerAmountCents: 2500, minAmountCents: 1000, maxAmountCents: 5000 })).toBe(2500);
  });
  it('modo open rejeita abaixo do mínimo', () => {
    expect(() => resolveBasePriceCents({ priceMode: 'open', buyerAmountCents: 500, minAmountCents: 1000, maxAmountCents: 5000 })).toThrow();
  });
  it('modo open rejeita acima do máximo', () => {
    expect(() => resolveBasePriceCents({ priceMode: 'open', buyerAmountCents: 9000, minAmountCents: 1000, maxAmountCents: 5000 })).toThrow();
  });
  it('rejeita preço <= 0', () => {
    expect(() => resolveBasePriceCents({ priceMode: 'fixed', amountCents: 0 })).toThrow();
  });
});
```

- [ ] **Step 3: Rodar o teste e ver falhar**

Run: `npx vitest run src/domain/payment-link.test.ts`
Expected: FAIL (módulo não existe).

- [ ] **Step 4: Implementar**

Criar `src/domain/payment-link.ts`:

```ts
import { customAlphabet } from 'nanoid';
import { DomainError } from '@/lib/errors';

const SLUG_ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const nano = customAlphabet(SLUG_ALPHABET, 12);

/** Slug público inadivinhável (12 chars URL-safe). */
export function generateSlug(): string {
  return nano();
}

/** Valida cor hex no formato #rrggbb. */
export function isValidHexColor(s: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(s);
}

export type PriceMode = 'fixed' | 'open' | 'product';

export interface ResolvePriceInput {
  priceMode: PriceMode;
  amountCents?: number | null;
  productPriceCents?: number | null;
  buyerAmountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
}

/** Resolve o preço-base (antes de cupom) conforme o modo. Lança em valores inválidos. */
export function resolveBasePriceCents(input: ResolvePriceInput): number {
  let base: number;
  if (input.priceMode === 'fixed') {
    base = input.amountCents ?? 0;
  } else if (input.priceMode === 'product') {
    base = input.productPriceCents ?? 0;
  } else {
    const v = input.buyerAmountCents ?? 0;
    const min = input.minAmountCents ?? 1;
    const max = input.maxAmountCents ?? Number.MAX_SAFE_INTEGER;
    if (v < min) throw new DomainError('valor abaixo do mínimo permitido', 'AMOUNT_BELOW_MIN');
    if (v > max) throw new DomainError('valor acima do máximo permitido', 'AMOUNT_ABOVE_MAX');
    base = v;
  }
  if (!Number.isInteger(base) || base <= 0) {
    throw new DomainError('preço inválido', 'INVALID_AMOUNT');
  }
  return base;
}
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run src/domain/payment-link.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/domain/payment-link.ts src/domain/payment-link.test.ts package.json package-lock.json
git commit -m "feat: dominio do link de pagamento (slug, cor, preco-base)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 2: Domínio de cupom

**Files:**
- Create: `src/domain/coupon.ts`
- Test: `src/domain/coupon.test.ts`

- [ ] **Step 1: Escrever teste falhando**

Criar `src/domain/coupon.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { normalizeCouponCode, computeDiscountCents } from './coupon';

describe('normalizeCouponCode', () => {
  it('trim + upper + remove espaços internos', () => {
    expect(normalizeCouponCode('  bem vindo10 ')).toBe('BEMVINDO10');
  });
});

describe('computeDiscountCents', () => {
  it('percent: 15% de 10000 = 1500', () => {
    expect(computeDiscountCents(10000, 'percent', 1500)).toBe(1500);
  });
  it('percent arredonda para baixo', () => {
    expect(computeDiscountCents(999, 'percent', 1000)).toBe(99); // floor(99.9)
  });
  it('fixed: desconta o valor fixo', () => {
    expect(computeDiscountCents(10000, 'fixed', 2500)).toBe(2500);
  });
  it('fixed nunca zera/inverte o preço (clamp em base-1)', () => {
    expect(computeDiscountCents(2000, 'fixed', 5000)).toBe(1999);
  });
  it('percent 100% clampa em base-1', () => {
    expect(computeDiscountCents(2000, 'percent', 10000)).toBe(1999);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/domain/coupon.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Criar `src/domain/coupon.ts`:

```ts
export type DiscountType = 'percent' | 'fixed';

/** Normaliza código: trim, upper, sem espaços. */
export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

/** Desconto em centavos. percent→discountValue em bps; fixed→discountValue em cents.
 *  Sempre clampa em [0, baseCents-1] para nunca zerar/inverter o preço. */
export function computeDiscountCents(baseCents: number, type: DiscountType, discountValue: number): number {
  let d: number;
  if (type === 'percent') {
    d = Math.floor((baseCents * discountValue) / 10000);
  } else {
    d = discountValue;
  }
  if (d < 0) d = 0;
  if (d > baseCents - 1) d = baseCents - 1;
  return d;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/domain/coupon.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/coupon.ts src/domain/coupon.test.ts
git commit -m "feat: dominio de cupom (normalizacao + desconto)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 3: Schema — link_assets e products

**Files:**
- Create: `src/db/schema/link-assets.ts`, `src/db/schema/products.ts`
- Modify: `src/db/schema/index.ts`

- [ ] **Step 1: Criar schema link-assets**

Criar `src/db/schema/link-assets.ts`:

```ts
import { pgTable, uuid, text, integer, timestamp, customType } from 'drizzle-orm/pg-core';
import { users } from './users';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() { return 'bytea'; },
});

export const linkAssets = pgTable('link_assets', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  mime: text('mime').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea('data').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type LinkAsset = typeof linkAssets.$inferSelect;
```

- [ ] **Step 2: Criar schema products**

Criar `src/db/schema/products.ts`:

```ts
import { pgTable, uuid, text, bigint, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';
import { linkAssets } from './link-assets';

export const products = pgTable('products', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  description: text('description'),
  priceCents: bigint('price_cents', { mode: 'number' }).notNull(),
  imageAssetId: uuid('image_asset_id').references(() => linkAssets.id),
  active: boolean('active').notNull().default(true),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('products_user_idx').on(t.userId, t.createdAt),
}));

export type Product = typeof products.$inferSelect;
```

- [ ] **Step 3: Re-export no index**

Modificar `src/db/schema/index.ts` — adicionar no fim:

```ts
export * from './link-assets';
export * from './products';
```

- [ ] **Step 4: Commit (schema parcial — migration vem na Task 5)**

```bash
git add src/db/schema/link-assets.ts src/db/schema/products.ts src/db/schema/index.ts
git commit -m "feat: schema link_assets e products

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 4: Schema — payment_links, coupons, link_payments + extensão cobrancas

**Files:**
- Create: `src/db/schema/payment-links.ts`
- Modify: `src/db/schema/cobrancas.ts`, `src/db/schema/index.ts`

- [ ] **Step 1: Criar schema payment-links**

Criar `src/db/schema/payment-links.ts`:

```ts
import { pgTable, uuid, text, bigint, integer, boolean, timestamp, pgEnum, index, unique } from 'drizzle-orm/pg-core';
import { users } from './users';
import { products } from './products';
import { linkAssets } from './link-assets';
import { cobrancas } from './cobrancas';

export const priceMode = pgEnum('price_mode', ['fixed', 'open', 'product']);
export const feeMode = pgEnum('fee_mode', ['absorb', 'pass']);
export const linkStatus = pgEnum('link_status', ['active', 'paused']);
export const discountType = pgEnum('discount_type', ['percent', 'fixed']);
export const linkPaymentStatus = pgEnum('link_payment_status', ['pending', 'paid', 'expired']);

export const paymentLinks = pgTable('payment_links', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  description: text('description'),
  priceMode: priceMode('price_mode').notNull(),
  productId: uuid('product_id').references(() => products.id),
  amountCents: bigint('amount_cents', { mode: 'number' }),
  minAmountCents: bigint('min_amount_cents', { mode: 'number' }),
  maxAmountCents: bigint('max_amount_cents', { mode: 'number' }),
  feeMode: feeMode('fee_mode').notNull().default('absorb'),
  bannerAssetId: uuid('banner_asset_id').references(() => linkAssets.id),
  primaryColor: text('primary_color').notNull().default('#10b981'),
  accentColor: text('accent_color').notNull().default('#0ea5e9'),
  collectPayerName: boolean('collect_payer_name').notNull().default(true),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  maxUses: integer('max_uses'),
  usedCount: integer('used_count').notNull().default(0),
  status: linkStatus('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('payment_links_user_idx').on(t.userId, t.createdAt),
}));

export const coupons = pgTable('coupons', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  paymentLinkId: uuid('payment_link_id').references(() => paymentLinks.id),
  code: text('code').notNull(),
  discountType: discountType('discount_type').notNull(),
  discountValue: integer('discount_value').notNull(),
  maxRedemptions: integer('max_redemptions'),
  redeemedCount: integer('redeemed_count').notNull().default(0),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  uniqByUserCode: unique('coupons_user_code_unique').on(t.userId, t.code),
  byLink: index('coupons_link_idx').on(t.paymentLinkId),
}));

export const linkPayments = pgTable('link_payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  paymentLinkId: uuid('payment_link_id').notNull().references(() => paymentLinks.id),
  cobrancaId: uuid('cobranca_id').notNull().references(() => cobrancas.id).unique(),
  couponId: uuid('coupon_id').references(() => coupons.id),
  payerName: text('payer_name'),
  grossAmountCents: bigint('gross_amount_cents', { mode: 'number' }).notNull(),
  discountCents: bigint('discount_cents', { mode: 'number' }).notNull().default(0),
  status: linkPaymentStatus('status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byLink: index('link_payments_link_idx').on(t.paymentLinkId, t.createdAt),
}));

export type PaymentLink = typeof paymentLinks.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type LinkPayment = typeof linkPayments.$inferSelect;
```

- [ ] **Step 2: Estender cobrancas com paymentLinkId**

Modificar `src/db/schema/cobrancas.ts` — adicionar a coluna logo após `transacaoId`:

```ts
  paymentLinkId: uuid('payment_link_id'),
```

(Sem `.references()` para evitar ciclo de import; a FK lógica basta para o MVP.)

- [ ] **Step 3: Re-export no index**

Modificar `src/db/schema/index.ts` — adicionar no fim:

```ts
export * from './payment-links';
```

- [ ] **Step 4: Commit**

```bash
git add src/db/schema/payment-links.ts src/db/schema/cobrancas.ts src/db/schema/index.ts
git commit -m "feat: schema payment_links, coupons, link_payments + cobrancas.paymentLinkId

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 5: Gerar e aplicar migration

**Files:**
- Create: `migrations/00XX_*.sql` (gerado)

- [ ] **Step 1: Gerar migration**

```bash
npx drizzle-kit generate
```
Expected: cria `migrations/00XX_<nome>.sql` com `CREATE TABLE link_assets/products/payment_links/coupons/link_payments`, os `CREATE TYPE` dos enums e `ALTER TABLE cobrancas ADD COLUMN payment_link_id`.

- [ ] **Step 2: Verificar o SQL gerado**

Run: `ls -t migrations/*.sql | head -1 | xargs head -60`
Expected: contém as 5 novas tabelas e a coluna nova. Se faltar algo, revisar schema e regenerar.

- [ ] **Step 3: Aplicar no banco local de teste**

Run: `npm test -- --run src/domain/coupon.test.ts`
(O setup de teste aplica migrations via `ensureMigrated`. Rodar qualquer teste de integração na Task 7 confirmará as tabelas. Aqui só garantimos que o generate não quebrou.)
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add migrations/
git commit -m "feat: migration do sistema de link de pagamento

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 6: Service link-asset

**Files:**
- Create: `src/services/link-asset.ts`, `src/services/link-asset.test.ts`

- [ ] **Step 1: Escrever teste falhando**

Criar `src/services/link-asset.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { uploadAsset, getAsset } from './link-asset';

describe('link-asset service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('armazena e recupera um asset png', async () => {
    const { user } = await createUser({});
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
    const { id } = await uploadAsset(testDb, { userId: user.id, mime: 'image/png', bytes });
    const got = await getAsset(testDb, id);
    expect(got?.mime).toBe('image/png');
    expect(Buffer.from(got!.data).equals(bytes)).toBe(true);
  });

  it('rejeita mime fora da whitelist', async () => {
    const { user } = await createUser({});
    await expect(uploadAsset(testDb, { userId: user.id, mime: 'image/svg+xml', bytes: Buffer.from([1]) }))
      .rejects.toThrow();
  });

  it('rejeita acima de 1MB', async () => {
    const { user } = await createUser({});
    const big = Buffer.alloc(1_048_577, 1);
    await expect(uploadAsset(testDb, { userId: user.id, mime: 'image/png', bytes: big }))
      .rejects.toThrow();
  });

  it('getAsset retorna null para id inexistente', async () => {
    expect(await getAsset(testDb, '00000000-0000-0000-0000-000000000000')).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/link-asset.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Criar `src/services/link-asset.ts`:

```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { linkAssets } from '@/db/schema';
import { DomainError } from '@/lib/errors';

const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BYTES = 1_048_576; // 1 MB

export interface UploadAssetArgs {
  userId: string;
  mime: string;
  bytes: Buffer;
}

export async function uploadAsset(db: DB, args: UploadAssetArgs): Promise<{ id: string }> {
  if (!ALLOWED_MIME.has(args.mime)) {
    throw new DomainError('tipo de imagem não suportado (use PNG, JPEG ou WebP)', 'INVALID_MIME');
  }
  if (args.bytes.length === 0) throw new DomainError('imagem vazia', 'EMPTY_FILE');
  if (args.bytes.length > MAX_BYTES) throw new DomainError('imagem acima de 1 MB', 'FILE_TOO_LARGE');

  const [row] = await db.insert(linkAssets).values({
    userId: args.userId, mime: args.mime, sizeBytes: args.bytes.length, data: args.bytes,
  }).returning({ id: linkAssets.id });
  return { id: row.id };
}

export async function getAsset(db: DB, id: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null;
  const [row] = await db.select({ mime: linkAssets.mime, data: linkAssets.data })
    .from(linkAssets).where(eq(linkAssets.id, id));
  return row ? { mime: row.mime, data: row.data } : null;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/link-asset.test.ts`
Expected: PASS (confirma que as migrations das novas tabelas aplicaram).

- [ ] **Step 5: Commit**

```bash
git add src/services/link-asset.ts src/services/link-asset.test.ts
git commit -m "feat: service de link-asset (upload validado + leitura)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 7: Service product

**Files:**
- Create: `src/services/product.ts`, `src/services/product.test.ts`

- [ ] **Step 1: Escrever teste falhando**

Criar `src/services/product.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarProduto, listarProdutos, atualizarProduto, arquivarProduto } from './product';

describe('product service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria e lista produtos do usuário', async () => {
    const { user } = await createUser({});
    await criarProduto(testDb, { userId: user.id, name: 'Curso', priceCents: 9900 });
    const list = await listarProdutos(testDb, user.id);
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Curso');
  });

  it('rejeita preço <= 0', async () => {
    const { user } = await createUser({});
    await expect(criarProduto(testDb, { userId: user.id, name: 'X', priceCents: 0 })).rejects.toThrow();
  });

  it('não lista produtos de outro usuário', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({ email: 'b@test.com', cpf: '52998224725', username: 'userb' });
    await criarProduto(testDb, { userId: a.id, name: 'A', priceCents: 100 });
    expect(await listarProdutos(testDb, b.id)).toHaveLength(0);
  });

  it('atualizar exige posse (não afeta produto de outro)', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({ email: 'b@test.com', cpf: '52998224725', username: 'userb' });
    const p = await criarProduto(testDb, { userId: a.id, name: 'A', priceCents: 100 });
    await expect(atualizarProduto(testDb, { userId: b.id, id: p.id, name: 'hack' })).rejects.toThrow();
  });

  it('arquivar remove da listagem', async () => {
    const { user } = await createUser({});
    const p = await criarProduto(testDb, { userId: user.id, name: 'A', priceCents: 100 });
    await arquivarProduto(testDb, { userId: user.id, id: p.id });
    expect(await listarProdutos(testDb, user.id)).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/product.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Criar `src/services/product.ts`:

```ts
import { eq, and, isNull, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { products, type Product } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';

export interface CriarProdutoArgs {
  userId: string; name: string; description?: string; priceCents: number; imageAssetId?: string;
}

export async function criarProduto(db: DB, args: CriarProdutoArgs): Promise<Product> {
  if (!args.name.trim()) throw new DomainError('nome obrigatório', 'INVALID_NAME');
  if (!Number.isInteger(args.priceCents) || args.priceCents <= 0) {
    throw new DomainError('preço deve ser positivo', 'INVALID_AMOUNT');
  }
  const [row] = await db.insert(products).values({
    userId: args.userId, name: args.name.trim(), description: args.description,
    priceCents: args.priceCents, imageAssetId: args.imageAssetId,
  }).returning();
  return row;
}

export async function listarProdutos(db: DB, userId: string): Promise<Product[]> {
  return db.select().from(products)
    .where(and(eq(products.userId, userId), isNull(products.archivedAt)))
    .orderBy(desc(products.createdAt));
}

export interface AtualizarProdutoArgs {
  userId: string; id: string; name?: string; description?: string; priceCents?: number; imageAssetId?: string | null;
}

export async function atualizarProduto(db: DB, args: AtualizarProdutoArgs): Promise<Product> {
  const [existing] = await db.select().from(products)
    .where(and(eq(products.id, args.id), eq(products.userId, args.userId)));
  if (!existing) throw new NotFoundError('produto não encontrado');
  if (args.priceCents !== undefined && (!Number.isInteger(args.priceCents) || args.priceCents <= 0)) {
    throw new DomainError('preço deve ser positivo', 'INVALID_AMOUNT');
  }
  const [row] = await db.update(products).set({
    name: args.name?.trim() ?? existing.name,
    description: args.description ?? existing.description,
    priceCents: args.priceCents ?? existing.priceCents,
    imageAssetId: args.imageAssetId === undefined ? existing.imageAssetId : args.imageAssetId,
    updatedAt: new Date(),
  }).where(eq(products.id, args.id)).returning();
  return row;
}

export async function arquivarProduto(db: DB, args: { userId: string; id: string }): Promise<void> {
  const res = await db.update(products).set({ archivedAt: new Date() })
    .where(and(eq(products.id, args.id), eq(products.userId, args.userId)))
    .returning({ id: products.id });
  if (res.length === 0) throw new NotFoundError('produto não encontrado');
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/product.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/product.ts src/services/product.test.ts
git commit -m "feat: service de produtos (CRUD escopado por usuario)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 8: Service coupon

**Files:**
- Create: `src/services/coupon.ts`, `src/services/coupon.test.ts`

- [ ] **Step 1: Escrever teste falhando**

Criar `src/services/coupon.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarCupom, listarCupons, validateCoupon } from './coupon';

describe('coupon service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria cupom normalizando o código', async () => {
    const { user } = await createUser({});
    const c = await criarCupom(testDb, { userId: user.id, code: ' promo 10 ', discountType: 'percent', discountValue: 1000 });
    expect(c.code).toBe('PROMO10');
  });

  it('rejeita código duplicado do mesmo usuário', async () => {
    const { user } = await createUser({});
    await criarCupom(testDb, { userId: user.id, code: 'X', discountType: 'fixed', discountValue: 500 });
    await expect(criarCupom(testDb, { userId: user.id, code: 'x', discountType: 'fixed', discountValue: 500 }))
      .rejects.toThrow();
  });

  it('validateCoupon retorna desconto para cupom válido', async () => {
    const { user } = await createUser({});
    await criarCupom(testDb, { userId: user.id, code: 'OFF20', discountType: 'percent', discountValue: 2000 });
    const r = await validateCoupon(testDb, { userId: user.id, paymentLinkId: null, code: 'off20', baseCents: 10000 });
    expect(r.discountCents).toBe(2000);
  });

  it('validateCoupon lança para código inexistente', async () => {
    const { user } = await createUser({});
    await expect(validateCoupon(testDb, { userId: user.id, paymentLinkId: null, code: 'NOPE', baseCents: 1000 }))
      .rejects.toThrow();
  });

  it('validateCoupon lança para cupom expirado', async () => {
    const { user } = await createUser({});
    await criarCupom(testDb, { userId: user.id, code: 'OLD', discountType: 'fixed', discountValue: 100, expiresAt: new Date(Date.now() - 1000) });
    await expect(validateCoupon(testDb, { userId: user.id, paymentLinkId: null, code: 'OLD', baseCents: 1000 }))
      .rejects.toThrow();
  });

  it('validateCoupon lança para cupom esgotado', async () => {
    const { user } = await createUser({});
    await criarCupom(testDb, { userId: user.id, code: 'MAX', discountType: 'fixed', discountValue: 100, maxRedemptions: 0 });
    await expect(validateCoupon(testDb, { userId: user.id, paymentLinkId: null, code: 'MAX', baseCents: 1000 }))
      .rejects.toThrow();
  });

  it('lista cupons do usuário', async () => {
    const { user } = await createUser({});
    await criarCupom(testDb, { userId: user.id, code: 'A', discountType: 'fixed', discountValue: 100 });
    expect(await listarCupons(testDb, user.id)).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/coupon.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

Criar `src/services/coupon.ts`:

```ts
import { eq, and, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { AnyDb } from '@/services/ledger';
import { coupons, type Coupon } from '@/db/schema';
import { normalizeCouponCode, computeDiscountCents } from '@/domain/coupon';
import { DomainError, ConflictError } from '@/lib/errors';

export interface CriarCupomArgs {
  userId: string;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  paymentLinkId?: string | null;
  maxRedemptions?: number | null;
  expiresAt?: Date | null;
}

export async function criarCupom(db: DB, args: CriarCupomArgs): Promise<Coupon> {
  const code = normalizeCouponCode(args.code);
  if (!code) throw new DomainError('código obrigatório', 'INVALID_CODE');
  if (!Number.isInteger(args.discountValue) || args.discountValue <= 0) {
    throw new DomainError('valor de desconto inválido', 'INVALID_DISCOUNT');
  }
  if (args.discountType === 'percent' && args.discountValue > 10000) {
    throw new DomainError('percentual acima de 100%', 'INVALID_DISCOUNT');
  }
  try {
    const [row] = await db.insert(coupons).values({
      userId: args.userId, code, discountType: args.discountType, discountValue: args.discountValue,
      paymentLinkId: args.paymentLinkId ?? null,
      maxRedemptions: args.maxRedemptions ?? null, expiresAt: args.expiresAt ?? null,
    }).returning();
    return row;
  } catch (err) {
    if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505') {
      throw new ConflictError('já existe um cupom com esse código');
    }
    throw err;
  }
}

export async function listarCupons(db: DB, userId: string): Promise<Coupon[]> {
  return db.select().from(coupons).where(eq(coupons.userId, userId)).orderBy(desc(coupons.createdAt));
}

export async function excluirCupom(db: DB, args: { userId: string; id: string }): Promise<void> {
  await db.delete(coupons).where(and(eq(coupons.id, args.id), eq(coupons.userId, args.userId)));
}

export interface ValidateCouponArgs {
  userId: string;
  paymentLinkId: string | null;
  code: string;
  baseCents: number;
}

/** Valida cupom e retorna o desconto. Use dentro da transação do checkout.
 *  Aceita AnyDb para rodar tanto fora quanto dentro de tx. */
export async function validateCoupon(db: AnyDb, args: ValidateCouponArgs): Promise<{ coupon: Coupon; discountCents: number }> {
  const code = normalizeCouponCode(args.code);
  const [c] = await db.select().from(coupons)
    .where(and(eq(coupons.userId, args.userId), eq(coupons.code, code)));
  if (!c || !c.active) throw new DomainError('cupom inválido', 'COUPON_INVALID');
  if (c.expiresAt && c.expiresAt.getTime() <= Date.now()) throw new DomainError('cupom expirado', 'COUPON_EXPIRED');
  if (c.maxRedemptions != null && c.redeemedCount >= c.maxRedemptions) throw new DomainError('cupom esgotado', 'COUPON_EXHAUSTED');
  if (c.paymentLinkId && c.paymentLinkId !== args.paymentLinkId) throw new DomainError('cupom não aplicável a este link', 'COUPON_NOT_APPLICABLE');
  const discountCents = computeDiscountCents(args.baseCents, c.discountType, c.discountValue);
  return { coupon: c, discountCents };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/coupon.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/coupon.ts src/services/coupon.test.ts
git commit -m "feat: service de cupom (CRUD + validacao)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 9: Service payment-link — CRUD + view de checkout

**Files:**
- Create: `src/services/payment-link.ts`, `src/services/payment-link.test.ts`

- [ ] **Step 1: Escrever teste falhando**

Criar `src/services/payment-link.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarLink, listarLinks, getLinkById, pausarLink, ativarLink, getCheckoutView } from './payment-link';

describe('payment-link service (CRUD + view)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria link fixed e gera slug', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'Doação', priceMode: 'fixed', amountCents: 5000 });
    expect(l.slug).toMatch(/^[0-9a-zA-Z]{12}$/);
    expect(l.amountCents).toBe(5000);
  });

  it('rejeita cor inválida', async () => {
    const { user } = await createUser({});
    await expect(criarLink(testDb, { userId: user.id, title: 'x', priceMode: 'fixed', amountCents: 100, primaryColor: 'red' }))
      .rejects.toThrow();
  });

  it('rejeita fixed sem amount', async () => {
    const { user } = await createUser({});
    await expect(criarLink(testDb, { userId: user.id, title: 'x', priceMode: 'fixed' }))
      .rejects.toThrow();
  });

  it('listar só do dono', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({ email: 'b@test.com', cpf: '52998224725', username: 'userb' });
    await criarLink(testDb, { userId: a.id, title: 'A', priceMode: 'fixed', amountCents: 100 });
    expect(await listarLinks(testDb, b.id)).toHaveLength(0);
  });

  it('pausar/ativar', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'A', priceMode: 'fixed', amountCents: 100 });
    await pausarLink(testDb, { userId: user.id, id: l.id });
    expect((await getLinkById(testDb, { userId: user.id, id: l.id }))!.status).toBe('paused');
    await ativarLink(testDb, { userId: user.id, id: l.id });
    expect((await getLinkById(testDb, { userId: user.id, id: l.id }))!.status).toBe('active');
  });

  it('getCheckoutView retorna dados públicos e flags', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'Produto X', priceMode: 'fixed', amountCents: 5000 });
    const v = await getCheckoutView(testDb, l.slug);
    expect(v).not.toBeNull();
    expect(v!.title).toBe('Produto X');
    expect(v!.priceMode).toBe('fixed');
    expect(v!.amountCents).toBe(5000);
    expect(v!.expired).toBe(false);
    expect(v!.paused).toBe(false);
    expect(v!.exhausted).toBe(false);
    // não vaza userId
    expect((v as Record<string, unknown>).userId).toBeUndefined();
  });

  it('getCheckoutView marca expired', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 100, expiresAt: new Date(Date.now() - 1000) });
    expect((await getCheckoutView(testDb, l.slug))!.expired).toBe(true);
  });

  it('getCheckoutView null para slug inexistente', async () => {
    expect(await getCheckoutView(testDb, 'naoexiste00')).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/payment-link.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar (CRUD + view; o checkout transacional vem na Task 10)**

Criar `src/services/payment-link.ts`:

```ts
import { eq, and, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { paymentLinks, products, type PaymentLink } from '@/db/schema';
import { generateSlug, isValidHexColor, type PriceMode } from '@/domain/payment-link';
import { DomainError, NotFoundError } from '@/lib/errors';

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
  collectPayerName?: boolean;
  expiresAt?: Date | null;
  maxUses?: number | null;
}

function validatePricing(args: CriarLinkArgs): void {
  if (args.priceMode === 'fixed') {
    if (!args.amountCents || args.amountCents <= 0) throw new DomainError('informe o valor do link', 'INVALID_AMOUNT');
  } else if (args.priceMode === 'product') {
    if (!args.productId) throw new DomainError('selecione um produto', 'PRODUCT_REQUIRED');
  } else {
    const min = args.minAmountCents ?? 0;
    const max = args.maxAmountCents ?? 0;
    if (min <= 0 || max <= 0 || min > max) throw new DomainError('faixa de valores inválida', 'INVALID_RANGE');
  }
}

function validateColors(args: { primaryColor?: string; accentColor?: string }): void {
  if (args.primaryColor && !isValidHexColor(args.primaryColor)) throw new DomainError('cor primária inválida', 'INVALID_COLOR');
  if (args.accentColor && !isValidHexColor(args.accentColor)) throw new DomainError('cor de destaque inválida', 'INVALID_COLOR');
}

export async function criarLink(db: DB, args: CriarLinkArgs): Promise<PaymentLink> {
  if (!args.title.trim()) throw new DomainError('título obrigatório', 'INVALID_TITLE');
  validatePricing(args);
  validateColors(args);
  if (args.priceMode === 'product' && args.productId) {
    const [p] = await db.select({ id: products.id }).from(products)
      .where(and(eq(products.id, args.productId), eq(products.userId, args.userId)));
    if (!p) throw new NotFoundError('produto não encontrado');
  }
  // retry de slug em colisão (unique)
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [row] = await db.insert(paymentLinks).values({
        userId: args.userId, slug: generateSlug(), title: args.title.trim(), description: args.description,
        priceMode: args.priceMode, productId: args.productId ?? null,
        amountCents: args.amountCents ?? null, minAmountCents: args.minAmountCents ?? null, maxAmountCents: args.maxAmountCents ?? null,
        feeMode: args.feeMode ?? 'absorb', bannerAssetId: args.bannerAssetId ?? null,
        primaryColor: args.primaryColor ?? '#10b981', accentColor: args.accentColor ?? '#0ea5e9',
        collectPayerName: args.collectPayerName ?? true,
        expiresAt: args.expiresAt ?? null, maxUses: args.maxUses ?? null,
      }).returning();
      return row;
    } catch (err) {
      if (err instanceof Error && 'code' in err && (err as { code?: string }).code === '23505' && attempt < 4) continue;
      throw err;
    }
  }
  throw new DomainError('falha ao gerar link', 'SLUG_COLLISION');
}

export async function listarLinks(db: DB, userId: string): Promise<PaymentLink[]> {
  return db.select().from(paymentLinks).where(eq(paymentLinks.userId, userId)).orderBy(desc(paymentLinks.createdAt));
}

export async function getLinkById(db: DB, args: { userId: string; id: string }): Promise<PaymentLink | null> {
  const [row] = await db.select().from(paymentLinks)
    .where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId)));
  return row ?? null;
}

export interface AtualizarLinkArgs extends Partial<CriarLinkArgs> { userId: string; id: string; }

export async function atualizarLink(db: DB, args: AtualizarLinkArgs): Promise<PaymentLink> {
  const existing = await getLinkById(db, { userId: args.userId, id: args.id });
  if (!existing) throw new NotFoundError('link não encontrado');
  validateColors(args);
  const merged = { ...existing, ...args } as CriarLinkArgs;
  validatePricing(merged);
  const [row] = await db.update(paymentLinks).set({
    title: args.title?.trim() ?? existing.title,
    description: args.description ?? existing.description,
    priceMode: args.priceMode ?? existing.priceMode,
    productId: args.productId === undefined ? existing.productId : args.productId,
    amountCents: args.amountCents === undefined ? existing.amountCents : args.amountCents,
    minAmountCents: args.minAmountCents === undefined ? existing.minAmountCents : args.minAmountCents,
    maxAmountCents: args.maxAmountCents === undefined ? existing.maxAmountCents : args.maxAmountCents,
    feeMode: args.feeMode ?? existing.feeMode,
    bannerAssetId: args.bannerAssetId === undefined ? existing.bannerAssetId : args.bannerAssetId,
    primaryColor: args.primaryColor ?? existing.primaryColor,
    accentColor: args.accentColor ?? existing.accentColor,
    collectPayerName: args.collectPayerName ?? existing.collectPayerName,
    expiresAt: args.expiresAt === undefined ? existing.expiresAt : args.expiresAt,
    maxUses: args.maxUses === undefined ? existing.maxUses : args.maxUses,
    updatedAt: new Date(),
  }).where(eq(paymentLinks.id, args.id)).returning();
  return row;
}

export async function pausarLink(db: DB, args: { userId: string; id: string }): Promise<void> {
  const res = await db.update(paymentLinks).set({ status: 'paused', updatedAt: new Date() })
    .where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId))).returning({ id: paymentLinks.id });
  if (res.length === 0) throw new NotFoundError('link não encontrado');
}

export async function ativarLink(db: DB, args: { userId: string; id: string }): Promise<void> {
  const res = await db.update(paymentLinks).set({ status: 'active', updatedAt: new Date() })
    .where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId))).returning({ id: paymentLinks.id });
  if (res.length === 0) throw new NotFoundError('link não encontrado');
}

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
  collectPayerName: boolean;
  expired: boolean;
  paused: boolean;
  exhausted: boolean;
}

/** Dados públicos do checkout. NÃO expõe userId nem custo interno. */
export async function getCheckoutView(db: DB, slug: string): Promise<CheckoutView | null> {
  const [l] = await db.select().from(paymentLinks).where(eq(paymentLinks.slug, slug));
  if (!l) return null;
  let amountCents = l.amountCents;
  if (l.priceMode === 'product' && l.productId) {
    const [p] = await db.select({ price: products.priceCents }).from(products).where(eq(products.id, l.productId));
    amountCents = p?.price ?? null;
  }
  return {
    slug: l.slug, title: l.title, description: l.description,
    priceMode: l.priceMode, amountCents, minAmountCents: l.minAmountCents, maxAmountCents: l.maxAmountCents,
    feeMode: l.feeMode, bannerAssetId: l.bannerAssetId,
    primaryColor: l.primaryColor, accentColor: l.accentColor, collectPayerName: l.collectPayerName,
    expired: !!l.expiresAt && l.expiresAt.getTime() <= Date.now(),
    paused: l.status === 'paused',
    exhausted: l.maxUses != null && l.usedCount >= l.maxUses,
  };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/payment-link.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/payment-link.ts src/services/payment-link.test.ts
git commit -m "feat: service payment-link CRUD + view de checkout

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 10: Checkout transacional — criarCheckoutCobranca + status

**Files:**
- Modify: `src/services/payment-link.ts`
- Test: `src/services/payment-link-checkout.test.ts` (novo)

- [ ] **Step 1: Escrever teste falhando**

Criar `src/services/payment-link-checkout.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createMockBspay } from '@/lib/bspay/mock';
import { criarLink, criarCheckoutCobranca, getCheckoutStatus } from './payment-link';
import { criarCupom } from './coupon';
import { cobrancas, linkPayments } from '@/db/schema';

const bspay = createMockBspay();
const POSTBACK = 'https://app.example/api/webhook/bspay';

describe('checkout transacional', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('absorb: comprador paga o valor de face, cobrança criada', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 10000, feeMode: 'absorb' });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'João', postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(10000); // comprador paga 10000
    expect(cob.taxaCents).toBeGreaterThan(0);
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.grossAmountCents).toBe(10000);
  });

  it('pass: comprador paga face > base; líquido ~ base', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 10000, feeMode: 'pass' });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'João', postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBeGreaterThan(10000); // comprador cobre a taxa
    expect(cob.liquidoCents).toBeGreaterThanOrEqual(10000); // vendedor recebe ~ base
  });

  it('cupom aplica desconto e vincula link_payment', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 10000, feeMode: 'absorb' });
    await criarCupom(testDb, { userId: user.id, code: 'OFF10', discountType: 'percent', discountValue: 1000 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', couponCode: 'OFF10', postbackUrl: POSTBACK });
    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.discountCents).toBe(1000);
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(9000); // 10000 - 1000
  });

  it('modo open usa valor do comprador dentro da faixa', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'open', minAmountCents: 1000, maxAmountCents: 5000 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', amountCents: 2500, postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(2500);
  });

  it('rejeita link pausado', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000 });
    await testDb.update((await import('@/db/schema')).paymentLinks).set({ status: 'paused' }).where(eq((await import('@/db/schema')).paymentLinks.id, l.id));
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow();
  });

  it('rejeita link expirado', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000, expiresAt: new Date(Date.now() - 1000) });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow();
  });

  it('rejeita link esgotado (maxUses atingido)', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000, maxUses: 0 });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow();
  });

  it('getCheckoutStatus retorna status da cobrança', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK });
    expect((await getCheckoutStatus(testDb, r.cobrancaId)).status).toBe('pending');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/payment-link-checkout.test.ts`
Expected: FAIL (funções não existem).

- [ ] **Step 3: Implementar — adicionar ao final de `src/services/payment-link.ts`**

Adicionar imports no topo do arquivo (junto aos existentes):

```ts
import type { BspayClient } from '@/lib/bspay/types';
import { cobrancas, linkPayments, users } from '@/db/schema';
import { cashInFace, cashInNet } from '@/domain/fee/fee-engine';
import { DEFAULT_FEE_CONFIG } from '@/domain/fee/fee-config';
import { resolveBasePriceCents } from '@/domain/payment-link';
import { validateCoupon } from '@/services/coupon';
```

Adicionar as funções no final:

```ts
const COBRANCA_TTL_MS = 30 * 60 * 1000;

export interface CriarCheckoutArgs {
  slug: string;
  payerName?: string;
  amountCents?: number;     // só modo open
  couponCode?: string;
  postbackUrl: string;
}

export interface CheckoutResult {
  cobrancaId: string;
  qrCode: string;
  valorExibicaoCents: number; // o que o comprador paga
}

/** Cria a cobrança PIX de um checkout. Transacional: revalida link (status/validade/maxUses),
 *  resolve preço, aplica cupom, calcula taxa por feeMode, insere cobrança + link_payment. */
export async function criarCheckoutCobranca(db: DB, bspay: BspayClient, args: CriarCheckoutArgs): Promise<CheckoutResult> {
  const computed = await db.transaction(async (tx) => {
    const [l] = await tx.select().from(paymentLinks).where(eq(paymentLinks.slug, args.slug));
    if (!l) throw new NotFoundError('link não encontrado');
    if (l.status !== 'active') throw new DomainError('link indisponível', 'LINK_PAUSED');
    if (l.expiresAt && l.expiresAt.getTime() <= Date.now()) throw new DomainError('link expirado', 'LINK_EXPIRED');
    if (l.maxUses != null && l.usedCount >= l.maxUses) throw new DomainError('link esgotado', 'LINK_EXHAUSTED');

    let productPriceCents: number | null = l.amountCents;
    if (l.priceMode === 'product' && l.productId) {
      const [p] = await tx.select({ price: products.priceCents }).from(products).where(eq(products.id, l.productId));
      productPriceCents = p?.price ?? null;
    }
    const baseBefore = resolveBasePriceCents({
      priceMode: l.priceMode,
      amountCents: l.amountCents,
      productPriceCents,
      buyerAmountCents: args.amountCents,
      minAmountCents: l.minAmountCents,
      maxAmountCents: l.maxAmountCents,
    });

    let discountCents = 0;
    let couponId: string | null = null;
    if (args.couponCode && args.couponCode.trim()) {
      const v = await validateCoupon(tx, { userId: l.userId, paymentLinkId: l.id, code: args.couponCode, baseCents: baseBefore });
      discountCents = v.discountCents;
      couponId = v.coupon.id;
    }
    const base = baseBefore - discountCents;
    if (base <= 0) throw new DomainError('valor final inválido', 'INVALID_AMOUNT');

    const result = l.feeMode === 'pass'
      ? cashInNet(base, DEFAULT_FEE_CONFIG.cashIn)
      : cashInFace(base, DEFAULT_FEE_CONFIG.cashIn);

    const [seller] = await tx.select({ name: users.fullName, cpf: users.cpf }).from(users).where(eq(users.id, l.userId));

    const [cob] = await tx.insert(cobrancas).values({
      userId: l.userId,
      valorBaseCents: result.payerPaysCents,
      taxaCents: result.feeCents,
      liquidoCents: result.netCreditCents,
      descricao: l.title,
      status: 'pending',
      expiresAt: new Date(Date.now() + COBRANCA_TTL_MS),
      paymentLinkId: l.id,
    }).returning();

    await tx.insert(linkPayments).values({
      paymentLinkId: l.id, cobrancaId: cob.id, couponId,
      payerName: args.payerName ?? null,
      grossAmountCents: result.payerPaysCents, discountCents,
    });

    return {
      cobrancaId: cob.id,
      payerPaysCents: result.payerPaysCents,
      payerName: args.payerName ?? seller?.name ?? 'Cliente',
      payerDoc: seller?.cpf ?? '',
      externalId: cob.id,
    };
  });

  // QR fora da transação (chamada externa); atualiza a cobrança com o payload
  const qr = await bspay.createQrCode({
    amountCents: computed.payerPaysCents,
    externalId: computed.externalId,
    payer: { name: computed.payerName, document: computed.payerDoc },
  });
  await db.update(cobrancas).set({ bspayRef: qr.bspayRef, qrCode: qr.copyPaste }).where(eq(cobrancas.id, computed.cobrancaId));

  return { cobrancaId: computed.cobrancaId, qrCode: qr.copyPaste, valorExibicaoCents: computed.payerPaysCents };
}

export async function getCheckoutStatus(db: DB, cobrancaId: string): Promise<{ status: string }> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cobrancaId)) return { status: 'not_found' };
  const [c] = await db.select({ status: cobrancas.status }).from(cobrancas).where(eq(cobrancas.id, cobrancaId));
  return { status: c?.status ?? 'not_found' };
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/payment-link-checkout.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/services/payment-link.ts src/services/payment-link-checkout.test.ts
git commit -m "feat: checkout transacional (preco+cupom+taxa, cobranca PIX)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 11: Webhook — bookkeeping de pagamento de link

**Files:**
- Modify: `src/services/cobranca.ts`
- Test: `src/services/cobranca-link.test.ts` (novo)

- [ ] **Step 1: Escrever teste falhando**

Criar `src/services/cobranca-link.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createMockBspay } from '@/lib/bspay/mock';
import { criarLink, criarCheckoutCobranca } from './payment-link';
import { criarCupom } from './coupon';
import { processCobrancaWebhook } from './cobranca';
import { paymentLinks, coupons, linkPayments } from '@/db/schema';

const bspay = createMockBspay();
const POSTBACK = 'https://app.example/api/webhook/bspay';

describe('webhook: bookkeeping de link', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('pagamento marca link_payment pago, incrementa usedCount e redeemedCount', async () => {
    const { user } = await createUser({ saldo: 0 });
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 10000 });
    await criarCupom(testDb, { userId: user.id, code: 'C1', discountType: 'fixed', discountValue: 500 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', couponCode: 'C1', postbackUrl: POSTBACK });

    await processCobrancaWebhook(testDb, { providerEventId: 'evt-1', externalId: r.cobrancaId, status: 'confirmed', contraparte: 'J' });

    const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.cobrancaId, r.cobrancaId));
    expect(lp.status).toBe('paid');
    const [link] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, l.id));
    expect(link.usedCount).toBe(1);
    const [c] = await testDb.select().from(coupons).where(eq(coupons.userId, user.id));
    expect(c.redeemedCount).toBe(1);
  });

  it('reentrega não duplica contadores (idempotente)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 10000 });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK });
    await processCobrancaWebhook(testDb, { providerEventId: 'evt-2', externalId: r.cobrancaId, status: 'confirmed' });
    await processCobrancaWebhook(testDb, { providerEventId: 'evt-2', externalId: r.cobrancaId, status: 'confirmed' });
    const [link] = await testDb.select().from(paymentLinks).where(eq(paymentLinks.id, l.id));
    expect(link.usedCount).toBe(1);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run src/services/cobranca-link.test.ts`
Expected: FAIL (usedCount fica 0).

- [ ] **Step 3: Implementar — estender `processCobrancaWebhook`**

Em `src/services/cobranca.ts`:

Adicionar import no topo (junto aos de schema):
```ts
import { paymentLinks, coupons, linkPayments } from '@/db/schema';
```
E `sql` do drizzle:
```ts
import { eq, and, sql } from 'drizzle-orm';
```
(ajustar a linha de import existente `import { eq, and } from 'drizzle-orm';`).

Dentro de `processCobrancaWebhook`, logo após o bloco que faz `tx.update(cobrancas).set({ status: 'paid', ... })`, adicionar:

```ts
    // bookkeeping de link de pagamento (se a cobrança veio de um checkout)
    const [lp] = await tx.select().from(linkPayments).where(eq(linkPayments.cobrancaId, cob.id));
    if (lp && lp.status === 'pending') {
      await tx.update(linkPayments).set({ status: 'paid' }).where(eq(linkPayments.id, lp.id));
      await tx.update(paymentLinks)
        .set({ usedCount: sql`${paymentLinks.usedCount} + 1` })
        .where(eq(paymentLinks.id, lp.paymentLinkId));
      if (lp.couponId) {
        await tx.update(coupons)
          .set({ redeemedCount: sql`${coupons.redeemedCount} + 1` })
          .where(eq(coupons.id, lp.couponId));
      }
    }
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/services/cobranca-link.test.ts`
Expected: PASS.

- [ ] **Step 5: Rodar a suíte de cobrança pra garantir não-regressão**

Run: `npx vitest run src/services/cobranca.test.ts src/routes/api/webhook/bspay.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/services/cobranca.ts src/services/cobranca-link.test.ts
git commit -m "feat: webhook credita link (marca pago, incrementa usos e cupom)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 12: Server fns — produtos, cupons, asset

**Files:**
- Create: `src/lib/api/product.functions.ts`, `src/lib/api/coupon.functions.ts`, `src/lib/api/link-asset.functions.ts`

- [ ] **Step 1: Criar product.functions.ts**

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const listarProdutosFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarProdutos } = await import('@/services/product');
    return listarProdutos(getDb(), context.userId);
  });

export const criarProdutoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(500).optional(),
    priceCents: z.number().int().positive(),
    imageAssetId: z.string().uuid().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarProduto } = await import('@/services/product');
    return criarProduto(getDb(), { userId: context.userId, ...data });
  });

export const atualizarProdutoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    id: z.string().uuid(),
    name: z.string().min(1).max(120).optional(),
    description: z.string().max(500).optional(),
    priceCents: z.number().int().positive().optional(),
    imageAssetId: z.string().uuid().nullable().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { atualizarProduto } = await import('@/services/product');
    return atualizarProduto(getDb(), { userId: context.userId, ...data });
  });

export const arquivarProdutoFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { arquivarProduto } = await import('@/services/product');
    await arquivarProduto(getDb(), { userId: context.userId, id: data.id });
    return { ok: true as const };
  });
```

- [ ] **Step 2: Criar coupon.functions.ts**

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const listarCuponsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarCupons } = await import('@/services/coupon');
    return listarCupons(getDb(), context.userId);
  });

export const criarCupomFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    code: z.string().min(1).max(40),
    discountType: z.enum(['percent', 'fixed']),
    discountValue: z.number().int().positive(),
    paymentLinkId: z.string().uuid().nullable().optional(),
    maxRedemptions: z.number().int().nonnegative().nullable().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarCupom } = await import('@/services/coupon');
    return criarCupom(getDb(), {
      userId: context.userId,
      code: data.code,
      discountType: data.discountType,
      discountValue: data.discountValue,
      paymentLinkId: data.paymentLinkId ?? null,
      maxRedemptions: data.maxRedemptions ?? null,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
    });
  });

export const excluirCupomFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { excluirCupom } = await import('@/services/coupon');
    await excluirCupom(getDb(), { userId: context.userId, id: data.id });
    return { ok: true as const };
  });
```

- [ ] **Step 3: Criar link-asset.functions.ts**

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const uploadAssetFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    mime: z.enum(['image/png', 'image/jpeg', 'image/webp']),
    dataBase64: z.string().min(1).max(1_500_000), // ~1MB em base64
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { uploadAsset } = await import('@/services/link-asset');
    const bytes = Buffer.from(data.dataBase64, 'base64');
    const { id } = await uploadAsset(getDb(), { userId: context.userId, mime: data.mime, bytes });
    return { id, url: `/api/link-asset/${id}` };
  });
```

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit 2>&1 | grep -E "functions" | head`
Expected: sem erros nos arquivos novos.

- [ ] **Step 5: Commit**

```bash
git add src/lib/api/product.functions.ts src/lib/api/coupon.functions.ts src/lib/api/link-asset.functions.ts
git commit -m "feat: server fns de produtos, cupons e upload de asset

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 13: Server fns — payment-link (vendedor + público) e rota de asset

**Files:**
- Create: `src/lib/api/payment-link.functions.ts`, `src/routes/api/link-asset.$id.ts`

- [ ] **Step 1: Criar payment-link.functions.ts**

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

const baseLinkInput = {
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  priceMode: z.enum(['fixed', 'open', 'product']),
  productId: z.string().uuid().nullable().optional(),
  amountCents: z.number().int().positive().nullable().optional(),
  minAmountCents: z.number().int().positive().nullable().optional(),
  maxAmountCents: z.number().int().positive().nullable().optional(),
  feeMode: z.enum(['absorb', 'pass']).optional(),
  bannerAssetId: z.string().uuid().nullable().optional(),
  primaryColor: z.string().optional(),
  accentColor: z.string().optional(),
  collectPayerName: z.boolean().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  maxUses: z.number().int().nonnegative().nullable().optional(),
};

export const listarLinksFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarLinks } = await import('@/services/payment-link');
    return listarLinks(getDb(), context.userId);
  });

export const getLinkFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getLinkById } = await import('@/services/payment-link');
    return getLinkById(getDb(), { userId: context.userId, id: data.id });
  });

export const criarLinkFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object(baseLinkInput))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarLink } = await import('@/services/payment-link');
    return criarLink(getDb(), {
      userId: context.userId, ...data,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
    });
  });

export const atualizarLinkFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid(), ...baseLinkInput }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { atualizarLink } = await import('@/services/payment-link');
    return atualizarLink(getDb(), {
      userId: context.userId, ...data,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : data.expiresAt === null ? null : undefined,
    });
  });

export const pausarLinkFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { pausarLink } = await import('@/services/payment-link');
    await pausarLink(getDb(), { userId: context.userId, id: data.id });
    return { ok: true as const };
  });

export const ativarLinkFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { ativarLink } = await import('@/services/payment-link');
    await ativarLink(getDb(), { userId: context.userId, id: data.id });
    return { ok: true as const };
  });

// ---- Público (sem auth) ----

export const getCheckoutFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ slug: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCheckoutView } = await import('@/services/payment-link');
    return getCheckoutView(getDb(), data.slug);
  });

export const criarCheckoutCobrancaFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({
    slug: z.string().min(1).max(64),
    payerName: z.string().max(120).optional(),
    amountCents: z.number().int().positive().optional(),
    couponCode: z.string().max(40).optional(),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { bspay } = await import('@/lib/bspay/instance');
    const { criarCheckoutCobranca } = await import('@/services/payment-link');
    const { centsToReais } = await import('@/adapters/money');
    const r = await criarCheckoutCobranca(getDb(), bspay, {
      slug: data.slug, payerName: data.payerName, amountCents: data.amountCents, couponCode: data.couponCode,
      postbackUrl: `${process.env.APP_URL}/api/webhook/bspay`,
    });
    return { cobrancaId: r.cobrancaId, qrCode: r.qrCode, valorExibicao: centsToReais(r.valorExibicaoCents) };
  });

export const getCheckoutStatusFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ cobrancaId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCheckoutStatus } = await import('@/services/payment-link');
    return getCheckoutStatus(getDb(), data.cobrancaId);
  });
```

- [ ] **Step 2: Criar rota de asset `src/routes/api/link-asset.$id.ts`**

```ts
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

export const Route = createFileRoute('/api/link-asset/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { getDb } = await import('@/lib/server/db.server');
        const { getAsset } = await import('@/services/link-asset');
        const asset = await getAsset(getDb(), params.id);
        if (!asset) return new Response('not found', { status: 404 });
        return new Response(new Uint8Array(asset.data), {
          status: 200,
          headers: {
            'Content-Type': asset.mime,
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      },
    },
  },
});
```

- [ ] **Step 3: Typecheck + gerar route tree**

Run: `npx tsc --noEmit 2>&1 | grep -E "payment-link.functions|link-asset" | head`
Expected: sem erros. (A route tree é regenerada no `vite build`/dev.)

- [ ] **Step 4: Commit**

```bash
git add src/lib/api/payment-link.functions.ts src/routes/api/link-asset.\$id.ts
git commit -m "feat: server fns de payment-link (vendedor+publico) e rota de asset

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 14: UI — lista de links (substitui mock)

**Files:**
- Rewrite: `src/routes/app.links.tsx`

- [ ] **Step 1: Reescrever a página de lista**

Substituir todo o conteúdo de `src/routes/app.links.tsx`:

```tsx
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2, Plus, Copy, Check, CheckCircle2, PauseCircle, PlayCircle, CreditCard, Wallet, Search } from "lucide-react";
import { listarLinksFn, pausarLinkFn, ativarLinkFn } from "@/lib/api/payment-link.functions";
import { centsToReais } from "@/adapters/money";

export const Route = createFileRoute("/app/links")({
  head: () => ({ meta: [{ title: "Link de pagamento — UltraPay" }] }),
  component: LinksPage,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

function LinksPage() {
  const qc = useQueryClient();
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const { data: links = [], isLoading } = useQuery({ queryKey: ["payment-links"], queryFn: () => listarLinksFn() });

  const pausar = useMutation({ mutationFn: (id: string) => pausarLinkFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["payment-links"] }) });
  const ativar = useMutation({ mutationFn: (id: string) => ativarLinkFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["payment-links"] }) });

  const filtered = links.filter((l) => l.title.toLowerCase().includes(query.toLowerCase()));
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const copy = (slug: string) => {
    navigator.clipboard?.writeText(`${origin}/pay/${slug}`);
    setCopied(slug);
    setTimeout(() => setCopied(null), 1500);
  };

  const stats = [
    { label: "Total de links", value: String(links.length), icon: Link2 },
    { label: "Ativos", value: String(links.filter((l) => l.status === "active").length), icon: CheckCircle2 },
    { label: "Pagamentos", value: String(links.reduce((s, l) => s + l.usedCount, 0)), icon: CreditCard },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Crie links PIX com checkout personalizado.</p>
        <Link to="/app/links/novo" className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft">
          <Plus className="h-4 w-4" /> Novo link
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center gap-2 text-muted-foreground"><s.icon className="h-4 w-4" /><span className="text-xs">{s.label}</span></div>
            <p className="mt-1 text-2xl font-bold text-foreground">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar link..." className="w-full rounded-xl border border-border bg-background py-2.5 pl-10 pr-3 text-sm" />
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : filtered.length === 0 ? (
        <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
          <Link2 className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Nenhum link ainda. Crie o primeiro.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold text-foreground">{l.title}</p>
                  <span className={l.status === "active" ? "rounded-full bg-ultra-mint/15 px-2 py-0.5 text-[11px] font-medium text-emerald-600" : "rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"}>
                    {l.status === "active" ? "Ativo" : "Pausado"}
                  </span>
                </div>
                <p className="truncate text-xs text-muted-foreground">{origin}/pay/{l.slug}</p>
                <p className="mt-1 text-xs text-muted-foreground">{l.usedCount} pagamento(s){l.amountCents ? ` · ${brl(l.amountCents)}` : ""}</p>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => copy(l.slug)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Copiar link">
                  {copied === l.slug ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                </button>
                {l.status === "active" ? (
                  <button onClick={() => pausar.mutate(l.id)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Pausar"><PauseCircle className="h-4 w-4" /></button>
                ) : (
                  <button onClick={() => ativar.mutate(l.id)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted" title="Ativar"><PlayCircle className="h-4 w-4" /></button>
                )}
                <Link to="/app/links/$linkId" params={{ linkId: l.id }} className="rounded-lg px-3 py-2 text-sm font-medium text-ultra-blue hover:bg-muted">Editar</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verificar que compila (dev server ou typecheck)**

Run: `npx tsc --noEmit 2>&1 | grep "app.links.tsx" | head`
Expected: sem erros.

- [ ] **Step 3: Commit**

```bash
git add src/routes/app.links.tsx
git commit -m "feat: lista real de links de pagamento (remove mock em breve)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 15: UI — editor de link (criar/editar) com preview e abas

**Files:**
- Create: `src/routes/app.links.novo.tsx`, `src/routes/app.links.$linkId.tsx`
- Create: `src/components/app/LinkEditor.tsx`

- [ ] **Step 1: Criar o componente de editor reutilizável**

Criar `src/components/app/LinkEditor.tsx`. O editor recebe valores iniciais e um modo (novo/editar), com abas Preço / Aparência / Regras / Cupons e um painel de preview ao vivo do checkout. Implementação completa:

```tsx
import { useState, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Upload, Loader2 } from "lucide-react";
import { criarLinkFn, atualizarLinkFn } from "@/lib/api/payment-link.functions";
import { listarProdutosFn } from "@/lib/api/product.functions";
import { listarCuponsFn, criarCupomFn, excluirCupomFn } from "@/lib/api/coupon.functions";
import { uploadAssetFn } from "@/lib/api/link-asset.functions";

type PriceMode = "fixed" | "open" | "product";
type FeeMode = "absorb" | "pass";

export interface LinkEditorInitial {
  id?: string;
  title?: string;
  description?: string;
  priceMode?: PriceMode;
  productId?: string | null;
  amountReais?: string;
  minReais?: string;
  maxReais?: string;
  feeMode?: FeeMode;
  bannerAssetId?: string | null;
  primaryColor?: string;
  accentColor?: string;
  collectPayerName?: boolean;
  expiresAt?: string; // yyyy-mm-dd
  maxUses?: string;
}

const reaisToCents = (s: string) => Math.round(parseFloat(s.replace(",", ".")) * 100);

export function LinkEditor({ initial, mode }: { initial: LinkEditorInitial; mode: "novo" | "editar" }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"preco" | "aparencia" | "regras" | "cupons">("preco");
  const [title, setTitle] = useState(initial.title ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [priceMode, setPriceMode] = useState<PriceMode>(initial.priceMode ?? "fixed");
  const [productId, setProductId] = useState(initial.productId ?? "");
  const [amount, setAmount] = useState(initial.amountReais ?? "");
  const [min, setMin] = useState(initial.minReais ?? "");
  const [max, setMax] = useState(initial.maxReais ?? "");
  const [feeMode, setFeeMode] = useState<FeeMode>(initial.feeMode ?? "absorb");
  const [bannerAssetId, setBannerAssetId] = useState<string | null>(initial.bannerAssetId ?? null);
  const [primaryColor, setPrimaryColor] = useState(initial.primaryColor ?? "#10b981");
  const [accentColor, setAccentColor] = useState(initial.accentColor ?? "#0ea5e9");
  const [collectPayerName, setCollectPayerName] = useState(initial.collectPayerName ?? true);
  const [expiresAt, setExpiresAt] = useState(initial.expiresAt ?? "");
  const [maxUses, setMaxUses] = useState(initial.maxUses ?? "");
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: produtos = [] } = useQuery({ queryKey: ["produtos"], queryFn: () => listarProdutosFn() });

  const buildPayload = () => ({
    title,
    description: description || undefined,
    priceMode,
    productId: priceMode === "product" ? productId || null : null,
    amountCents: priceMode === "fixed" && amount ? reaisToCents(amount) : null,
    minAmountCents: priceMode === "open" && min ? reaisToCents(min) : null,
    maxAmountCents: priceMode === "open" && max ? reaisToCents(max) : null,
    feeMode,
    bannerAssetId,
    primaryColor,
    accentColor,
    collectPayerName,
    expiresAt: expiresAt ? new Date(expiresAt + "T23:59:59").toISOString() : null,
    maxUses: maxUses ? parseInt(maxUses, 10) : null,
  });

  const salvar = useMutation({
    mutationFn: async () => {
      const payload = buildPayload();
      if (mode === "novo") return criarLinkFn({ data: payload });
      return atualizarLinkFn({ data: { id: initial.id!, ...payload } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-links"] });
      toast.success(mode === "novo" ? "Link criado!" : "Link atualizado!");
      navigate({ to: "/app/links" });
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Não foi possível salvar"),
  });

  const handleFile = async (file: File) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { toast.error("Use PNG, JPEG ou WebP"); return; }
    if (file.size > 1_048_576) { toast.error("Imagem acima de 1 MB"); return; }
    setUploading(true);
    try {
      const dataBase64 = await new Promise<string>((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res((fr.result as string).split(",")[1]);
        fr.onerror = rej;
        fr.readAsDataURL(file);
      });
      const r = await uploadAssetFn({ data: { mime: file.type as "image/png", dataBase64 } });
      setBannerAssetId(r.id);
      toast.success("Banner enviado");
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Falha no upload");
    } finally {
      setUploading(false);
    }
  };

  const tabBtn = (id: typeof tab, label: string) => (
    <button onClick={() => setTab(id)} className={tab === id ? "rounded-lg bg-gradient-brand px-3 py-1.5 text-sm font-medium text-primary-foreground" : "rounded-lg px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted"}>{label}</button>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-5">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título do link (ex.: Consultoria 1h)" className="w-full rounded-xl border border-border bg-background px-4 py-3 text-lg font-semibold" />
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descrição (opcional)" rows={2} className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />

        <div className="flex flex-wrap gap-1 rounded-xl border border-border p-1">
          {tabBtn("preco", "Preço")}{tabBtn("aparencia", "Aparência")}{tabBtn("regras", "Regras")}{tabBtn("cupons", "Cupons")}
        </div>

        {tab === "preco" && (
          <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap gap-2">
              {(["fixed", "open", "product"] as PriceMode[]).map((m) => (
                <button key={m} onClick={() => setPriceMode(m)} className={priceMode === m ? "rounded-lg border-2 border-primary px-3 py-2 text-sm font-medium" : "rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground"}>
                  {m === "fixed" ? "Valor fixo" : m === "open" ? "Cliente escolhe" : "Produto"}
                </button>
              ))}
            </div>
            {priceMode === "fixed" && (
              <label className="block text-sm">Valor (R$)<input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5" /></label>
            )}
            {priceMode === "open" && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm">Mínimo (R$)<input value={min} onChange={(e) => setMin(e.target.value)} inputMode="decimal" placeholder="0,00" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5" /></label>
                <label className="block text-sm">Máximo (R$)<input value={max} onChange={(e) => setMax(e.target.value)} inputMode="decimal" placeholder="0,00" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5" /></label>
              </div>
            )}
            {priceMode === "product" && (
              <label className="block text-sm">Produto<select value={productId} onChange={(e) => setProductId(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5">
                <option value="">Selecione...</option>
                {produtos.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></label>
            )}
            <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm">
              <input type="checkbox" checked={feeMode === "pass"} onChange={(e) => setFeeMode(e.target.checked ? "pass" : "absorb")} />
              <span><b>Repassar taxa ao cliente.</b> Ligado: o cliente paga a taxa por cima e você recebe o valor cheio. Desligado: a taxa sai do que você recebe.</span>
            </label>
          </div>
        )}

        {tab === "aparencia" && (
          <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
            <div>
              <p className="text-sm font-medium">Banner do checkout</p>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} />
              <button onClick={() => fileRef.current?.click()} disabled={uploading} className="mt-2 inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {bannerAssetId ? "Trocar banner" : "Enviar banner"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <label className="block text-sm">Cor primária<input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-border" /></label>
              <label className="block text-sm">Cor de destaque<input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-border" /></label>
            </div>
          </div>
        )}

        {tab === "regras" && (
          <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
            <label className="block text-sm">Validade (opcional)<input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5" /></label>
            <label className="block text-sm">Limite de pagamentos (opcional)<input value={maxUses} onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="ilimitado" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5" /></label>
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={collectPayerName} onChange={(e) => setCollectPayerName(e.target.checked)} /> Pedir o nome do cliente no checkout</label>
          </div>
        )}

        {tab === "cupons" && <CuponsTab linkId={initial.id} />}

        <button onClick={() => salvar.mutate()} disabled={salvar.isPending} className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft disabled:opacity-60">
          {salvar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} {mode === "novo" ? "Criar link" : "Salvar alterações"}
        </button>
      </div>

      {/* Preview ao vivo */}
      <div className="lg:sticky lg:top-20 h-fit">
        <p className="mb-2 text-xs font-medium text-muted-foreground">Pré-visualização do checkout</p>
        <div className="overflow-hidden rounded-2xl border border-border shadow-elevated">
          <div className="h-24" style={{ background: bannerAssetId ? `center/cover url(/api/link-asset/${bannerAssetId})` : `linear-gradient(135deg, ${primaryColor}, ${accentColor})` }} />
          <div className="space-y-3 p-5">
            <p className="text-lg font-bold text-foreground">{title || "Título do link"}</p>
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
            <p className="text-2xl font-bold" style={{ color: primaryColor }}>
              {priceMode === "fixed" && amount ? `R$ ${amount}` : priceMode === "open" ? "Você escolhe" : "—"}
            </p>
            <button className="w-full rounded-xl py-3 text-sm font-semibold text-white" style={{ background: primaryColor }}>Pagar com PIX</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CuponsTab({ linkId }: { linkId?: string }) {
  const qc = useQueryClient();
  const { data: cupons = [] } = useQuery({ queryKey: ["cupons"], queryFn: () => listarCuponsFn() });
  const [code, setCode] = useState("");
  const [type, setType] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState("");

  const criar = useMutation({
    mutationFn: () => criarCupomFn({ data: { code, discountType: type, discountValue: type === "percent" ? Math.round(parseFloat(value) * 100) : Math.round(parseFloat(value.replace(",", ".")) * 100), paymentLinkId: linkId ?? null } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cupons"] }); setCode(""); setValue(""); toast.success("Cupom criado"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar cupom"),
  });
  const excluir = useMutation({ mutationFn: (id: string) => excluirCupomFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["cupons"] }) });

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="CÓDIGO" className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
        <select value={type} onChange={(e) => setType(e.target.value as "percent")} className="rounded-xl border border-border bg-background px-3 py-2 text-sm"><option value="percent">%</option><option value="fixed">R$</option></select>
        <input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" placeholder={type === "percent" ? "10" : "5,00"} className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
        <button onClick={() => criar.mutate()} disabled={!code || !value || criar.isPending} className="rounded-xl bg-gradient-brand px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">Adicionar</button>
      </div>
      <ul className="space-y-2">
        {cupons.map((c) => (
          <li key={c.id} className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm">
            <span><b>{c.code}</b> — {c.discountType === "percent" ? `${c.discountValue / 100}%` : `R$ ${(c.discountValue / 100).toFixed(2)}`} {c.redeemedCount > 0 && <span className="text-muted-foreground">· {c.redeemedCount} uso(s)</span>}</span>
            <button onClick={() => excluir.mutate(c.id)} className="text-destructive hover:underline">Excluir</button>
          </li>
        ))}
        {cupons.length === 0 && <li className="text-sm text-muted-foreground">Nenhum cupom ainda.</li>}
      </ul>
    </div>
  );
}
```

- [ ] **Step 2: Criar rota `app.links.novo.tsx`**

```tsx
import { createFileRoute } from "@tanstack/react-router";
import { LinkEditor } from "@/components/app/LinkEditor";

export const Route = createFileRoute("/app/links/novo")({
  head: () => ({ meta: [{ title: "Novo link — UltraPay" }] }),
  component: () => <LinkEditor mode="novo" initial={{}} />,
});
```

- [ ] **Step 3: Criar rota `app.links.$linkId.tsx`**

```tsx
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LinkEditor } from "@/components/app/LinkEditor";
import { getLinkFn } from "@/lib/api/payment-link.functions";
import { centsToReais } from "@/adapters/money";

export const Route = createFileRoute("/app/links/$linkId")({
  head: () => ({ meta: [{ title: "Editar link — UltraPay" }] }),
  component: EditarLink,
});

function EditarLink() {
  const { linkId } = Route.useParams();
  const { data: link, isLoading } = useQuery({ queryKey: ["payment-link", linkId], queryFn: () => getLinkFn({ data: { id: linkId } }) });
  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando...</p>;
  if (!link) return <p className="text-sm text-muted-foreground">Link não encontrado.</p>;
  return (
    <LinkEditor
      mode="editar"
      initial={{
        id: link.id,
        title: link.title,
        description: link.description ?? "",
        priceMode: link.priceMode,
        productId: link.productId,
        amountReais: link.amountCents ? String(centsToReais(link.amountCents)) : "",
        minReais: link.minAmountCents ? String(centsToReais(link.minAmountCents)) : "",
        maxReais: link.maxAmountCents ? String(centsToReais(link.maxAmountCents)) : "",
        feeMode: link.feeMode,
        bannerAssetId: link.bannerAssetId,
        primaryColor: link.primaryColor,
        accentColor: link.accentColor,
        collectPayerName: link.collectPayerName,
        expiresAt: link.expiresAt ? new Date(link.expiresAt).toISOString().slice(0, 10) : "",
        maxUses: link.maxUses != null ? String(link.maxUses) : "",
      }}
    />
  );
}
```

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit 2>&1 | grep -E "LinkEditor|app.links" | head`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/components/app/LinkEditor.tsx src/routes/app.links.novo.tsx src/routes/app.links.\$linkId.tsx
git commit -m "feat: editor de link com abas, upload de banner, cores, cupons e preview

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 16: UI — página de produtos + item no menu

**Files:**
- Create: `src/routes/app.produtos.tsx`
- Modify: `src/components/app/AppShell.tsx`

- [ ] **Step 1: Criar `app.produtos.tsx`**

```tsx
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { listarProdutosFn, criarProdutoFn, arquivarProdutoFn } from "@/lib/api/product.functions";
import { centsToReais } from "@/adapters/money";

export const Route = createFileRoute("/app/produtos")({
  head: () => ({ meta: [{ title: "Produtos — UltraPay" }] }),
  component: ProdutosPage,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

function ProdutosPage() {
  const qc = useQueryClient();
  const { data: produtos = [], isLoading } = useQuery({ queryKey: ["produtos"], queryFn: () => listarProdutosFn() });
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");

  const criar = useMutation({
    mutationFn: () => criarProdutoFn({ data: { name, description: description || undefined, priceCents: Math.round(parseFloat(price.replace(",", ".")) * 100) } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["produtos"] }); setName(""); setPrice(""); setDescription(""); toast.success("Produto criado"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar"),
  });
  const arquivar = useMutation({ mutationFn: (id: string) => arquivarProdutoFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["produtos"] }) });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><Plus className="h-4 w-4" /> Novo produto</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_140px_auto]">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome do produto" className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
          <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="Preço (R$)" className="rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
          <button onClick={() => criar.mutate()} disabled={!name || !price || criar.isPending} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {criar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Adicionar
          </button>
        </div>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Descrição (opcional)" rows={2} className="mt-3 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : produtos.length === 0 ? (
        <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-border py-16 text-center">
          <Package className="h-10 w-10 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Nenhum produto ainda.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {produtos.map((p) => (
            <li key={p.id} className="flex items-center justify-between rounded-2xl border border-border bg-card p-4">
              <div><p className="font-semibold text-foreground">{p.name}</p>{p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}</div>
              <div className="flex items-center gap-3">
                <span className="font-semibold text-foreground">{brl(p.priceCents)}</span>
                <button onClick={() => arquivar.mutate(p.id)} className="grid h-9 w-9 place-items-center rounded-lg text-destructive hover:bg-muted" title="Excluir"><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Adicionar "Produtos" ao menu**

Em `src/components/app/AppShell.tsx`:
- Importar o ícone `Package` na lista de imports do `lucide-react` (adicionar `Package,`).
- No array `NAV`, adicionar após a linha do `/app/links`:
```tsx
  { to: "/app/produtos", label: "Produtos", icon: Package },
```
- No objeto `PAGE_TITLES`, adicionar:
```tsx
  "/app/produtos": "Produtos",
```
- No filtro do menu mobile "Mais" (`NAV.filter((n) => [...].includes(n.to))`), adicionar `"/app/produtos"` à lista de paths.

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit 2>&1 | grep -E "produtos|AppShell" | head`
Expected: sem erros.

- [ ] **Step 4: Commit**

```bash
git add src/routes/app.produtos.tsx src/components/app/AppShell.tsx
git commit -m "feat: pagina de produtos + item no menu lateral

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 17: UI — checkout público `/pay/$slug`

**Files:**
- Create: `src/routes/pay.$slug.tsx`

- [ ] **Step 1: Criar a página de checkout**

Criar `src/routes/pay.$slug.tsx`:

```tsx
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Loader2, Copy, Check, CheckCircle2, ShieldCheck } from "lucide-react";
import { getCheckoutFn, criarCheckoutCobrancaFn, getCheckoutStatusFn } from "@/lib/api/payment-link.functions";

export const Route = createFileRoute("/pay/$slug")({
  head: () => ({ meta: [{ title: "Pagamento — UltraPay" }] }),
  component: CheckoutPage,
});

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);

function CheckoutPage() {
  const { slug } = Route.useParams();
  const { data: view, isLoading } = useQuery({ queryKey: ["checkout", slug], queryFn: () => getCheckoutFn({ data: { slug } }) });

  const [payerName, setPayerName] = useState("");
  const [amount, setAmount] = useState("");
  const [coupon, setCoupon] = useState("");
  const [result, setResult] = useState<{ cobrancaId: string; qrCode: string; valor: number } | null>(null);
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);

  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      payerName: payerName || undefined,
      amountCents: view?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined,
      couponCode: coupon || undefined,
    } }),
    onSuccess: (r) => { setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao }); pollStatus(r.cobrancaId); },
  });

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  if (isLoading) return <div className="grid min-h-dvh place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!view) return <Centered title="Link não encontrado" subtitle="Verifique o endereço e tente novamente." />;
  if (view.paused) return <Centered title="Pagamento indisponível" subtitle="Este link está pausado no momento." />;
  if (view.expired) return <Centered title="Link expirado" subtitle="Este link de pagamento não está mais ativo." />;
  if (view.exhausted) return <Centered title="Limite atingido" subtitle="Este link já atingiu o número máximo de pagamentos." />;

  const primary = view.primaryColor;
  const banner = view.bannerAssetId
    ? `center/cover url(/api/link-asset/${view.bannerAssetId})`
    : `linear-gradient(135deg, ${view.primaryColor}, ${view.accentColor})`;

  return (
    <div className="min-h-dvh bg-muted/30 py-8">
      <div className="mx-auto max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-elevated">
        <div className="h-28" style={{ background: banner }} />
        <div className="space-y-5 p-6">
          <div>
            <h1 className="text-xl font-bold text-foreground">{view.title}</h1>
            {view.description && <p className="mt-1 text-sm text-muted-foreground">{view.description}</p>}
          </div>

          {paid ? (
            <div className="grid place-items-center gap-3 py-8 text-center">
              <CheckCircle2 className="h-14 w-14" style={{ color: primary }} />
              <p className="text-lg font-bold text-foreground">Pagamento confirmado!</p>
              <p className="text-sm text-muted-foreground">Obrigado. Você já pode fechar esta página.</p>
            </div>
          ) : result ? (
            <div className="space-y-4">
              <p className="text-center text-sm text-muted-foreground">Escaneie o QR ou copie o código PIX</p>
              <div className="rounded-2xl border border-border bg-background p-4">
                <p className="break-all font-mono text-xs text-foreground">{result.qrCode}</p>
              </div>
              <button onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white" style={{ background: primary }}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiado!" : "Copiar código PIX"}
              </button>
              <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento ({brl(result.valor)})</p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-3xl font-bold" style={{ color: primary }}>
                {view.priceMode === "fixed" && view.amountCents ? brl(view.amountCents / 100) : view.priceMode === "open" ? "Você escolhe" : view.amountCents ? brl(view.amountCents / 100) : ""}
              </p>
              {view.priceMode === "open" && (
                <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="Valor (R$)" className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
              )}
              {view.collectPayerName && (
                <input value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="Seu nome" className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
              )}
              <input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Cupom de desconto (opcional)" className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
              {view.feeMode === "pass" && <p className="text-xs text-muted-foreground">A taxa de processamento será somada ao valor.</p>}
              {criar.isError && <p className="text-sm text-destructive">{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}
              <button onClick={() => criar.mutate()} disabled={criar.isPending || (view.collectPayerName && !payerName) || (view.priceMode === "open" && !amount)} className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold text-white disabled:opacity-60" style={{ background: primary }}>
                {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Pagar com PIX"}
              </button>
            </div>
          )}

          <p className="flex items-center justify-center gap-1.5 pt-2 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5" /> Pagamento seguro via UltraPay
          </p>
        </div>
      </div>
    </div>
  );
}

function Centered({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-muted/30 px-4">
      <div className="max-w-sm rounded-3xl border border-border bg-card p-8 text-center shadow-elevated">
        <h1 className="text-lg font-bold text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit 2>&1 | grep "pay.\$slug" | head`
Expected: sem erros.

- [ ] **Step 3: Commit**

```bash
git add src/routes/pay.\$slug.tsx
git commit -m "feat: checkout publico /pay/:slug (QR PIX, cupom, branding, polling)

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
```

---

## Task 18: Verificação final — suíte completa + build + deploy

**Files:** nenhum novo.

- [ ] **Step 1: Rodar toda a suíte**

Run: `npm test -- --run`
Expected: todos os testes passam (os ~253 anteriores + os novos de domínio/serviços/webhook).

- [ ] **Step 2: Build de produção local**

Run: `npx vite build 2>&1 | grep -E "Error|error|built in" | grep -v "use client" | tail -5`
Expected: `✓ built in ...` sem erros. (Confirma que as novas rotas entram na route tree e o bundle compila.)

- [ ] **Step 3: Aplicar migrations no Neon (produção)**

Run:
```bash
DATABASE_URL="<NEON_URL do .env de produção / mesma usada no deploy>" npx drizzle-kit migrate
```
Expected: `migrations applied successfully!` (cria as novas tabelas no Neon).

- [ ] **Step 4: Deploy**

Run: `vercel --prod 2>&1 | tail -5`
Expected: deployment `READY`.

- [ ] **Step 5: Commit final (caso haja ajustes pendentes) e encerrar**

```bash
git add -A && git commit -m "chore: ajustes finais do sistema de link de pagamento

Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>" || echo "nada a commitar"
```

---

## Notas de segurança verificadas no plano

- Todo cálculo de preço/taxa/desconto: `src/domain/*` + `src/services/payment-link.ts` (server). ✅
- `userId` sempre de `context.userId` nas server fns de vendedor; nunca do input. ✅
- Checkout público: `getCheckoutView` não retorna `userId` nem custo interno; status só `{status}`; `cobrancaId`/`slug` inadivinháveis. ✅
- Upload: whitelist png/jpeg/webp, ≤1MB, dono; servido com `nosniff` + cache imutável; sem SVG. ✅
- Cupom/validade/maxUses revalidados atomicamente dentro da transação do checkout; contadores incrementados via `sql` no webhook (idempotente). ✅
