# Arquitetura Product/Offer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Desacoplar Produto de Preço — introduzir tabela `offers` (1 Produto : N Ofertas), remover `priceCents` de `products`, repontuar `payment_links` para usar `offerId`/`priceMode: 'offer'` em vez de `productId`/`priceMode: 'product'`, migrar dados existentes sem perda, e atualizar a UI de gerenciamento de produtos para o novo fluxo (criar produto sem preço → Offer "Padrão" pendente → preencher preço → gerar link).

**Architecture:** `offers` é nova tabela (`product_id` FK, `price_cents` nullable, `is_active`, `billing_type` reservado). `payment_links` ganha `offer_id` (substitui `product_id`); `price_mode` enum perde `'product'`, ganha `'offer'`. Resolução de checkout (slug → produto+offer) é isolada num novo `src/services/checkout-resolver.ts`, plugado em `getCheckoutView`/`criarCheckoutCobranca` (`src/services/payment-link.ts`). UI: `app.produtos.tsx` perde campo de preço na criação; nova rota `app.produtos.$id.tsx` lista/gerencia Offers do produto; `LinkEditor.tsx` troca seletor de Produto por seletor de Offer.

**Tech Stack:** Drizzle ORM (postgres-js), migração SQL hand-written (`migrations/`), TanStack Start server functions (Zod input validators), Vitest (testes de service contra Postgres real via `testDb`), React + Tailwind (UI, seguindo o padrão visual já estabelecido no redesign do checkout: cards com `rounded-2xl border border-border bg-card`, labels fixas, sem inputs soltos com placeholder-only).

## Global Constraints

- `offers.billing_type` aceita só `'one_time'` nos services — `'recurring'` existe no CHECK constraint do schema (reservado), mas qualquer tentativa de uso é rejeitada com `DomainError('cobrança recorrente ainda não suportada', 'BILLING_TYPE_NOT_SUPPORTED')`.
- Sem coluna `currency` em `offers` — sistema é 100% BRL, igual todas as tabelas existentes.
- Cupons continuam escopados a `payment_links` (`coupons.paymentLinkId`) — não migram pra Offer, sem mudança nessa tabela.
- Nenhum dado é perdido na migração: todo `products.price_cents` existente vira 1 Offer "Padrão" ativa equivalente; todo `payment_links` com `price_mode = 'product'` é repontuado pra essa Offer, preservando comportamento de checkout idêntico ao atual.
- UI nova/alterada segue o padrão visual já em produção (ver `src/routes/pay.$slug.tsx` pós-redesign): labels fixas acima dos inputs (não placeholder-only), cards com borda/padding consistentes (`rounded-2xl border border-border bg-card p-5`), sem componentes "soltos" sem estrutura visual.

---

### Task 1: Schema — tabela `offers`, migração de `payment_links`/`products`, domínio

**Files:**
- Create: `src/db/schema/offers.ts`
- Modify: `src/db/schema/index.ts:11-12` (export do novo módulo)
- Modify: `src/db/schema/payment-links.ts` (enum `price_mode`, coluna `product_id`→`offer_id`)
- Modify: `src/db/schema/products.ts` (remove `priceCents`)
- Modify: `src/domain/payment-link.ts` (`PriceMode` type, `resolveBasePriceCents`)
- Modify: `src/domain/payment-link.test.ts` (testes de `resolveBasePriceCents` modo `'product'`→`'offer'`)
- Create: `migrations/0015_product_offer.sql`
- Modify: `migrations/meta/_journal.json`

**Interfaces:**
- Produces: `offers` table (`id`, `productId`, `internalName`, `priceCents: number | null`, `billingType: 'one_time' | 'recurring'`, `isActive: boolean`, `createdAt`, `updatedAt`), exported type `Offer = typeof offers.$inferSelect`. `payment_links.offerId: string | null` (FK), `payment_links.priceMode: 'fixed' | 'open' | 'offer'`. `PriceMode = 'fixed' | 'open' | 'offer'` (domain). `resolveBasePriceCents` recebe `offerPriceCents` em vez de `productPriceCents`.
- Consumes: nada de tasks anteriores (task fundação).

- [ ] **Step 1: Criar o schema de `offers`**

Crie `src/db/schema/offers.ts`:

```ts
import { pgTable, uuid, text, bigint, boolean, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { products } from './products';

export const billingType = pgEnum('billing_type', ['one_time', 'recurring']);

export const offers = pgTable('offers', {
  id: uuid('id').defaultRandom().primaryKey(),
  productId: uuid('product_id').notNull().references(() => products.id),
  internalName: text('internal_name').notNull(),
  priceCents: bigint('price_cents', { mode: 'number' }),
  billingType: billingType('billing_type').notNull().default('one_time'),
  isActive: boolean('is_active').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byProduct: index('offers_product_idx').on(t.productId, t.createdAt),
}));

export type Offer = typeof offers.$inferSelect;
```

- [ ] **Step 2: Exportar o novo módulo no barrel**

Em `src/db/schema/index.ts`, adicione a linha (mantendo ordem alfabética relativa às demais, após `'./products'`):

```ts
export * from './products';
export * from './offers';
export * from './payment-links';
```

(Substitui o bloco atual onde `'./products'` é seguida direto por `'./payment-links'` — insere `'./offers'` entre as duas.)

- [ ] **Step 3: Remover `priceCents` de `products`**

Em `src/db/schema/products.ts`, remova a linha:
```ts
  priceCents: bigint('price_cents', { mode: 'number' }).notNull(),
```
(e remova o import de `bigint` se não for mais usado em outro lugar do arquivo — verifique antes de remover do import).

- [ ] **Step 4: Trocar `product_id`/`'product'` por `offer_id`/`'offer'` em `payment_links`**

Em `src/db/schema/payment-links.ts`:

Substitua:
```ts
import { pgTable, uuid, text, bigint, integer, boolean, timestamp, pgEnum, index, unique } from 'drizzle-orm/pg-core';
import { users } from './users';
import { products } from './products';
import { linkAssets } from './link-assets';
import { cobrancas } from './cobrancas';

export const priceMode = pgEnum('price_mode', ['fixed', 'open', 'product']);
```
com:
```ts
import { pgTable, uuid, text, bigint, integer, boolean, timestamp, pgEnum, index, unique } from 'drizzle-orm/pg-core';
import { users } from './users';
import { offers } from './offers';
import { linkAssets } from './link-assets';
import { cobrancas } from './cobrancas';

export const priceMode = pgEnum('price_mode', ['fixed', 'open', 'offer']);
```

Substitua:
```ts
  priceMode: priceMode('price_mode').notNull(),
  productId: uuid('product_id').references(() => products.id),
```
com:
```ts
  priceMode: priceMode('price_mode').notNull(),
  offerId: uuid('offer_id').references(() => offers.id),
```

- [ ] **Step 5: Atualizar `PriceMode` e `resolveBasePriceCents` no domínio**

Em `src/domain/payment-link.ts`, substitua:
```ts
export type PriceMode = 'fixed' | 'open' | 'product';

export interface ResolvePriceInput {
  priceMode: PriceMode;
  amountCents?: number | null;
  productPriceCents?: number | null;
  buyerAmountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
}

export function resolveBasePriceCents(input: ResolvePriceInput): number {
  let base: number;
  if (input.priceMode === 'fixed') {
    base = input.amountCents ?? 0;
  } else if (input.priceMode === 'product') {
    base = input.productPriceCents ?? 0;
  } else {
```
com:
```ts
export type PriceMode = 'fixed' | 'open' | 'offer';

export interface ResolvePriceInput {
  priceMode: PriceMode;
  amountCents?: number | null;
  offerPriceCents?: number | null;
  buyerAmountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
}

export function resolveBasePriceCents(input: ResolvePriceInput): number {
  let base: number;
  if (input.priceMode === 'fixed') {
    base = input.amountCents ?? 0;
  } else if (input.priceMode === 'offer') {
    base = input.offerPriceCents ?? 0;
  } else {
```

- [ ] **Step 6: Atualizar o teste de `resolveBasePriceCents`**

Em `src/domain/payment-link.test.ts`, substitua:
```ts
  it('modo product usa productPriceCents', () => {
    expect(resolveBasePriceCents({ priceMode: 'product', productPriceCents: 3000 })).toBe(3000);
  });
```
com:
```ts
  it('modo offer usa offerPriceCents', () => {
    expect(resolveBasePriceCents({ priceMode: 'offer', offerPriceCents: 3000 })).toBe(3000);
  });
```

- [ ] **Step 7: Rodar o teste de domínio**

Run: `npm test -- src/domain/payment-link.test.ts`
Expected: PASS (todos os testes, incluindo o renomeado).

- [ ] **Step 8: Escrever a migração SQL**

Crie `migrations/0015_product_offer.sql`:

```sql
CREATE TYPE "billing_type" AS ENUM ('one_time', 'recurring');
--> statement-breakpoint
CREATE TABLE "offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"internal_name" text NOT NULL,
	"price_cents" bigint,
	"billing_type" "billing_type" DEFAULT 'one_time' NOT NULL,
	"is_active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "offers_product_idx" ON "offers" USING btree ("product_id","created_at");
--> statement-breakpoint
INSERT INTO "offers" ("product_id", "internal_name", "price_cents", "billing_type", "is_active")
SELECT "id", 'Padrão', "price_cents", 'one_time', true FROM "products";
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "offer_id" uuid;
--> statement-breakpoint
UPDATE "payment_links" pl
SET "offer_id" = o."id"
FROM "offers" o
WHERE pl."product_id" = o."product_id" AND pl."price_mode" = 'product';
--> statement-breakpoint
ALTER TABLE "payment_links" ADD CONSTRAINT "payment_links_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TYPE "price_mode" RENAME TO "price_mode_old";
--> statement-breakpoint
CREATE TYPE "price_mode" AS ENUM ('fixed', 'open', 'offer');
--> statement-breakpoint
ALTER TABLE "payment_links" ALTER COLUMN "price_mode" TYPE "price_mode" USING (
	CASE WHEN "price_mode"::text = 'product' THEN 'offer' ELSE "price_mode"::text END
)::"price_mode";
--> statement-breakpoint
DROP TYPE "price_mode_old";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP CONSTRAINT IF EXISTS "payment_links_product_id_products_id_fk";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN "product_id";
--> statement-breakpoint
ALTER TABLE "products" DROP COLUMN "price_cents";
```

(O `UPDATE` repontua todo `payment_links` que apontava pra um produto, para a Offer "Padrão" recém-criada daquele produto — usa `product_id` ainda presente na linha antes de ser dropada no penúltimo passo. A conversão de enum segue exatamente o padrão já usado em `migrations/0014_checkout_campos_coletados.sql` para `field_mode`.)

- [ ] **Step 9: Registrar a migração no journal**

Em `migrations/meta/_journal.json`, adicione ao array `entries` (após o último elemento, idx 13/`0014_checkout_campos_coletados`):

```json
    {
      "idx": 14,
      "version": "7",
      "when": 1781930000000,
      "tag": "0015_product_offer",
      "breakpoints": true
    }
```

- [ ] **Step 10: Aplicar a migração no banco de teste e checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -iE "payment-links|products|offers|payment-link.ts" || echo "OK: sem erros nestes arquivos ainda (esperado — services serão atualizados na Task 2)"`

(Erros em `src/services/payment-link.ts` e `src/services/product.ts` são esperados aqui — são corrigidos na Task 2. Confirme apenas que `src/db/schema/*.ts` e `src/domain/payment-link.ts` compilam limpos.)

Run: `npx tsc --noEmit 2>&1 | grep -iE "src/db/schema|src/domain/payment-link.ts" || echo "OK: schema e domínio sem erros"`
Expected: `OK: schema e domínio sem erros`

- [ ] **Step 11: Commit**

```bash
git add src/db/schema/offers.ts src/db/schema/index.ts src/db/schema/payment-links.ts src/db/schema/products.ts src/domain/payment-link.ts src/domain/payment-link.test.ts migrations/0015_product_offer.sql migrations/meta/_journal.json
git commit -m "feat(db): tabela offers (1 produto:N ofertas), migra payment_links.productId->offerId e price_mode 'product'->'offer'"
```

---

### Task 2: Services — `product.ts` (Offers), `checkout-resolver.ts`, `payment-link.ts`

**Files:**
- Modify: `src/services/product.ts`
- Modify: `src/services/product.test.ts`
- Create: `src/services/checkout-resolver.ts`
- Create: `src/services/checkout-resolver.test.ts`
- Modify: `src/services/payment-link.ts`
- Modify: `src/services/payment-link.test.ts` (sem mudança de teste existente — nenhum teste atual usa `priceMode: 'product'`; apenas garante que a suite ainda passa)
- Modify: `src/services/payment-link-checkout.test.ts` (adiciona testes de `priceMode: 'offer'`)

**Interfaces:**
- Consumes: `offers` table e `Offer` type de `src/db/schema/offers.ts` (Task 1). `PriceMode = 'fixed' | 'open' | 'offer'` de `src/domain/payment-link.ts` (Task 1). `resolveBasePriceCents({ ..., offerPriceCents })` (Task 1).
- Produces: `criarOferta(db, args: CriarOfertaArgs): Promise<Offer>`, `atualizarOferta(db, args: AtualizarOfertaArgs): Promise<Offer>`, `listarOfertas(db, userId, productId): Promise<Offer[]>`, `listarOfertasAtivas(db, userId): Promise<(Offer & { productName: string })[]>` em `src/services/product.ts`. `resolveCheckoutBySlug(db, slug): Promise<{ link: PaymentLink; product: Product | null; offer: Offer | null }>` em `src/services/checkout-resolver.ts` — consumido por `getCheckoutView`/`criarCheckoutCobranca` nesta mesma task, e pela Task 3 (server functions) indiretamente.

- [ ] **Step 1: Atualizar `src/services/product.ts` — remover `priceCents` de Produto, criar Offer "Padrão" automática**

Substitua o conteúdo completo de `src/services/product.ts` por:

```ts
import { eq, and, isNull, desc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { products, offers, type Product, type Offer } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';

export interface CriarProdutoArgs {
  userId: string; name: string; description?: string; imageAssetId?: string;
}

export async function criarProduto(db: DB, args: CriarProdutoArgs): Promise<{ product: Product; defaultOffer: Offer }> {
  if (!args.name.trim()) throw new DomainError('nome obrigatório', 'INVALID_NAME');
  return db.transaction(async (tx) => {
    const [product] = await tx.insert(products).values({
      userId: args.userId, name: args.name.trim(), description: args.description, imageAssetId: args.imageAssetId,
    }).returning();
    const [defaultOffer] = await tx.insert(offers).values({
      productId: product.id, internalName: 'Padrão', priceCents: null, isActive: false,
    }).returning();
    return { product, defaultOffer };
  });
}

export async function listarProdutos(db: DB, userId: string): Promise<Product[]> {
  return db.select().from(products)
    .where(and(eq(products.userId, userId), isNull(products.archivedAt)))
    .orderBy(desc(products.createdAt));
}

export interface AtualizarProdutoArgs {
  userId: string; id: string; name?: string; description?: string; imageAssetId?: string | null;
}

export async function atualizarProduto(db: DB, args: AtualizarProdutoArgs): Promise<Product> {
  const [existing] = await db.select().from(products)
    .where(and(eq(products.id, args.id), eq(products.userId, args.userId)));
  if (!existing) throw new NotFoundError('produto não encontrado');
  const [row] = await db.update(products).set({
    name: args.name?.trim() ?? existing.name,
    description: args.description ?? existing.description,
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

export interface CriarOfertaArgs {
  userId: string; productId: string; internalName: string; priceCents?: number | null; billingType?: 'one_time' | 'recurring';
}

async function assertProdutoDoUsuario(db: DB, userId: string, productId: string): Promise<void> {
  const [p] = await db.select({ id: products.id }).from(products)
    .where(and(eq(products.id, productId), eq(products.userId, userId)));
  if (!p) throw new NotFoundError('produto não encontrado');
}

export async function criarOferta(db: DB, args: CriarOfertaArgs): Promise<Offer> {
  if (!args.internalName.trim()) throw new DomainError('nome da oferta obrigatório', 'INVALID_NAME');
  if (args.billingType === 'recurring') throw new DomainError('cobrança recorrente ainda não suportada', 'BILLING_TYPE_NOT_SUPPORTED');
  if (args.priceCents != null && (!Number.isInteger(args.priceCents) || args.priceCents <= 0)) {
    throw new DomainError('preço deve ser positivo', 'INVALID_AMOUNT');
  }
  await assertProdutoDoUsuario(db, args.userId, args.productId);
  const [row] = await db.insert(offers).values({
    productId: args.productId, internalName: args.internalName.trim(),
    priceCents: args.priceCents ?? null, isActive: args.priceCents != null && args.priceCents > 0,
  }).returning();
  return row;
}

export interface AtualizarOfertaArgs {
  userId: string; offerId: string; internalName?: string; priceCents?: number | null; isActive?: boolean;
}

export async function atualizarOferta(db: DB, args: AtualizarOfertaArgs): Promise<Offer> {
  const [existing] = await db.select({ offer: offers, ownerId: products.userId })
    .from(offers).innerJoin(products, eq(offers.productId, products.id))
    .where(eq(offers.id, args.offerId));
  if (!existing || existing.ownerId !== args.userId) throw new NotFoundError('oferta não encontrada');
  if (args.priceCents != null && (!Number.isInteger(args.priceCents) || args.priceCents <= 0)) {
    throw new DomainError('preço deve ser positivo', 'INVALID_AMOUNT');
  }
  const nextPriceCents = args.priceCents === undefined ? existing.offer.priceCents : args.priceCents;
  const nextIsActive = args.isActive !== undefined ? args.isActive : (nextPriceCents != null && nextPriceCents > 0);
  const [row] = await db.update(offers).set({
    internalName: args.internalName?.trim() ?? existing.offer.internalName,
    priceCents: nextPriceCents,
    isActive: nextIsActive,
    updatedAt: new Date(),
  }).where(eq(offers.id, args.offerId)).returning();
  return row;
}

export async function listarOfertas(db: DB, userId: string, productId: string): Promise<Offer[]> {
  await assertProdutoDoUsuario(db, userId, productId);
  return db.select().from(offers).where(eq(offers.productId, productId)).orderBy(desc(offers.createdAt));
}

export async function listarOfertasAtivas(db: DB, userId: string): Promise<(Offer & { productName: string })[]> {
  const rows = await db.select({ offer: offers, productName: products.name })
    .from(offers).innerJoin(products, eq(offers.productId, products.id))
    .where(and(eq(products.userId, userId), eq(offers.isActive, true)))
    .orderBy(desc(offers.createdAt));
  return rows.map((r) => ({ ...r.offer, productName: r.productName }));
}
```

- [ ] **Step 2: Reescrever `src/services/product.test.ts`**

Substitua o conteúdo completo de `src/services/product.test.ts` por:

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarProduto, listarProdutos, atualizarProduto, arquivarProduto, criarOferta, atualizarOferta, listarOfertas, listarOfertasAtivas } from './product';

describe('product service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria produto sem preço, com Offer Padrão pendente', async () => {
    const { user } = await createUser({});
    const { product, defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    expect(product.name).toBe('Curso');
    expect(defaultOffer.internalName).toBe('Padrão');
    expect(defaultOffer.priceCents).toBeNull();
    expect(defaultOffer.isActive).toBe(false);
  });

  it('lista produtos do usuário', async () => {
    const { user } = await createUser({});
    await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    const list = await listarProdutos(testDb, user.id);
    expect(list).toHaveLength(1);
  });

  it('não lista produtos de outro usuário', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({});
    await criarProduto(testDb, { userId: a.id, name: 'A' });
    expect(await listarProdutos(testDb, b.id)).toHaveLength(0);
  });

  it('atualizar exige posse', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: a.id, name: 'A' });
    await expect(atualizarProduto(testDb, { userId: b.id, id: product.id, name: 'hack' })).rejects.toThrow();
  });

  it('arquivar remove da listagem', async () => {
    const { user } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: user.id, name: 'A' });
    await arquivarProduto(testDb, { userId: user.id, id: product.id });
    expect(await listarProdutos(testDb, user.id)).toHaveLength(0);
  });

  it('criarOferta exige produto do usuário', async () => {
    const { user: a } = await createUser({});
    const { user: b } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: a.id, name: 'A' });
    await expect(criarOferta(testDb, { userId: b.id, productId: product.id, internalName: 'X', priceCents: 1000 })).rejects.toThrow();
  });

  it('criarOferta rejeita billingType recurring', async () => {
    const { user } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: user.id, name: 'A' });
    await expect(criarOferta(testDb, { userId: user.id, productId: product.id, internalName: 'X', priceCents: 1000, billingType: 'recurring' })).rejects.toThrow();
  });

  it('criarOferta com priceCents fica ativa', async () => {
    const { user } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: user.id, name: 'A' });
    const o = await criarOferta(testDb, { userId: user.id, productId: product.id, internalName: 'Promo', priceCents: 5000 });
    expect(o.isActive).toBe(true);
  });

  it('atualizarOferta ativa ao preencher preço', async () => {
    const { user } = await createUser({});
    const { defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'A' });
    const updated = await atualizarOferta(testDb, { userId: user.id, offerId: defaultOffer.id, priceCents: 9900 });
    expect(updated.isActive).toBe(true);
    expect(updated.priceCents).toBe(9900);
  });

  it('listarOfertas retorna ofertas do produto', async () => {
    const { user } = await createUser({});
    const { product } = await criarProduto(testDb, { userId: user.id, name: 'A' });
    await criarOferta(testDb, { userId: user.id, productId: product.id, internalName: 'Promo', priceCents: 3000 });
    expect(await listarOfertas(testDb, user.id, product.id)).toHaveLength(2); // Padrão + Promo
  });

  it('listarOfertasAtivas só retorna ofertas ativas do usuário, com nome do produto', async () => {
    const { user } = await createUser({});
    const { product, defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso X' });
    await atualizarOferta(testDb, { userId: user.id, offerId: defaultOffer.id, priceCents: 1000 });
    const ativas = await listarOfertasAtivas(testDb, user.id);
    expect(ativas).toHaveLength(1);
    expect(ativas[0].productName).toBe('Curso X');
  });
});
```

- [ ] **Step 3: Rodar testes de `product.ts` (vai falhar até Step 1 estar correto, mas roda agora para confirmar)**

Run: `npm test -- src/services/product.test.ts`
Expected: PASS (11 testes).

- [ ] **Step 4: Criar `src/services/checkout-resolver.ts`**

```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { paymentLinks, products, offers, type PaymentLink, type Product, type Offer } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';

export interface ResolvedCheckout {
  link: PaymentLink;
  product: Product | null;
  offer: Offer | null;
}

/** Resolve um slug público para o link e (se priceMode === 'offer') o produto+oferta associados.
 *  Oferta inativa bloqueia o checkout (mesmo padrão de link pausado/expirado). */
export async function resolveCheckoutBySlug(db: DB, slug: string): Promise<ResolvedCheckout> {
  const [link] = await db.select().from(paymentLinks).where(eq(paymentLinks.slug, slug));
  if (!link) throw new NotFoundError('link não encontrado');
  if (link.priceMode !== 'offer' || !link.offerId) return { link, product: null, offer: null };

  const [row] = await db.select({ offer: offers, product: products })
    .from(offers).innerJoin(products, eq(offers.productId, products.id))
    .where(eq(offers.id, link.offerId));
  if (!row) throw new NotFoundError('oferta não encontrada');
  if (!row.offer.isActive) throw new DomainError('oferta indisponível', 'OFFER_INACTIVE');

  return { link, product: row.product, offer: row.offer };
}
```

- [ ] **Step 5: Criar `src/services/checkout-resolver.test.ts`**

```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarProduto, atualizarOferta } from './product';
import { criarLink } from './payment-link';
import { resolveCheckoutBySlug } from './checkout-resolver';

describe('checkout-resolver', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('link fixed/open retorna product e offer null', async () => {
    const { user } = await createUser({});
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'fixed', amountCents: 1000 });
    const r = await resolveCheckoutBySlug(testDb, l.slug);
    expect(r.product).toBeNull();
    expect(r.offer).toBeNull();
  });

  it('link offer com oferta ativa resolve product+offer', async () => {
    const { user } = await createUser({});
    const { product, defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    await atualizarOferta(testDb, { userId: user.id, offerId: defaultOffer.id, priceCents: 5000 });
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'offer', offerId: defaultOffer.id });
    const r = await resolveCheckoutBySlug(testDb, l.slug);
    expect(r.product?.id).toBe(product.id);
    expect(r.offer?.id).toBe(defaultOffer.id);
  });

  it('oferta inativa (pendente) rejeita com OFFER_INACTIVE', async () => {
    const { user } = await createUser({});
    const { defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    // não preenche preço — defaultOffer continua isActive: false
    // criarLink exige offerId válido mas não checa isActive na criação (checagem é no checkout)
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'offer', offerId: defaultOffer.id });
    await expect(resolveCheckoutBySlug(testDb, l.slug)).rejects.toThrow('oferta indisponível');
  });

  it('slug inexistente lança NotFoundError', async () => {
    await expect(resolveCheckoutBySlug(testDb, 'naoexiste00')).rejects.toThrow('link não encontrado');
  });
});
```

- [ ] **Step 6: Atualizar `src/services/payment-link.ts`**

Substitua:
```ts
import { paymentLinks, products, cobrancas, linkPayments, users, type PaymentLink } from '@/db/schema';
```
com:
```ts
import { paymentLinks, products, offers, cobrancas, linkPayments, users, type PaymentLink } from '@/db/schema';
import { resolveCheckoutBySlug } from '@/services/checkout-resolver';
```

Substitua:
```ts
export interface CriarLinkArgs {
  userId: string;
  title: string;
  description?: string;
  priceMode: PriceMode;
  productId?: string | null;
```
com:
```ts
export interface CriarLinkArgs {
  userId: string;
  title: string;
  description?: string;
  priceMode: PriceMode;
  offerId?: string | null;
```

Substitua:
```ts
function validatePricing(args: CriarLinkArgs): void {
  if (args.priceMode === 'fixed') {
    if (!args.amountCents || args.amountCents <= 0) throw new DomainError('informe o valor do link', 'INVALID_AMOUNT');
  } else if (args.priceMode === 'product') {
    if (!args.productId) throw new DomainError('selecione um produto', 'PRODUCT_REQUIRED');
  } else {
```
com:
```ts
function validatePricing(args: CriarLinkArgs): void {
  if (args.priceMode === 'fixed') {
    if (!args.amountCents || args.amountCents <= 0) throw new DomainError('informe o valor do link', 'INVALID_AMOUNT');
  } else if (args.priceMode === 'offer') {
    if (!args.offerId) throw new DomainError('selecione uma oferta', 'OFFER_REQUIRED');
  } else {
```

Substitua:
```ts
  if (args.priceMode === 'product' && args.productId) {
    const [p] = await db.select({ id: products.id }).from(products)
      .where(and(eq(products.id, args.productId), eq(products.userId, args.userId)));
    if (!p) throw new NotFoundError('produto não encontrado');
  }
```
com:
```ts
  if (args.priceMode === 'offer' && args.offerId) {
    const [o] = await db.select({ id: offers.id }).from(offers)
      .innerJoin(products, eq(offers.productId, products.id))
      .where(and(eq(offers.id, args.offerId), eq(products.userId, args.userId)));
    if (!o) throw new NotFoundError('oferta não encontrada');
  }
```

Substitua:
```ts
        priceMode: args.priceMode, productId: args.productId ?? null,
```
com:
```ts
        priceMode: args.priceMode, offerId: args.offerId ?? null,
```

Substitua:
```ts
    priceMode: args.priceMode ?? existing.priceMode,
    productId: args.productId === undefined ? existing.productId : args.productId,
```
com:
```ts
    priceMode: args.priceMode ?? existing.priceMode,
    offerId: args.offerId === undefined ? existing.offerId : args.offerId,
```

Substitua o tipo de `CheckoutView` e `getCheckoutView`:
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
    primaryColor: l.primaryColor, accentColor: l.accentColor,
    fields: effectiveFieldModes({
      nameFieldMode: l.nameFieldMode, emailFieldMode: l.emailFieldMode, cpfFieldMode: l.cpfFieldMode,
      hasDigitalDelivery: false,
    }),
    expired: !!l.expiresAt && l.expiresAt.getTime() <= Date.now(),
    paused: l.status === 'paused',
    exhausted: l.maxUses != null && l.usedCount >= l.maxUses,
  };
}
```
com:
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

/** Dados públicos do checkout. NÃO expõe userId nem custo interno. */
export async function getCheckoutView(db: DB, slug: string): Promise<CheckoutView | null> {
  let resolved;
  try {
    resolved = await resolveCheckoutBySlug(db, slug);
  } catch {
    return null;
  }
  const { link: l, offer } = resolved;
  const amountCents = l.priceMode === 'offer' ? (offer?.priceCents ?? null) : l.amountCents;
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
}
```

(`getCheckoutView` mantém sua assinatura `Promise<CheckoutView | null>` — converte qualquer erro de `resolveCheckoutBySlug` (link não encontrado, oferta inativa, oferta não encontrada) em `null`, igual ao comportamento anterior onde slug inexistente retornava `null`. Isso preserva o contrato público existente: rotas que chamam `getCheckoutView` continuam tratando "indisponível" via `null`/flags booleanas, não via exceção.)

Substitua, dentro de `criarCheckoutCobranca`:
```ts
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
```
com:
```ts
    let offerPriceCents: number | null = l.amountCents;
    if (l.priceMode === 'offer' && l.offerId) {
      const [o] = await tx.select({ price: offers.priceCents, isActive: offers.isActive }).from(offers).where(eq(offers.id, l.offerId));
      if (!o || !o.isActive) throw new DomainError('oferta indisponível', 'OFFER_INACTIVE');
      offerPriceCents = o.price ?? null;
    }
    const baseBefore = resolveBasePriceCents({
      priceMode: l.priceMode,
      amountCents: l.amountCents,
      offerPriceCents,
      buyerAmountCents: args.amountCents,
      minAmountCents: l.minAmountCents,
      maxAmountCents: l.maxAmountCents,
    });
```

(Esta checagem fica dentro da `db.transaction` de `criarCheckoutCobranca`, igual ao código anterior — usa `tx`, não `db`, para refletir o estado transacional. O import de `products` em `payment-link.ts` continua usado por `criarLink`'s checagem `innerJoin(products, ...)`; não remova esse import.)

- [ ] **Step 7: Rodar testes de `payment-link.ts` e `checkout-resolver.ts`**

Run: `npm test -- src/services/payment-link.test.ts src/services/checkout-resolver.test.ts`
Expected: PASS (todos).

- [ ] **Step 8: Adicionar testes de `priceMode: 'offer'` em `payment-link-checkout.test.ts`**

Em `src/services/payment-link-checkout.test.ts`, adicione este import no topo (junto aos demais):
```ts
import { criarProduto, atualizarOferta } from './product';
```

E adicione estes 2 testes ao final do `describe`, antes do `});` de fechamento:
```ts
  it('priceMode offer usa o preço da oferta ativa', async () => {
    const { user } = await createUser({});
    const { defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    await atualizarOferta(testDb, { userId: user.id, offerId: defaultOffer.id, priceCents: 7000 });
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'offer', offerId: defaultOffer.id });
    const r = await criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK });
    const [cob] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, r.cobrancaId));
    expect(cob.valorBaseCents).toBe(7000);
  });

  it('priceMode offer com oferta inativa (pendente) rejeita o checkout', async () => {
    const { user } = await createUser({});
    const { defaultOffer } = await criarProduto(testDb, { userId: user.id, name: 'Curso' });
    const l = await criarLink(testDb, { userId: user.id, title: 'X', priceMode: 'offer', offerId: defaultOffer.id });
    await expect(criarCheckoutCobranca(testDb, bspay, { slug: l.slug, payerName: 'J', postbackUrl: POSTBACK })).rejects.toThrow('oferta indisponível');
  });
```

- [ ] **Step 9: Rodar a suite completa de services**

Run: `npm test -- src/services/`
Expected: PASS (todos os arquivos).

- [ ] **Step 10: Commit**

```bash
git add src/services/product.ts src/services/product.test.ts src/services/checkout-resolver.ts src/services/checkout-resolver.test.ts src/services/payment-link.ts src/services/payment-link-checkout.test.ts
git commit -m "feat(services): Offer CRUD, checkout-resolver (slug->produto+offer), payment-link usa offerId/priceMode offer"
```

---

### Task 3: Server functions — `product.functions.ts`, `payment-link.functions.ts`

**Files:**
- Modify: `src/lib/api/product.functions.ts`
- Modify: `src/lib/api/payment-link.functions.ts`

**Interfaces:**
- Consumes: `criarProduto/atualizarProduto/listarProdutos/arquivarProduto/criarOferta/atualizarOferta/listarOfertas/listarOfertasAtivas` de `src/services/product.ts` (Task 2). `CriarLinkArgs.offerId`/`AtualizarLinkArgs.offerId` de `src/services/payment-link.ts` (Task 2).
- Produces: `listarOfertasFn(productId)`, `criarOfertaFn`, `atualizarOfertaFn`, `listarOfertasAtivasFn` (novas exports de `product.functions.ts`) — consumidas pela Task 4 (UI).

- [ ] **Step 1: Atualizar `criarProdutoFn`/`atualizarProdutoFn` (remover `priceCents`) e adicionar funções de Offer**

Substitua o conteúdo completo de `src/lib/api/product.functions.ts` por:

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

export const listarOfertasFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ productId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarOfertas } = await import('@/services/product');
    return listarOfertas(getDb(), context.userId, data.productId);
  });

export const listarOfertasAtivasFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarOfertasAtivas } = await import('@/services/product');
    return listarOfertasAtivas(getDb(), context.userId);
  });

export const criarOfertaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    productId: z.string().uuid(),
    internalName: z.string().min(1).max(120),
    priceCents: z.number().int().positive().nullable().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarOferta } = await import('@/services/product');
    return criarOferta(getDb(), { userId: context.userId, ...data });
  });

export const atualizarOfertaFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    offerId: z.string().uuid(),
    internalName: z.string().min(1).max(120).optional(),
    priceCents: z.number().int().positive().nullable().optional(),
    isActive: z.boolean().optional(),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { atualizarOferta } = await import('@/services/product');
    return atualizarOferta(getDb(), { userId: context.userId, ...data });
  });
```

- [ ] **Step 2: Atualizar `baseLinkInput` em `payment-link.functions.ts`**

Substitua:
```ts
  priceMode: z.enum(['fixed', 'open', 'product']),
  productId: z.string().uuid().nullable().optional(),
```
com:
```ts
  priceMode: z.enum(['fixed', 'open', 'offer']),
  offerId: z.string().uuid().nullable().optional(),
```

- [ ] **Step 3: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -iE "product.functions.ts|payment-link.functions.ts" || echo "OK: sem erros"`
Expected: `OK: sem erros`

- [ ] **Step 4: Rodar a suite completa**

Run: `npm test`
Expected: PASS (todos os arquivos — confirma que nenhuma outra parte do projeto ainda referencia o shape antigo).

- [ ] **Step 5: Commit**

```bash
git add src/lib/api/product.functions.ts src/lib/api/payment-link.functions.ts
git commit -m "feat(api): server functions de Offer (listar/criar/atualizar) e payment-link usa offerId/priceMode offer"
```

---

### Task 4: UI — `app.produtos.tsx` (lista sem preço na criação)

**Files:**
- Modify: `src/routes/app.produtos.tsx`

**Interfaces:**
- Consumes: `listarProdutosFn`, `criarProdutoFn({ name, description? })` (sem `priceCents` — Task 3), `arquivarProdutoFn` de `src/lib/api/product.functions.ts`. `Product` type (sem `priceCents`).
- Produces: nada novo consumido por outra task — a navegação para a rota de detalhe (`/app/produtos/$id`, criada na Task 5) é um link `<Link>`, sem dependência de tipo.

- [ ] **Step 1: Substituir o conteúdo completo do arquivo**

Substitua `src/routes/app.produtos.tsx` por:

```tsx
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Plus, Trash2, Loader2, ChevronRight, Clock } from "lucide-react";
import { toast } from "sonner";
import { listarProdutosFn, criarProdutoFn, arquivarProdutoFn } from "@/lib/api/product.functions";

export const Route = createFileRoute("/app/produtos")({
  head: () => ({ meta: [{ title: "Produtos — LaranjaPay" }] }),
  component: ProdutosPage,
});

function ProdutosPage() {
  const qc = useQueryClient();
  const { data: produtos = [], isLoading } = useQuery({ queryKey: ["produtos"], queryFn: () => listarProdutosFn() });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const criar = useMutation({
    mutationFn: () => criarProdutoFn({ data: { name, description: description || undefined } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["produtos"] }); setName(""); setDescription(""); toast.success("Produto criado — defina o preço na próxima tela"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar"),
  });
  const arquivar = useMutation({ mutationFn: (id: string) => arquivarProdutoFn({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ["produtos"] }) });

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><Plus className="h-4 w-4" /> Novo produto</p>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="block text-sm font-medium text-foreground" htmlFor="produto-nome">
            Nome
            <input id="produto-nome" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Curso de Marketing Digital" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
          </label>
          <div className="flex items-end">
            <button onClick={() => criar.mutate()} disabled={!name || criar.isPending} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {criar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Criar produto
            </button>
          </div>
        </div>
        <label className="mt-3 block text-sm font-medium text-foreground" htmlFor="produto-descricao">
          Descrição <span className="font-normal text-muted-foreground">(opcional)</span>
          <textarea id="produto-descricao" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
        </label>
        <p className="mt-2 text-xs text-muted-foreground">O preço é definido na tela do produto, como uma Oferta — você pode criar mais de uma oferta por produto.</p>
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
              <Link to="/app/produtos/$id" params={{ id: p.id }} className="flex flex-1 items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-muted text-muted-foreground"><Package className="h-5 w-5" /></div>
                <div>
                  <p className="font-semibold text-foreground">{p.name}</p>
                  {p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}
                </div>
              </Link>
              <div className="flex items-center gap-2">
                <button onClick={(e) => { e.stopPropagation(); arquivar.mutate(p.id); }} className="grid h-9 w-9 place-items-center rounded-lg text-destructive hover:bg-muted" title="Arquivar"><Trash2 className="h-4 w-4" /></button>
                <Link to="/app/produtos/$id" params={{ id: p.id }} className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><ChevronRight className="h-4 w-4" /></Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

(O badge "Pendente"/preço por produto foi movido pra dentro da tela de detalhe — Task 5 — já que com múltiplas Offers por produto não há "1 preço" único pra mostrar no card da lista; o ícone `Clock` é importado aqui para uso futuro consistente com o padrão de ícones do projeto, mas não usado nesta task — **remova o import de `Clock` se não for usado**, para não deixar import morto.)

- [ ] **Step 2: Remover o import não utilizado**

Releia o arquivo após o Step 1: `Clock` não é referenciado no JSX. Remova `Clock` do import de `lucide-react`, deixando:
```tsx
import { Package, Plus, Trash2, Loader2, ChevronRight } from "lucide-react";
```

- [ ] **Step 3: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -i "app.produtos.tsx" || echo "OK: sem erros"`
Expected: `OK: sem erros` (a rota `/app/produtos/$id` ainda não existe — isso é esperado e resolvido na Task 5; o TanStack Router gera `routeTree.gen.ts` automaticamente quando a rota existir, então este `tsc` pode mostrar erro de rota inexistente até a Task 5 terminar — se aparecer erro referente a `to: "/app/produtos/$id"`, isso é esperado nesta task e será resolvido na Task 5; não bloqueia o commit desta task).

- [ ] **Step 4: Commit**

```bash
git add src/routes/app.produtos.tsx
git commit -m "feat(ui): app.produtos perde campo de preço na criação (preço agora é Offer, definida na tela de detalhe)"
```

---

### Task 5: UI — `app.produtos.$id.tsx` (gerenciar Offers), `LinkEditor.tsx`, `app.links.$linkId.tsx`

**Files:**
- Create: `src/routes/app.produtos.$id.tsx`
- Modify: `src/components/app/LinkEditor.tsx`
- Modify: `src/routes/app.links.$linkId.tsx`

**Interfaces:**
- Consumes: `listarOfertasFn({ productId })`, `criarOfertaFn`, `atualizarOfertaFn`, `listarOfertasAtivasFn`, `atualizarProdutoFn` de `src/lib/api/product.functions.ts` (Task 3). `LinkEditorInitial.offerId?: string | null` (substitui `.productId`).

- [ ] **Step 1: Criar `src/routes/app.produtos.$id.tsx`**

```tsx
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Package, Plus, Loader2, ArrowLeft, CircleCheck, CircleDashed, LinkIcon } from "lucide-react";
import { toast } from "sonner";
import { listarProdutosFn, atualizarProdutoFn, listarOfertasFn, criarOfertaFn, atualizarOfertaFn } from "@/lib/api/product.functions";
import { centsToReais } from "@/adapters/money";

export const Route = createFileRoute("/app/produtos/$id")({
  head: () => ({ meta: [{ title: "Produto — LaranjaPay" }] }),
  component: ProdutoDetalhe,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(centsToReais(cents));

function ProdutoDetalhe() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: produtos } = useQuery({ queryKey: ["produtos"], queryFn: () => listarProdutosFn() });
  const produto = produtos?.find((p) => p.id === id);
  const { data: ofertas = [], isLoading } = useQuery({ queryKey: ["ofertas", id], queryFn: () => listarOfertasFn({ data: { productId: id } }) });

  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editingInfo, setEditingInfo] = useState(false);
  const salvarProduto = useMutation({
    mutationFn: () => atualizarProdutoFn({ data: { id, name: editName, description: editDescription || undefined } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["produtos"] }); setEditingInfo(false); toast.success("Produto atualizado"); },
  });

  const [novaOfertaNome, setNovaOfertaNome] = useState("");
  const [novaOfertaPreco, setNovaOfertaPreco] = useState("");
  const [showNovaOferta, setShowNovaOferta] = useState(false);
  const criarOferta = useMutation({
    mutationFn: () => criarOfertaFn({ data: {
      productId: id, internalName: novaOfertaNome,
      priceCents: novaOfertaPreco ? Math.round(parseFloat(novaOfertaPreco.replace(",", ".")) * 100) : undefined,
    } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["ofertas", id] }); setNovaOfertaNome(""); setNovaOfertaPreco(""); setShowNovaOferta(false); toast.success("Oferta criada"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao criar oferta"),
  });

  const [editandoOfertaId, setEditandoOfertaId] = useState<string | null>(null);
  const [precoEdit, setPrecoEdit] = useState("");
  const atualizarPreco = useMutation({
    mutationFn: (offerId: string) => atualizarOfertaFn({ data: { offerId, priceCents: Math.round(parseFloat(precoEdit.replace(",", ".")) * 100) } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["ofertas", id] }); setEditandoOfertaId(null); toast.success("Preço atualizado"); },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao atualizar"),
  });

  if (!produto) return <p className="text-sm text-muted-foreground">Carregando...</p>;

  return (
    <div className="space-y-6">
      <button onClick={() => navigate({ to: "/app/produtos" })} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Voltar para produtos
      </button>

      <div className="rounded-2xl border border-border bg-card p-5">
        {editingInfo ? (
          <div className="space-y-3">
            <label className="block text-sm font-medium text-foreground" htmlFor="edit-nome">
              Nome
              <input id="edit-nome" value={editName} onChange={(e) => setEditName(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
            </label>
            <label className="block text-sm font-medium text-foreground" htmlFor="edit-descricao">
              Descrição
              <textarea id="edit-descricao" value={editDescription} onChange={(e) => setEditDescription(e.target.value)} rows={2} className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
            </label>
            <div className="flex gap-2">
              <button onClick={() => salvarProduto.mutate()} disabled={salvarProduto.isPending} className="rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">Salvar</button>
              <button onClick={() => setEditingInfo(false)} className="rounded-xl border border-border px-4 py-2 text-sm">Cancelar</button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-muted text-muted-foreground"><Package className="h-6 w-6" /></div>
              <div>
                <p className="text-lg font-bold text-foreground">{produto.name}</p>
                {produto.description && <p className="text-sm text-muted-foreground">{produto.description}</p>}
              </div>
            </div>
            <button onClick={() => { setEditName(produto.name); setEditDescription(produto.description ?? ""); setEditingInfo(true); }} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted">Editar</button>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-foreground">Ofertas</p>
        <button onClick={() => setShowNovaOferta((v) => !v)} className="inline-flex items-center gap-2 rounded-xl border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
          <Plus className="h-3.5 w-3.5" /> Nova oferta
        </button>
      </div>

      {showNovaOferta && (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <label className="block text-sm font-medium text-foreground" htmlFor="nova-oferta-nome">
            Nome interno
            <input id="nova-oferta-nome" value={novaOfertaNome} onChange={(e) => setNovaOfertaNome(e.target.value)} placeholder="Ex.: Lançamento" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
          </label>
          <label className="block text-sm font-medium text-foreground" htmlFor="nova-oferta-preco">
            Preço (R$) <span className="font-normal text-muted-foreground">(opcional — pode preencher depois)</span>
            <input id="nova-oferta-preco" value={novaOfertaPreco} onChange={(e) => setNovaOfertaPreco(e.target.value)} inputMode="decimal" placeholder="0,00" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm" />
          </label>
          <button onClick={() => criarOferta.mutate()} disabled={!novaOfertaNome || criarOferta.isPending} className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
            {criarOferta.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Criar oferta
          </button>
        </div>
      )}

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando ofertas...</p>
      ) : (
        <ul className="space-y-2">
          {ofertas.map((o) => (
            <li key={o.id} className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {o.isActive ? <CircleCheck className="h-5 w-5 text-emerald-500" /> : <CircleDashed className="h-5 w-5 text-muted-foreground" />}
                  <div>
                    <p className="font-semibold text-foreground">{o.internalName}</p>
                    {editandoOfertaId === o.id ? (
                      <div className="mt-1 flex items-center gap-2">
                        <input value={precoEdit} onChange={(e) => setPrecoEdit(e.target.value)} inputMode="decimal" placeholder="0,00" className="w-28 rounded-lg border border-border bg-background px-2 py-1 text-sm" autoFocus />
                        <button onClick={() => atualizarPreco.mutate(o.id)} disabled={atualizarPreco.isPending} className="rounded-lg bg-gradient-brand px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-60">Salvar</button>
                        <button onClick={() => setEditandoOfertaId(null)} className="rounded-lg border border-border px-3 py-1 text-xs">Cancelar</button>
                      </div>
                    ) : (
                      <button onClick={() => { setEditandoOfertaId(o.id); setPrecoEdit(o.priceCents ? String(centsToReais(o.priceCents)) : ""); }} className="text-sm text-muted-foreground hover:text-foreground">
                        {o.priceCents ? brl(o.priceCents) : "Pendente — definir preço"}
                      </button>
                    )}
                  </div>
                </div>
                {o.isActive && (
                  <a href={`/app/links/novo?offerId=${o.id}`} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
                    <LinkIcon className="h-3.5 w-3.5" /> Gerar link
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
```

(O botão "Gerar link" navega pra `/app/links/novo?offerId=...` via `<a>` simples — a rota de criação de link já existente lê query params; se essa rota não ler `offerId` da query string hoje, isso é uma melhoria de UX que pode ser adicionada depois sem quebrar nada: o usuário sempre pode selecionar a Offer manualmente no dropdown do `LinkEditor`, Step 2 abaixo. Não é requisito bloqueante desta task.)

- [ ] **Step 2: Atualizar `LinkEditor.tsx` — trocar seletor de Produto por seletor de Offer**

Substitua:
```tsx
import { criarLinkFn, atualizarLinkFn } from "@/lib/api/payment-link.functions";
import { listarProdutosFn } from "@/lib/api/product.functions";
```
com:
```tsx
import { criarLinkFn, atualizarLinkFn } from "@/lib/api/payment-link.functions";
import { listarOfertasAtivasFn } from "@/lib/api/product.functions";
```

Substitua:
```tsx
type PriceMode = "fixed" | "open" | "product";
```
com:
```tsx
type PriceMode = "fixed" | "open" | "offer";
```

Substitua:
```tsx
  priceMode?: PriceMode;
  productId?: string | null;
```
com:
```tsx
  priceMode?: PriceMode;
  offerId?: string | null;
```

Substitua:
```tsx
  const [priceMode, setPriceMode] = useState<PriceMode>(initial.priceMode ?? "fixed");
  const [productId, setProductId] = useState(initial.productId ?? "");
```
com:
```tsx
  const [priceMode, setPriceMode] = useState<PriceMode>(initial.priceMode ?? "fixed");
  const [offerId, setOfferId] = useState(initial.offerId ?? "");
```

Substitua:
```tsx
  const { data: produtos = [] } = useQuery({ queryKey: ["produtos"], queryFn: () => listarProdutosFn() });
```
com:
```tsx
  const { data: ofertas = [] } = useQuery({ queryKey: ["ofertas-ativas"], queryFn: () => listarOfertasAtivasFn() });
```

Substitua:
```tsx
    productId: priceMode === "product" ? productId || null : null,
```
com:
```tsx
    offerId: priceMode === "offer" ? offerId || null : null,
```

Substitua:
```tsx
              {(["fixed", "open", "product"] as PriceMode[]).map((m) => (
                <button key={m} onClick={() => setPriceMode(m)} className={priceMode === m ? "rounded-lg border-2 border-primary px-3 py-2 text-sm font-medium" : "rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground"}>
                  {m === "fixed" ? "Valor fixo" : m === "open" ? "Cliente escolhe" : "Produto"}
                </button>
              ))}
```
com:
```tsx
              {(["fixed", "open", "offer"] as PriceMode[]).map((m) => (
                <button key={m} onClick={() => setPriceMode(m)} className={priceMode === m ? "rounded-lg border-2 border-primary px-3 py-2 text-sm font-medium" : "rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground"}>
                  {m === "fixed" ? "Valor fixo" : m === "open" ? "Cliente escolhe" : "Oferta de produto"}
                </button>
              ))}
```

Substitua:
```tsx
            {priceMode === "product" && (
              <label className="block text-sm">Produto<select value={productId} onChange={(e) => setProductId(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5">
                <option value="">Selecione...</option>
                {produtos.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></label>
            )}
```
com:
```tsx
            {priceMode === "offer" && (
              <label className="block text-sm font-medium text-foreground" htmlFor="link-offer-select">
                Oferta
                <select id="link-offer-select" value={offerId} onChange={(e) => setOfferId(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm">
                  <option value="">Selecione...</option>
                  {ofertas.map((o) => <option key={o.id} value={o.id}>{o.productName} — {o.internalName}</option>)}
                </select>
                {ofertas.length === 0 && <span className="mt-1 block text-xs text-muted-foreground">Nenhuma oferta ativa. Crie um produto e defina um preço em "Produtos" primeiro.</span>}
              </label>
            )}
```

- [ ] **Step 3: Atualizar `app.links.$linkId.tsx`**

Substitua:
```tsx
        priceMode: link.priceMode,
        productId: link.productId,
```
com:
```tsx
        priceMode: link.priceMode,
        offerId: link.offerId,
```

- [ ] **Step 4: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -iE "LinkEditor.tsx|app.links|app.produtos" || echo "OK: sem erros"`
Expected: `OK: sem erros`

- [ ] **Step 5: Rodar a suite completa**

Run: `npm test`
Expected: PASS (todos os arquivos, incluindo `LinkEditor.test.tsx` — que não referencia `productId`/`offerId` diretamente nos seus 2 testes existentes, então deve continuar passando sem alteração).

- [ ] **Step 6: Verificação manual no browser**

Run: `npm run dev`

No browser (ou via Playwright MCP):
1. Acesse `/app/produtos`, crie um produto sem preço — confirme que aparece na lista sem erro.
2. Clique no produto, confirme a tela de detalhe carrega com a Offer "Padrão" mostrando "Pendente — definir preço".
3. Clique no preço pendente, digite um valor, salve — confirme que o ícone muda pra ativo (`CircleCheck`) e o botão "Gerar link" aparece.
4. Crie uma segunda oferta com nome e preço diferentes — confirme que aparece na lista, ativa.
5. Vá em `/app/links/novo`, aba "Preço", selecione "Oferta de produto" — confirme que o dropdown lista as ofertas ativas com `produto — nome da oferta`. Crie o link.
6. Acesse o slug gerado em `/pay/<slug>` — confirme que o checkout mostra o preço da oferta corretamente e processa o pagamento (fluxo PIX sandbox, igual à verificação já feita no redesign visual).

Pare o dev server ao final.

- [ ] **Step 7: Commit**

```bash
git add src/routes/app.produtos.\$id.tsx src/components/app/LinkEditor.tsx src/routes/app.links.\$linkId.tsx
git commit -m "feat(ui): tela de detalhe do produto com gerenciamento de Ofertas; LinkEditor seleciona Offer em vez de Produto"
```

---

## Self-Review

**Spec coverage:**
- Schema `offers` (1 Produto:N Ofertas), `billing_type` reservado, sem `currency` ✅ (Task 1)
- `payment_links.offerId`/`priceMode: 'offer'` substituindo `productId`/`'product'` ✅ (Task 1, 2, 3, 5)
- Migração de dados sem perda (produto existente → Offer "Padrão" ativa, links repontuados) ✅ (Task 1, Step 8)
- `checkout_hash` = `payment_links.slug` (decisão tomada no brainstorming — não cria coluna nova) ✅ (nenhuma task cria coluna de hash)
- `resolveCheckoutBySlug` (função de resolução pedida no draft original) ✅ (Task 2)
- Offer inativa bloqueia checkout, mesmo padrão de paused/expired/exhausted ✅ (Task 2, `criarCheckoutCobranca` + `checkout-resolver.test.ts`)
- Fluxo admin: criar produto sem preço → Offer "Padrão" pendente → preencher preço → ativa → criar offers extras → gerar link ✅ (Task 4, 5)
- UI moderna/profissional (labels fixas, cards estruturados, consistente com o redesign do checkout) ✅ (Task 4, 5 — todos os inputs usam `<label>` com texto fixo, nenhum placeholder-only como único indicador)
- Testes: `product.test.ts`, `checkout-resolver.test.ts`, extensão de `payment-link-checkout.test.ts` ✅ (Task 2)
- Fora de escopo respeitado: nenhuma task implementa `billing_type: 'recurring'` de fato (só reserva o valor e rejeita), nenhuma task toca `coupons` schema, nenhuma task adiciona `currency`.

**Placeholder scan:** nenhum "TBD"/"implementar depois" — todo código é completo. A única ressalva textual (Task 5, Step 1, nota sobre `offerId` na query string de `/app/links/novo`) documenta explicitamente um comportamento opcional não bloqueante, não um placeholder de código faltante.

**Type consistency:** `Offer` (Task 1: `src/db/schema/offers.ts`) usado identicamente em `src/services/product.ts`, `src/services/checkout-resolver.ts`, e nos testes (Task 2). `CriarLinkArgs.offerId`/`CheckoutView.priceMode` (Task 2) consumidos sem renomear em `payment-link.functions.ts` (Task 3) e `LinkEditor.tsx`/`app.links.$linkId.tsx` (Task 5). `listarOfertasAtivasFn` retorna `(Offer & { productName: string })[]` (Task 2/3) — `LinkEditor.tsx` usa exatamente `o.productName`/`o.internalName`/`o.id` (Task 5), sem nomes inconsistentes.
