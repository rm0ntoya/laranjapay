# Arquitetura Product/Offer — Design

> Spec independente do redesign visual do checkout (já implementado e deployado). Decoupling de Produto e Preço: hoje `products.priceCents` baseia preço direto no produto — esta spec introduz `offers` como entidade comercial separada, 1 Produto : N Ofertas.

## Objetivo

Hoje `products` tem `priceCents` direto na linha (`src/db/schema/products.ts:10`) — um produto só pode ter um preço. Isso impede oferecer o mesmo produto com condições comerciais diferentes (preço promocional, parcelamento, "oferta de lançamento" vs "preço cheio") sem duplicar o produto inteiro. Esta spec separa o conceito de "ativo" (Produto: nome/descrição/imagem) do conceito de "condição comercial" (Offer: preço/billing_type/status), numa relação estrita 1:N.

**Fora de escopo:** cobrança recorrente real (`billing_type: 'recurring'` existe como valor reservado no enum, mas não é aceito por nenhum service nesta spec — exigiria integração de assinatura no BSPay, que não existe hoje). Cupons por Offer (cupom continua escopado a `payment_links`, sem mudança). Multi-moeda (sistema é 100% BRL, sem coluna `currency` em nenhuma tabela — não adiciona aqui).

## Decisões de arquitetura

- **Offer pluga em `payment_links` existente**, não cria um sistema de checkout paralelo. `payment_links.productId` → `payment_links.offerId` (FK pra `offers.id`). `priceMode` enum perde o valor `'product'` e ganha `'offer'` (`'fixed'|'open'|'offer'`). Isso reaproveita toda a infra de link que já existe — banner, cores, campos tri-state, cupons — sem duplicar nada.
- **`checkout_hash` (do desenho original) = `payment_links.slug` (já existente)**. Não cria coluna de hash separada na Offer. "Gerar link" para uma Offer = criar um `payment_link` com `offerId` setado; cada Offer pode ter N links apontando pra ela (cada link com seu próprio slug/banner/cor/cupom).
- **Criar Produto não exige preço.** Ao criar, o sistema cria automaticamente 1 Offer "Padrão" pendente (`isActive: false`, `priceCents: null`). Preencher o preço ativa essa Offer. Usuário pode criar Offers extras a qualquer momento (preço alternativo, nome interno diferente).

## Schema

```sql
CREATE TABLE offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id),
  internal_name text NOT NULL,
  price_cents bigint,                          -- nullable = pendente, ainda não preenchido
  billing_type text NOT NULL DEFAULT 'one_time' CHECK (billing_type IN ('one_time','recurring')),
  is_active boolean NOT NULL DEFAULT false,     -- false até price_cents ser definido (ou desativada manualmente)
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX offers_product_idx ON offers (product_id, created_at);
```

- `products.priceCents` (`src/db/schema/products.ts:10`) é removida após a migração de dados.
- `payment_links.productId` (`src/db/schema/payment-links.ts:21`) é renomeada/substituída por `offer_id uuid REFERENCES offers(id)`.
- `payment_links.priceMode` enum (`price_mode`, `src/db/schema/payment-links.ts:7`) perde `'product'`, ganha `'offer'`. Migração de enum Postgres segue o mesmo padrão já usado na spec anterior (campos-coletados) — `ALTER TYPE ... RENAME TO ..._old`, criar novo tipo, `ALTER TABLE ... ALTER COLUMN ... TYPE novo USING old::text::novo`, dropar tipo antigo.
- Apenas `billing_type = 'one_time'` é aceito pelos services nesta spec — `'recurring'` existe no CHECK constraint (reservado), mas qualquer tentativa de criar/atualizar Offer com `billing_type: 'recurring'` é rejeitada na camada de domínio com `DomainError('cobrança recorrente ainda não suportada', 'BILLING_TYPE_NOT_SUPPORTED')`.
- Sem coluna `currency` — segue o padrão de todas as tabelas existentes (nenhuma tem essa coluna hoje).

## Migração de dados

Migration SQL, dentro de uma transação, 3 passos:

1. Para cada linha de `products`: insere 1 `offers` com `internal_name = 'Padrão'`, `price_cents = products.price_cents`, `is_active = true`, `billing_type = 'one_time'`.
2. Para cada `payment_links` com `price_mode = 'product'`: seta `offer_id` = o `id` da Offer "Padrão" criada no passo 1 para o `product_id` correspondente; muda `price_mode` para `'offer'`.
3. Dropa `payment_links.product_id` e `products.price_cents`.

Nenhum produto/link perde dado — todo produto com preço gera uma Offer ativa equivalente; todo link que apontava pra produto passa a apontar pra essa Offer, preservando o comportamento de checkout idêntico ao atual.

## Services

**`src/services/product.ts`** (novo arquivo — hoje a lógica de produto está só em `src/lib/api/product.functions.ts`, sem camada de service própria; este refactor introduz a separação service/server-function que o resto do projeto já segue, ex. `payment-link.ts`):
- `criarProduto(db, { userId, name, description?, imageAssetId? })` — sem `priceCents`. Numa transação: insere o produto, insere a Offer "Padrão" pendente (`isActive: false`, `priceCents: null`). Retorna `{ product, defaultOffer }`.
- `criarOffer(db, { userId, productId, internalName, priceCents?, billingType? })` — valida `billingType !== 'recurring'`; `isActive = priceCents != null && priceCents > 0`.
- `atualizarOffer(db, { userId, offerId, internalName?, priceCents?, isActive? })` — preencher `priceCents` ativa a Offer automaticamente se `isActive` não foi explicitamente passado como `false`.
- `listarOffers(db, userId, productId)` — todas as Offers de um produto, mais recentes primeiro.
- `listarProdutos`/`atualizarProduto`/`arquivarProduto` — mantidos, só perdem `priceCents` dos parâmetros.

**`src/services/checkout-resolver.ts`** (novo arquivo, isola a resolução slug→produto+offer que hoje está inline em `getCheckoutView`):
```ts
export async function resolveCheckoutBySlug(db: DB, slug: string): Promise<{
  link: PaymentLink;
  product: Product | null;
  offer: Offer | null;
}> {
  const [link] = await db.select().from(paymentLinks).where(eq(paymentLinks.slug, slug));
  if (!link) throw new NotFoundError('link não encontrado');
  if (link.priceMode !== 'offer' || !link.offerId) return { link, product: null, offer: null };

  const [row] = await db.select({ offer: offers, product: products })
    .from(offers).innerJoin(products, eq(offers.productId, products.id))
    .where(eq(offers.id, link.offerId));
  if (!row || !row.offer.isActive) throw new DomainError('oferta indisponível', 'OFFER_INACTIVE');

  return { link, product: row.product, offer: row.offer };
}
```

**`src/services/payment-link.ts`**:
- `CriarLinkArgs.productId` → `offerId`. `validatePricing` exige `offerId` quando `priceMode === 'offer'` (em vez de `productId` quando `'product'`).
- `criarLink`: troca a checagem de existência de `products` por checagem de `offers` (existe + pertence ao usuário via join em `products.userId`).
- `getCheckoutView`/`criarCheckoutCobranca`: usam `resolveCheckoutBySlug` em vez do lookup direto em `products` que existe hoje (`payment-link.ts:155-158` e `:213-214`). Offer inativa bloqueia o checkout com o mesmo padrão de `paused`/`expired`/`exhausted` já existente em `CheckoutView`.

## UI

- **`src/routes/app.produtos.tsx`**: form de criação perde o campo "Preço" — só nome + descrição. Cada card na lista mostra a Offer "Padrão" (preço, se preenchida) ou badge "Pendente" se não, com link para a tela de detalhe.
- **`src/routes/app.produtos.$id.tsx`** (nova rota): edita nome/descrição do produto; lista todas as Offers (cards: nome interno, preço, status ativa/pendente, botão "Gerar link" que navega pra `LinkEditor` com `priceMode: 'offer'` e `offerId` pré-preenchidos); botão "Nova oferta" abre formulário inline (nome interno + preço).
- **`src/components/app/LinkEditor.tsx`**: o dropdown de produto (`priceMode === 'product'`) é trocado por dropdown de Offer — lista todas as Offers ativas do usuário (`listarOffersAtivasFn`, nova server function que não filtra por produto, simplificando o seletor pra 1 nível em vez de 2).

## Testes

- `src/services/product.test.ts`: criação cria Offer "Padrão" pendente; `criarOffer` rejeita `billingType: 'recurring'`; `atualizarOffer` ativa Offer ao preencher preço; listagem ordenada.
- `src/services/checkout-resolver.test.ts`: slug com Offer ativa resolve `{ link, product, offer }`; Offer inativa lança `OFFER_INACTIVE`; link `fixed`/`open` (sem offer) retorna `{ link, product: null, offer: null }`; slug inexistente lança `NotFoundError`.
- `src/services/payment-link-checkout.test.ts`: estende para cobrir `priceMode: 'offer'`, substituindo os testes atuais de `priceMode: 'product'` (que deixam de existir).
- Migração: verificação manual via `psql` contra dump de dados de teste — confirma 1 Offer por produto pré-existente, `payment_links` repontuados sem linha órfã, contagem de linhas antes/depois bate.
