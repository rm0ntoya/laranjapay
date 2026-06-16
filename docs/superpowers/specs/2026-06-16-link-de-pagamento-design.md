# Sistema de Link de Pagamento — Design

**Data:** 2026-06-16
**Status:** Aprovado (modo autônomo — usuário delegou decisões)

## Goal

Vendedores cadastram produtos, geram links de pagamento PIX com checkout de marca personalizável (banner + cores), opcionalmente repassam a taxa ao comprador, definem validade e limite de uso do link, e oferecem cupons de desconto. O checkout público gera um QR PIX pela infra BSPay existente; o webhook credita o ledger do vendedor.

## Princípios de segurança (não-negociáveis)

Herdados da constraint do projeto: **toda decisão de saldo, valor, taxa, desconto e cupom é feita no servidor**. O cliente nunca informa valores finais nem o `userId`. Especificamente:

1. Cálculo de preço, taxa, desconto e líquido: 100% server-side (domain puro + serviço).
2. Toda server fn de vendedor é escopada por `context.userId` (do middleware de auth), nunca do input.
3. Checkout público expõe o mínimo: título, descrição, banner, cores, preço de exibição, modo. Nunca `userId`, custo interno, nem dados de outros pagamentos.
4. IDs públicos são inadivinháveis: `slug` (nanoid 12+) para o link, `uuid` para a cobrança do checkout.
5. Upload de banner: whitelist de mime (`image/png`, `image/jpeg`, `image/webp` — **sem SVG**, evita XSS), teto de 1 MB, apenas o dono. Servido com `Content-Type` seguro e cache imutável.
6. Cupom: validação (ativo, não expirado, dentro do limite, escopo correto) e incremento de `redeemedCount` atômicos dentro da transação de criação da cobrança.
7. Validade (`expiresAt`) e limite de uso (`maxUses`) do link reavaliados atomicamente no momento de criar a cobrança.
8. Checkout público é rate-limited por IP.

## Arquitetura

Reaproveita a infra de cobrança PIX existente (`cobrancas` + `bspay.createQrCode` + `processCobrancaWebhook` + `creditCashIn`). Um checkout pago é uma cobrança comum cujo `userId` é o do vendedor dono do link; o webhook já credita `cob.userId`. Adicionamos a tabela `link_payments` ligando cobrança ↔ link ↔ cupom, e estendemos `processCobrancaWebhook` para, na mesma transação do crédito, marcar o `link_payment` como pago e incrementar `usedCount`/`redeemedCount`.

Camadas (seguindo o padrão do projeto):
- **domain/** — funções puras testáveis (slug, cores, math de cupom e taxa). Sem I/O.
- **services/** — regras de negócio + acesso a banco (Drizzle). Recebem `db` por parâmetro.
- **lib/api/*.functions.ts** — `createServerFn` com `authMiddleware` (vendedor) ou público (checkout). Derivam `userId` do `context`. Import dinâmico de módulos server-only no `.handler`.
- **routes/** — páginas TanStack (app do vendedor + checkout público) e rota de API para servir asset.

## Modelo de dados (novas tabelas)

### `link_assets` — imagens self-hosted (banner / imagem de produto)
| coluna | tipo | nota |
|---|---|---|
| id | uuid pk | |
| userId | uuid → users | dono |
| mime | text notNull | whitelist png/jpeg/webp |
| sizeBytes | integer notNull | ≤ 1.048.576 |
| data | bytea notNull | bytes da imagem |
| createdAt | timestamptz default now | |

Servida por `GET /api/link-asset/$id` com `Content-Type: <mime>` e `Cache-Control: public, max-age=31536000, immutable`.

### `products` — catálogo do vendedor
| coluna | tipo | nota |
|---|---|---|
| id | uuid pk | |
| userId | uuid → users | |
| name | text notNull | |
| description | text | |
| priceCents | bigint notNull | > 0 |
| imageAssetId | uuid → link_assets | nullable |
| active | boolean default true | |
| archivedAt | timestamptz | soft delete |
| createdAt, updatedAt | timestamptz | |

Índice: `(userId, createdAt)`.

### `payment_links`
| coluna | tipo | nota |
|---|---|---|
| id | uuid pk | |
| userId | uuid → users | |
| slug | text unique notNull | nanoid 12, URL-safe |
| title | text notNull | |
| description | text | |
| priceMode | enum('fixed','open','product') | |
| productId | uuid → products | nullable (modo product) |
| amountCents | bigint | nullable (modo fixed) |
| minAmountCents | bigint | nullable (modo open) |
| maxAmountCents | bigint | nullable (modo open) |
| feeMode | enum('absorb','pass') default 'absorb' | repassar taxa |
| bannerAssetId | uuid → link_assets | nullable |
| primaryColor | text default '#10b981' | `^#[0-9a-fA-F]{6}$` |
| accentColor | text default '#0ea5e9' | idem |
| collectPayerName | boolean default true | |
| expiresAt | timestamptz | nullable = sem validade |
| maxUses | integer | nullable = ilimitado (pagamentos com sucesso) |
| usedCount | integer notNull default 0 | |
| status | enum('active','paused') default 'active' | |
| createdAt, updatedAt | timestamptz | |

Índices: `(userId, createdAt)`, `unique(slug)`.

### `coupons`
| coluna | tipo | nota |
|---|---|---|
| id | uuid pk | |
| userId | uuid → users | |
| paymentLinkId | uuid → payment_links | nullable = vale p/ qualquer link do vendedor |
| code | text notNull | normalizado UPPER |
| discountType | enum('percent','fixed') | |
| discountValue | integer notNull | percent→bps (1500=15%); fixed→cents |
| maxRedemptions | integer | nullable = ilimitado |
| redeemedCount | integer notNull default 0 | |
| expiresAt | timestamptz | nullable |
| active | boolean default true | |
| createdAt | timestamptz | |

Índices: `unique(userId, code)`, `(paymentLinkId)`.

### `link_payments` — uma linha por checkout que gerou cobrança
| coluna | tipo | nota |
|---|---|---|
| id | uuid pk | |
| paymentLinkId | uuid → payment_links | |
| cobrancaId | uuid → cobrancas unique | |
| couponId | uuid → coupons | nullable |
| payerName | text | nullable |
| grossAmountCents | bigint notNull | o que o comprador paga (face do QR) |
| discountCents | bigint notNull default 0 | |
| status | enum('pending','paid','expired') default 'pending' | espelha a cobrança |
| createdAt | timestamptz | |

Índice: `(paymentLinkId, createdAt)`.

### Extensão de `cobrancas`
Adicionar `paymentLinkId uuid` nullable (FK → payment_links) para relatório/associação direta. O bookkeeping de pagamento usa `link_payments.cobrancaId`.

## Domínio (funções puras)

### `src/domain/payment-link.ts`
- `generateSlug(): string` — nanoid alfabeto URL-safe `[0-9a-zA-Z]`, 12 chars.
- `isValidHexColor(s: string): boolean` — `^#[0-9a-fA-F]{6}$`.
- `resolveBasePriceCents(input): number` — dado `priceMode` + (amount/product price/buyer amount + min/max), retorna o preço-base antes do cupom. Clampa modo `open` a `[min,max]`; lança em fora-de-faixa.

### `src/domain/coupon.ts`
- `normalizeCouponCode(raw: string): string` — trim + UPPER + remove espaços.
- `computeDiscountCents(baseCents, discountType, discountValue): number`
  - percent: `floor(baseCents * bps / 10000)`
  - fixed: `min(fixedCents, baseCents - 1)` (nunca zera/inverte o preço)
  - resultado clamp `[0, baseCents-1]`.

### Taxa (reusa `src/domain/fee/fee-engine.ts`)
Base após cupom = `baseCents - discountCents` (> 0 garantido).
- **absorb**: `cashInFace(base)` → comprador paga `base`; vendedor recebe `base - fee`.
- **pass**: `cashInNet(base)` → comprador paga face `G` tal que `G - fee(G) = base`; vendedor recebe `base`.

A cobrança grava `valorBaseCents = payerPaysCents` (valor do QR), `taxaCents = fee`, `liquidoCents = net` — semântica idêntica à cobrança atual.

## Serviços

### `src/services/link-asset.ts`
- `uploadAsset(db, { userId, mime, bytes })` — valida mime ∈ whitelist e `bytes.length ≤ 1MB`; insere; retorna `{ id }`.
- `getAsset(db, id)` — retorna `{ mime, data }` ou null.

### `src/services/product.ts`
- `criarProduto`, `listarProdutos`, `atualizarProduto`, `arquivarProduto` — todos escopados por `userId`; preço > 0.

### `src/services/coupon.ts`
- CRUD escopado por `userId` (`unique(userId,code)` → `ConflictError`).
- `validateCoupon(tx, { userId, paymentLinkId, code, baseCents })` — retorna `{ coupon, discountCents }` ou lança `DomainError` (`COUPON_INVALID|COUPON_EXPIRED|COUPON_EXHAUSTED|COUPON_NOT_APPLICABLE`). Usada dentro da transação do checkout.

### `src/services/payment-link.ts`
- CRUD do link escopado por `userId`; valida cores, modo de preço coerente, gera `slug` único (retry em colisão).
- `getCheckoutView(db, slug)` — dados públicos do link + preço de exibição; null se inexistente; flag `expired`/`paused`/`exhausted`.
- `criarCheckoutCobranca(db, bspay, { slug, payerName?, amountCents?, couponCode? })` — **núcleo transacional**:
  1. Carrega link ativo; valida status/expiração/`usedCount < maxUses` (re-check atômico).
  2. Resolve `baseCents` (`resolveBasePriceCents`).
  3. Se cupom: `validateCoupon` → `discountCents`.
  4. `baseAfter = baseCents - discountCents` (> 0).
  5. Taxa por `feeMode` → `payerPays/fee/net`.
  6. Insere `cobranca` (userId = link.userId, `paymentLinkId`, expira em 30 min).
  7. `bspay.createQrCode({ amountCents: payerPays, externalId: cobranca.id, payer })`.
  8. Insere `link_payment` (pending) ligando cobrança+cupom+gross+discount.
  9. Retorna `{ cobrancaId, qrCode, valorExibicao }`.
- `getCheckoutStatus(db, cobrancaId)` — retorna `{ status }` da cobrança (público; id é uuid inadivinhável).

### Extensão `src/services/cobranca.ts`
Em `processCobrancaWebhook`, dentro da transação existente, após marcar a cobrança `paid`:
- Busca `link_payment` por `cobrancaId`. Se existir e ainda `pending`:
  - marca `paid`;
  - `UPDATE payment_links SET usedCount = usedCount + 1 WHERE id = ...`;
  - se `couponId`: `UPDATE coupons SET redeemedCount = redeemedCount + 1 WHERE id = ...`.
Idempotente: guardado pelo dedupe de webhook + `cobranca.status` + `link_payment.status`.

## API (server fns)

### `src/lib/api/product.functions.ts` (auth)
`criarProdutoFn`, `listarProdutosFn`, `atualizarProdutoFn`, `arquivarProdutoFn`.

### `src/lib/api/coupon.functions.ts` (auth)
`criarCupomFn`, `listarCuponsFn`, `atualizarCupomFn`, `excluirCupomFn`.

### `src/lib/api/link-asset.functions.ts` (auth)
`uploadAssetFn({ mime, dataBase64 })` — decodifica, valida, chama serviço. Retorna `{ id, url }`.

### `src/lib/api/payment-link.functions.ts`
Auth (vendedor): `criarLinkFn`, `atualizarLinkFn`, `listarLinksFn`, `getLinkFn`, `pausarLinkFn`, `ativarLinkFn`, `excluirLinkFn`.
Público (sem auth middleware): `getCheckoutFn({ slug })`, `criarCheckoutCobrancaFn({ slug, payerName?, amountCents?, couponCode? })` (rate-limit IP), `getCheckoutStatusFn({ cobrancaId })`.

### Rota de API: `src/routes/api/link-asset.$id.ts`
`GET` → bytes do asset com mime + cache imutável.

## Rotas / UI

### Vendedor (dentro do AppShell)
- `/app/links` — stats (total, ativos, pagamentos, recebido) + busca + lista (status, nº pagamentos, recebido, copiar link, pausar/ativar, abrir editor) + botão "Novo link". Substitui o mock atual (remove `EmBreveOverlay`).
- `/app/links/novo` e `/app/links/$linkId` — editor: aba **Preço** (fixed/open/product + toggle "Repassar taxa ao cliente" com preview do que cada lado recebe), aba **Aparência** (upload de banner + seletor de cores com **preview ao vivo do checkout**), aba **Regras** (validade, limite de uso, coletar nome), aba **Cupons** (CRUD de cupons do link). Salvar via server fns.
- `/app/produtos` — CRUD de produtos (nome, descrição, preço, imagem).

### Checkout público (fora do AppShell, sem auth)
- `/pay/$slug` — renderiza com banner + cores do link. Mostra título, descrição, preço (com nota de taxa conforme `feeMode`). Form: nome (se `collectPayerName`), valor (se `open`), cupom (opcional, com botão "Aplicar" que mostra desconto). Botão "Pagar com PIX" → cria cobrança → exibe QR + copia-e-cola → faz polling do status → tela de sucesso com comprovante. Estados: pausado/expirado/esgotado → mensagem amigável, sem permitir pagamento.

## Tratamento de erros
- Domínio/serviço lançam `DomainError`/`ConflictError`/`NotFoundError` (padrão do projeto) com `code` estável; as server fns propagam; a UI mapeia `code → mensagem pt-BR`.
- Checkout: erros de cupom mostrados inline; erros de PIX → "não foi possível gerar o pagamento, tente novamente".

## Testes
- **Domain (unit):** slug (formato/tamanho), `isValidHexColor`, `resolveBasePriceCents` (3 modos + clamp/fora-de-faixa), `normalizeCouponCode`, `computeDiscountCents` (percent/fixed/clamp), modos de taxa absorb/pass (via fee-engine).
- **Services (integração, test DB):** authz de CRUD (não vaza entre usuários), upload (mime/size), checkout criando cobrança nos 3 modos × 2 fee modes, cupom válido/expirado/esgotado/escopo, validade/maxUses bloqueando, atomicidade de `redeemedCount`/`usedCount`.
- **Webhook:** pagamento marca `link_payment` pago + incrementa contadores + idempotente (reentrega não duplica).

## Fora de escopo (YAGNI)
- Blob/CDN externo (Vercel Blob) — usamos `link_assets` em bytea; pode migrar depois.
- Parcelamento/cartão — só PIX.
- Webhooks de saída para o vendedor — futuro.
- Multi-moeda — só BRL.
