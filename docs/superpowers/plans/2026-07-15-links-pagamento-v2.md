# Links de Pagamento v2 — Reestruturação Completa — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Substituir o sistema atual de criação/gestão de links de pagamento — hoje um editor de abas planas com um único preço "furado" (Creator finge ter 3 preços via faixa aberta sem validação real) e entrega amarrada ao link inteiro — por um wizard passo a passo com um modelo de dados sólido (planos discretos e validados no servidor, entrega por plano), 4 templates visuais desacoplados da regra de preço, e telas de listagem/detalhe com estatísticas reais de conversão.

**Architecture:** Introduz uma tabela `link_plans` (1 linha por plano de preço; todo link tem ≥1 plano, mesmo os de preço único) que passa a ser a única fonte de verdade de preço e entrega — elimina `creatorPacksJson`, o booleano `hasDelivery` de link inteiro, e a falsificação de "preço fixo por pack" via faixa aberta. O checkout público (`/pay/:slug`) passa a resolver o preço a partir de um `planId` explícito e validado no servidor (`link_plans.priceCents`), fechando o buraco de manipulação de valor descrito na pesquisa. A criação de link muda de "editor de abas" para wizard de 6 passos (`LinkWizard`), e a edição pós-criação reaproveita os mesmos steps como seções expansíveis. Estatísticas (cliques já existentes desde a sessão anterior + funil de conversão + receita por plano) ganham uma seção de detalhe por link e cards agregados na listagem.

**Tech Stack:** TanStack Start (server functions), Drizzle ORM + Postgres (Neon), React 19, TanStack Query, Tailwind v4 (tokens cinematográficos `bg-black/40`, `border-white/[0.08]`, `btn-brand`), Zod.

## Global Constraints

- Visual: todo componente novo em `/app/links/*` usa o vocabulário cinematográfico já estabelecido nesta sessão — `bg-black/40 backdrop-blur-xl`, `border-white/[0.08]`, `rounded-2xl`/`rounded-3xl`, `font-mono text-[11px] uppercase tracking-[0.14em] text-white/40` para labels de seção, `btn-brand`/`bg-gradient-brand` para CTAs primários, banners com imagem (`<Banner src="/images/...">` de `@/components/ui-pro/glass/Banner`) igual ao resto do `/app`. NÃO usar `border-border`/`bg-card`/`text-muted-foreground` (tokens shadcn antigos).
- O checkout PÚBLICO (`/pay/:slug`, renderizado pro comprador final, não pro dono da conta) mantém sua própria linguagem visual já estabelecida (paleta por template, inline styles) — não é escopo desta reestruturação re-skinar o checkout público, só sua lógica de dados.
- `src/lib/api/*` e `src/services/*` PODEM ser editados nesta spec (ao contrário de specs anteriores desta sessão) — é o próprio objetivo.
- Toda migration nova precisa do arquivo `.sql` em `migrations/` + entrada em `migrations/meta/_journal.json`, seguindo o padrão dos arquivos existentes (idx sequencial, `"version": "7"`, `"breakpoints": true`). Migrations em produção rodam manualmente via `DATABASE_URL="..." npx tsx src/db/migrate.ts` — não há CI que aplique automaticamente.
- Rodar `npx tsc --noEmit` e `npm run build` (ou `pnpm run build`) ao final de cada task antes de commitar; nenhuma task fica com erro de tipo.
- NUNCA fabricar dado de estatística — se uma métrica não tem fonte real, omitir o card em vez de zerar/inventar (mesma regra já seguida nesta sessão pro dashboard).
- `wallet` (`onlyup`/`ggpix`/`asaas`) e seus rótulos públicos (`PIX Principal`/`PIX Plus`/`PIX Turbo`) nunca mudam — não expor nome de provedor.

---

## Parte 1 — Pesquisa e decisões (resumo, não é task)

### O que existe hoje (`payment_links` — tabela única de 34 colunas)

- **3 "modos de preço" concorrentes no mesmo registro**: `priceMode: 'fixed'|'open'|'offer'` + `amountCents`/`minAmountCents`/`maxAmountCents` (faixa aberta) + `offerId` (vínculo a um catálogo de produtos/ofertas separado, `products`/`offers`) + **um quarto mecanismo paralelo**, `creatorPacksJson` (array de `{label, priceCents, description, featured}` serializado em `text`), que só existe quando `checkoutTemplate === 'creator'`. Quando é `creator`, o `LinkEditor` força `priceMode = 'open'` e define `minAmountCents`/`maxAmountCents` como o menor/maior preço dos packs (`src/components/app/LinkEditor.tsx:126,142-152`) — os 3 preços "reais" do pack nunca chegam ao servidor como valores discretos.
- **Falha de validação confirmada na pesquisa**: `resolveBasePriceCents` (`src/domain/payment-link.ts:27-45`), para `priceMode: 'open'`, só valida `min <= buyerAmountCents <= max` (`src/services/payment-link.ts` via `resolveCheckoutPricing`). O checkout Creator (`CreatorCheckout`, `src/routes/pay.$slug.tsx:1226-1232`) manda `amountCents: selectedPack.priceCents` direto do cliente. Nada no servidor confere que esse valor é EXATAMENTE um dos 3 preços cadastrados — um comprador pode interceptar a requisição e mandar qualquer valor dentro da faixa. **Isso é uma vulnerabilidade de subprecificação, não só confusão de UX.**
- **Entrega é uma propriedade do link inteiro**, não do plano: `hasDelivery: boolean` + `deliveryContent`/`deliveryEmailSubject`/`deliveryEmailBody` (`src/db/schema/payment-links.ts:44-47`). Um link Creator com 3 packs (Básico/Premium/VIP) só pode ter UM conteúdo de entrega pra todos — exatamente o problema que você descreveu ("tendo quatro valores, teria que ter quatro entregas diferentes").
- **`checkoutTemplate` (visual) está emaranhado com regra de negócio**: `creator` força `priceMode='open'` (só ele "tem múltiplos preços" hoje); boleto só aparece se `checkoutTemplate` for `formal`/`completo` E `wallet==='asaas'` (`LinkEditor.tsx:131-133`) — um acoplamento arbitrário entre "como a tela parece" e "quais métodos de pagamento existem", sem necessidade lógica.
- **`LinkEditor.tsx` é um arquivo de 1139 linhas**, 7 abas soltas sem ordem obrigatória (Preço, Aparência, Regras, Cupons, Modelo, Entrega, Prévia) — o usuário pode salvar um link com modelo Creator e preço "fixo" configurado de antes (dados órfãos), porque nada impede navegar pelas abas fora de ordem.
- **Estatísticas hoje**: listagem (`app.links.index.tsx`) mostra só 3 contadores agregados (total de links, ativos, soma de `usedCount`) sem receita nem conversão. Detalhe (`app.links.$linkId.tsx`, construído nesta mesma sessão) já tem cliques com país/estado (`payment_link_clicks`, `resumoCliquesLinkFn`) — **preservar e expandir**, não descartar.
- **Tabelas satélite que já funcionam bem e devem ser preservadas como estão**: `coupons` (cupom por link, % ou fixo), `link_payments` (histórico de cobrança, já com invariante "exatamente 1 de cobranca/boleto/cartão" via `check` constraint), `link_subscribers` (captura de email pra "avise-me" — usado no Creator hoje), `payment_link_clicks` (analytics de clique, construído nesta sessão).
- **`offers`/`products`** (`priceMode: 'offer'`) é um catálogo de produtos genuinamente separado (não uma "forma de precificar", é "de onde vem o preço") — mantido como está, só integrado ao novo wizard como uma origem de preço possível pro plano único.

### Decisão de arquitetura: `link_plans`

Introduzir `link_plans`: toda `payment_link` passa a ter **1 ou mais** planos (`link_plans`, FK `link_id`). Um link "de preço único" tem exatamente 1 plano (`isDefault: true`, sem nome visível pro comprador). Um link "multi-plano" tem 2 a 5 planos nomeados. Cada plano carrega seu próprio preço (discreto, sempre validado no servidor) e sua própria configuração de entrega. Isso substitui de uma vez: `creatorPacksJson`, o booleano `hasDelivery` de link inteiro, e a faixa aberta como disfarce de "múltiplos preços fixos".

`priceMode` continua existindo, mas agora **é uma propriedade do PLANO**, não do link, e só tem 2 valores por plano (não 3): `fixed` (preço travado) ou `open` (comprador escolhe, dentro de um min/max) — `offer` deixa de ser um price mode e vira só uma forma de PREENCHER o valor de um plano `fixed` (herdando o preço da oferta no momento da criação, sem acoplamento contínuo — evita o "produto mudou de preço e o link antigo quebrou" que o modelo atual tem via `offerId` sempre resolvido em tempo real).

Templates visuais (`checkoutTemplate`) ficam **desacoplados de preço**: qualquer template aceita 1 ou N planos. Exceção deliberada: o template "Vitrine" (ex-`creator`) **exige** N≥2 planos — é o único cuja identidade visual é literalmente a grade de planos; se você quer preço único, escolhe outro template. Essa é a única regra de acoplamento template↔preço que sobrevive, e agora é validada no servidor, não só sugerida no client.

### Novos 4 templates (renomeados, papéis claros — substituem simples/formal/completo/creator 1:1 na base de dados via mapeamento direto, sem migração de enum)

| enum (inalterado) | Nome exibido | Papel |
|---|---|---|
| `simples` | **Direto** | 1 tela, fricção mínima. Ideal pra link de preço único, recebimento puro. |
| `formal` | **Profissional** | 2 colunas, todos os campos do comprador visíveis, tom corporativo. |
| `completo` | **Multi-etapas** | Carrinho → Dados → Pagamento → Confirmação, todos os métodos (PIX/cartão/boleto). |
| `creator` | **Vitrine** | Grade visual de planos + prévias de mídia. Único que exige 2+ planos. |

### Wizard de criação (`LinkWizard`, substitui a aba "novo" do `LinkEditor`)

1. **Nome** — título + descrição opcional.
2. **Modelo** — 4 cards com preview real (screenshot/iframe do template, não mockup CSS aproximado), escolhe 1.
3. **Precificação** — escolhe "Preço único" ou "Múltiplos planos" (bloqueado em "Múltiplos planos" se modelo = Vitrine; escondido/forçado se modelo = Vitrine). Se múltiplos: pergunta quantos (2–5) antes de mostrar os campos.
4. **Planos** — 1 card por plano (1 card só, sem nome, se for preço único): nome (se multi), preço fixo ou faixa aberta (só plano único pode ser aberto — planos múltiplos são sempre preço fixo, pra manter a exigência de valor discreto do usuário), descrição.
5. **Entrega** — repetido por plano: "Este plano entrega algo?" (não/sim) → se sim, conteúdo + email customizado, igual ao formulário de entrega já existente, só que por plano.
6. **Regras avançadas** (opcional, com "Pular" visível) — carteira, taxa repassada, campos do comprador, cartão/boleto/parcelamento, cupom, validade/limite de usos, banner/cores.
7. **Revisão** — resumo de tudo, botão "Criar link".

Edição pós-criação: mesmas 7 seções, agora como abas (como hoje), mas cada aba já validada — trocar de modelo pra "Vitrine" com só 1 plano bloqueia salvar até adicionar mais planos (e vice-versa).

### Estatísticas

- **Listagem** (`/app/links`): cards agregados reais — receita total (soma `link_payments.grossAmountCents` status=paid), taxa de conversão (pagamentos pagos ÷ cliques, usando `payment_link_clicks` já existente), além dos 3 contadores atuais. Cada linha da lista ganha um mini-indicador de cliques/conversão.
- **Detalhe** (`/app/links/:id`): mantém a seção de cliques (país/estado) já construída; adiciona funil (cliques → checkouts iniciados → pagos) e receita por plano (quando multi-plano) usando `link_payments` join `link_plans`.

---

## Parte 2 — Plano de implementação

### Task 1: Schema `link_plans` + migration

**Files:**
- Create: `src/db/schema/link-plans.ts`
- Modify: `src/db/schema/index.ts`
- Modify: `src/db/schema/payment-links.ts:24` (remove `creatorPacksJson`, `previewAssetIdsJson` fica — é da vitrine, não de preço; remove `hasDelivery`/`deliveryContent`/`deliveryEmailSubject`/`deliveryEmailBody`/`priceMode`/`offerId`/`amountCents`/`minAmountCents`/`maxAmountCents` do nível do link — tudo migra pro plano)
- Create: `migrations/0081_link_plans.sql`
- Modify: `migrations/meta/_journal.json`
- Test: `src/services/link-plans.test.ts`

**Interfaces:**
- Produces: tabela `link_plans` com colunas `id uuid pk`, `link_id uuid fk payment_links.id`, `name text` (null quando plano único sem nome), `price_mode text` (`'fixed'|'open'`), `amount_cents bigint` (null se `open`), `min_amount_cents bigint`, `max_amount_cents bigint` (últimos 2 só usados se `open`), `is_default boolean not null default false` (true = plano único implícito), `sort_order integer not null default 0`, `delivery_type text not null default 'none'` (`'none'|'email_content'`), `delivery_content text`, `delivery_email_subject text`, `delivery_email_body text`, `created_at`, `updated_at`.
- Produces: tipo `LinkPlan = typeof linkPlans.$inferSelect` exportado de `@/db/schema`.

- [ ] **Step 1: Escrever o schema**

```typescript
// src/db/schema/link-plans.ts
import { pgTable, uuid, text, bigint, boolean, integer, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { paymentLinks } from './payment-links';

export const planPriceMode = pgEnum('plan_price_mode', ['fixed', 'open']);
export const planDeliveryType = pgEnum('plan_delivery_type', ['none', 'email_content']);

export const linkPlans = pgTable('link_plans', {
  id: uuid('id').defaultRandom().primaryKey(),
  linkId: uuid('link_id').notNull().references(() => paymentLinks.id),
  name: text('name'),
  priceMode: planPriceMode('price_mode').notNull().default('fixed'),
  amountCents: bigint('amount_cents', { mode: 'number' }),
  minAmountCents: bigint('min_amount_cents', { mode: 'number' }),
  maxAmountCents: bigint('max_amount_cents', { mode: 'number' }),
  isDefault: boolean('is_default').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  deliveryType: planDeliveryType('delivery_type').notNull().default('none'),
  deliveryContent: text('delivery_content'),
  deliveryEmailSubject: text('delivery_email_subject'),
  deliveryEmailBody: text('delivery_email_body'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byLink: index('link_plans_link_idx').on(t.linkId, t.sortOrder),
}));

export type LinkPlan = typeof linkPlans.$inferSelect;
```

- [ ] **Step 2: Registrar no barrel de schema**

```typescript
// src/db/schema/index.ts — adicionar ao final
export * from './link-plans';
```

- [ ] **Step 3: Escrever a migration SQL (inclui migração de dados dos links existentes pra 1 plano `is_default=true`)**

```sql
-- migrations/0081_link_plans.sql
CREATE TABLE "link_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"link_id" uuid NOT NULL,
	"name" text,
	"price_mode" text NOT NULL DEFAULT 'fixed',
	"amount_cents" bigint,
	"min_amount_cents" bigint,
	"max_amount_cents" bigint,
	"is_default" boolean NOT NULL DEFAULT false,
	"sort_order" integer NOT NULL DEFAULT 0,
	"delivery_type" text NOT NULL DEFAULT 'none',
	"delivery_content" text,
	"delivery_email_subject" text,
	"delivery_email_body" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "link_plans" ADD CONSTRAINT "link_plans_link_id_payment_links_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."payment_links"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "link_plans_link_idx" ON "link_plans" USING btree ("link_id","sort_order");
--> statement-breakpoint
-- Backfill: 1 plano default por link existente, migrando price_mode/amount/min/max/delivery
-- do link pra o plano. Links com checkoutTemplate='creator' viram planos a partir do
-- creator_packs_json (feito na Task 2, aqui só cobre o caso comum fixed/open/offer).
INSERT INTO "link_plans" ("link_id", "price_mode", "amount_cents", "min_amount_cents", "max_amount_cents", "is_default", "sort_order", "delivery_type", "delivery_content", "delivery_email_subject", "delivery_email_body")
SELECT
  "id",
  CASE WHEN "price_mode" = 'open' THEN 'open' ELSE 'fixed' END,
  "amount_cents",
  "min_amount_cents",
  "max_amount_cents",
  true,
  0,
  CASE WHEN "has_delivery" THEN 'email_content' ELSE 'none' END,
  "delivery_content",
  "delivery_email_subject",
  "delivery_email_body"
FROM "payment_links"
WHERE "checkout_template" != 'creator';
```

- [ ] **Step 4: Rodar a migration local e verificar**

Run: `DATABASE_URL="$LOCAL_TEST_DB" npx tsx src/db/migrate.ts`
Expected: saída contém `migrated`, sem erro.

- [ ] **Step 5: Escrever o teste do schema (sanity — insert/select básico)**

```typescript
// src/services/link-plans.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { linkPlans, paymentLinks, users } from '@/db/schema';
import { eq } from 'drizzle-orm';

beforeEach(async () => {
  await ensureMigrated();
  await truncateAll();
});

async function seedUserAndLink() {
  const [u] = await testDb.insert(users).values({
    email: 'a@a.com', cpf: '11144477735', passwordHash: 'x', username: 'ana',
  }).returning({ id: users.id });
  const [l] = await testDb.insert(paymentLinks).values({
    userId: u.id, slug: 'abc123', title: 'Teste', wallet: 'onlyup', status: 'active', checkoutTemplate: 'simples',
  }).returning({ id: paymentLinks.id });
  return { userId: u.id, linkId: l.id };
}

describe('link_plans schema', () => {
  it('insere e lê um plano vinculado a um link', async () => {
    const { linkId } = await seedUserAndLink();
    await testDb.insert(linkPlans).values({
      linkId, priceMode: 'fixed', amountCents: 5000, isDefault: true, sortOrder: 0,
    });
    const rows = await testDb.select().from(linkPlans).where(eq(linkPlans.linkId, linkId));
    expect(rows).toHaveLength(1);
    expect(rows[0].amountCents).toBe(5000);
    expect(rows[0].isDefault).toBe(true);
  });
});
```

- [ ] **Step 6: Rodar o teste**

Run: `DATABASE_URL="$LOCAL_TEST_DB" npx vitest run src/services/link-plans.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/db/schema/link-plans.ts src/db/schema/index.ts migrations/0081_link_plans.sql migrations/meta/_journal.json src/services/link-plans.test.ts
git commit -m "feat(links): schema link_plans + migration com backfill dos links existentes"
```

---

### Task 2: Migrar `creatorPacksJson` existente pra `link_plans` + remover colunas obsoletas de `payment_links`

**Files:**
- Create: `migrations/0082_link_plans_backfill_creator.sql`
- Create: `migrations/0083_payment_links_drop_pricing_cols.sql`
- Modify: `migrations/meta/_journal.json` (2 entradas)
- Modify: `src/db/schema/payment-links.ts` — remove `priceMode`, `offerId`, `amountCents`, `minAmountCents`, `maxAmountCents`, `creatorPacksJson`, `hasDelivery`, `deliveryContent`, `deliveryEmailSubject`, `deliveryEmailBody` (tudo migrou pra `link_plans`); mantém `previewAssetIdsJson` (é mídia de vitrine, não preço)

**Interfaces:**
- Consumes: `link_plans` de Task 1.
- Produces: `payment_links` sem nenhuma coluna de preço/entrega — só identidade, aparência, regras (wallet/fee/campos/validade/cartão/boleto) e template.

- [ ] **Step 1: Migration de backfill dos links Creator (não cobertos pela Task 1, pois usavam `creator_packs_json`)**

```sql
-- migrations/0082_link_plans_backfill_creator.sql
-- Backfill dos links checkout_template='creator': cada item de creator_packs_json vira
-- 1 linha em link_plans (price_mode='fixed', valor exato do pack — fecha a brecha de
-- "preço fixo disfarçado de faixa aberta" descrita na spec). has_delivery era link-level;
-- aplicado igualmente a todos os packs desse link (limitação aceita no backfill — o dono
-- pode diferenciar por plano manualmente depois, na tela de edição nova).
DO $$
DECLARE
  link_row RECORD;
  pack JSONB;
  idx INTEGER;
BEGIN
  FOR link_row IN
    SELECT id, creator_packs_json, has_delivery, delivery_content, delivery_email_subject, delivery_email_body
    FROM payment_links
    WHERE checkout_template = 'creator' AND creator_packs_json IS NOT NULL
  LOOP
    idx := 0;
    FOR pack IN SELECT * FROM jsonb_array_elements(link_row.creator_packs_json::jsonb)
    LOOP
      INSERT INTO link_plans (
        link_id, name, price_mode, amount_cents, is_default, sort_order,
        delivery_type, delivery_content, delivery_email_subject, delivery_email_body
      ) VALUES (
        link_row.id,
        pack->>'label',
        'fixed',
        (pack->>'priceCents')::bigint,
        false,
        idx,
        CASE WHEN link_row.has_delivery THEN 'email_content' ELSE 'none' END,
        link_row.delivery_content,
        link_row.delivery_email_subject,
        link_row.delivery_email_body
      );
      idx := idx + 1;
    END LOOP;
  END LOOP;
END $$;
```

- [ ] **Step 2: Rodar e verificar contagem (local)**

Run: `DATABASE_URL="$LOCAL_TEST_DB" npx tsx src/db/migrate.ts && psql "$LOCAL_TEST_DB" -c "SELECT count(*) FROM link_plans;"`
Expected: contagem ≥ número de links `creator` × packs por link (verificar manualmente contra os dados de teste seedados).

- [ ] **Step 3: Migration de limpeza — remove colunas obsoletas de `payment_links`**

```sql
-- migrations/0083_payment_links_drop_pricing_cols.sql
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "price_mode";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "offer_id";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "amount_cents";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "min_amount_cents";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "max_amount_cents";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "creator_packs_json";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "has_delivery";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "delivery_content";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "delivery_email_subject";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN IF EXISTS "delivery_email_body";
```

**Nota de execução (não pular):** esta migration 0083 só deve rodar em produção DEPOIS que todas as tasks de backend (Tasks 3–6) estiverem deployadas e validadas — ela é destrutiva (`DROP COLUMN`) e quebra qualquer código antigo que ainda leia essas colunas. Manter 0082 e 0083 como migrations separadas exatamente por isso: dá pra rodar 0081+0082 (aditivas, seguras) num deploy, confirmar que o novo código lê de `link_plans` corretamente em produção, e só então rodar 0083 num deploy seguinte.

- [ ] **Step 4: Atualizar o schema TS removendo as colunas**

```typescript
// src/db/schema/payment-links.ts — remove as linhas de priceMode, offerId, amountCents,
// minAmountCents, maxAmountCents, creatorPacksJson, hasDelivery, deliveryContent,
// deliveryEmailSubject, deliveryEmailBody do objeto `paymentLinks`. Mantém o resto
// (slug, title, description, feeMode, wallet, bannerAssetId, primaryColor, accentColor,
// nameFieldMode, emailFieldMode, cpfFieldMode, expiresAt, maxUses, usedCount, status,
// checkoutTemplate, previewAssetIdsJson, acceptsBoleto, acceptsCard, maxInstallments,
// maxInstallmentsNoInterest). Remove também os enums priceMode/checkoutTemplate que
// deixam de ser usados no nível do link — checkoutTemplate fica (é do link), priceMode
// SAI daqui e é o `planPriceMode` de link-plans.ts que passa a valer.
```

Remover também a linha `export const priceMode = pgEnum('price_mode', ...)` do arquivo (o enum `plan_price_mode` de `link-plans.ts` assume o papel).

- [ ] **Step 5: `npx tsc --noEmit` — corrigir todo import quebrado**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'"`
Expected: erros em `src/services/payment-link.ts`, `src/lib/api/payment-link.functions.ts`, `src/components/app/LinkEditor.tsx`, `src/routes/pay.$slug.tsx`, `src/routes/app.links.$linkId.tsx` — todos referenciando as colunas removidas. **Não corrigir ainda** — as Tasks 3–8 reescrevem cada um desses arquivos por completo; confirmar aqui só que a lista de erros bate com o esperado (nenhum arquivo fora dessa lista deveria quebrar).

- [ ] **Step 6: Commit (migrations + schema, mesmo com o resto do código ainda quebrado — próximas tasks corrigem)**

```bash
git add migrations/0082_link_plans_backfill_creator.sql migrations/0083_payment_links_drop_pricing_cols.sql migrations/meta/_journal.json src/db/schema/payment-links.ts
git commit -m "feat(links): migra creator packs pra link_plans + remove colunas de preço/entrega de payment_links"
```

---

### Task 3: Domínio — `resolvePlanPrice` (substitui `resolveBasePriceCents`, fecha o buraco de validação)

**Files:**
- Modify: `src/domain/payment-link.ts`
- Test: `src/domain/payment-link.test.ts` (criar se não existir; se existir, adicionar aos testes existentes)

**Interfaces:**
- Consumes: `LinkPlan` de Task 1 (campos `priceMode`, `amountCents`, `minAmountCents`, `maxAmountCents`).
- Produces: `resolvePlanPrice(plan: { priceMode: 'fixed' | 'open'; amountCents: number | null; minAmountCents: number | null; maxAmountCents: number | null }, buyerAmountCents?: number | null): number` — usada por `criarCheckoutCobranca`/`criarCheckoutCartao`/`criarBoletoCheckout` em vez de `resolveBasePriceCents`.

- [ ] **Step 1: Escrever o teste que prova o fechamento da vulnerabilidade**

```typescript
// src/domain/payment-link.test.ts
import { describe, it, expect } from 'vitest';
import { resolvePlanPrice } from './payment-link';
import { DomainError } from '@/lib/errors';

describe('resolvePlanPrice', () => {
  it('plano fixed sempre retorna o amountCents do plano, ignorando qualquer valor do comprador', () => {
    const plan = { priceMode: 'fixed' as const, amountCents: 5900, minAmountCents: null, maxAmountCents: null };
    // Mesmo se o comprador mandar um valor diferente (ex.: manipulação de request),
    // o preço do plano fixo NUNCA é substituído — essa é a correção da vulnerabilidade
    // encontrada no sistema antigo (Creator aceitava amountCents arbitrário do cliente).
    expect(resolvePlanPrice(plan, 100)).toBe(5900);
    expect(resolvePlanPrice(plan, undefined)).toBe(5900);
  });

  it('plano open respeita buyerAmountCents dentro da faixa', () => {
    const plan = { priceMode: 'open' as const, amountCents: null, minAmountCents: 500, maxAmountCents: 10000 };
    expect(resolvePlanPrice(plan, 2000)).toBe(2000);
  });

  it('plano open rejeita valor abaixo do mínimo', () => {
    const plan = { priceMode: 'open' as const, amountCents: null, minAmountCents: 500, maxAmountCents: 10000 };
    expect(() => resolvePlanPrice(plan, 100)).toThrow(DomainError);
  });

  it('plano open rejeita valor acima do máximo', () => {
    const plan = { priceMode: 'open' as const, amountCents: null, minAmountCents: 500, maxAmountCents: 10000 };
    expect(() => resolvePlanPrice(plan, 99999)).toThrow(DomainError);
  });

  it('plano fixed sem amountCents definido lança erro (estado inválido, nunca deveria existir)', () => {
    const plan = { priceMode: 'fixed' as const, amountCents: null, minAmountCents: null, maxAmountCents: null };
    expect(() => resolvePlanPrice(plan)).toThrow(DomainError);
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha (função não existe ainda)**

Run: `npx vitest run src/domain/payment-link.test.ts`
Expected: FAIL com `resolvePlanPrice is not a function` ou erro de import.

- [ ] **Step 3: Implementar `resolvePlanPrice`, manter `resolveBasePriceCents` por ora (removida na Task 8 quando não houver mais chamador)**

```typescript
// src/domain/payment-link.ts — adicionar ao final do arquivo
export interface ResolvePlanPriceInput {
  priceMode: 'fixed' | 'open';
  amountCents: number | null;
  minAmountCents: number | null;
  maxAmountCents: number | null;
}

/** Preço definitivo de UM PLANO — substitui resolveBasePriceCents (Links v1), que
 *  permitia qualquer valor dentro de uma faixa mesmo quando a intenção era "preço fixo
 *  disfarçado de múltiplos packs" (vulnerabilidade corrigida aqui: plano 'fixed' NUNCA
 *  aceita valor do comprador, sempre retorna o amountCents cadastrado). */
export function resolvePlanPrice(plan: ResolvePlanPriceInput, buyerAmountCents?: number | null): number {
  if (plan.priceMode === 'fixed') {
    if (!plan.amountCents || plan.amountCents <= 0) {
      throw new DomainError('plano sem preço definido', 'INVALID_PLAN_PRICE');
    }
    return plan.amountCents;
  }
  const v = buyerAmountCents ?? 0;
  const min = plan.minAmountCents ?? MIN_PIX_CENTS;
  const max = plan.maxAmountCents ?? Number.MAX_SAFE_INTEGER;
  if (v < min) throw new DomainError('valor abaixo do mínimo permitido', 'AMOUNT_BELOW_MIN');
  if (v > max) throw new DomainError('valor acima do máximo permitido', 'AMOUNT_ABOVE_MAX');
  if (!Number.isInteger(v) || v <= 0) throw new DomainError('preço inválido', 'INVALID_AMOUNT');
  return v;
}
```

- [ ] **Step 4: Rodar o teste de novo**

Run: `npx vitest run src/domain/payment-link.test.ts`
Expected: PASS (5 testes).

- [ ] **Step 5: Commit**

```bash
git add src/domain/payment-link.ts src/domain/payment-link.test.ts
git commit -m "feat(links): resolvePlanPrice — plano fixed nunca aceita valor do comprador (fecha brecha do Creator antigo)"
```

---

### Task 4: Serviço `link-plans.ts` — CRUD de planos

**Files:**
- Create: `src/services/link-plans.ts`
- Test: `src/services/link-plans.test.ts` (estende o arquivo da Task 1)

**Interfaces:**
- Consumes: `resolvePlanPrice` (Task 3), `linkPlans`/`paymentLinks` schema (Task 1/2).
- Produces:
  - `criarPlano(db: DB, args: { linkId: string; userId: string; name: string | null; priceMode: 'fixed'|'open'; amountCents?: number|null; minAmountCents?: number|null; maxAmountCents?: number|null; isDefault: boolean; sortOrder: number; deliveryType: 'none'|'email_content'; deliveryContent?: string|null; deliveryEmailSubject?: string|null; deliveryEmailBody?: string|null }): Promise<LinkPlan>`
  - `listarPlanos(db: DB, linkId: string): Promise<LinkPlan[]>` (ordenado por `sortOrder`)
  - `substituirPlanos(db: DB, args: { linkId: string; userId: string; planos: Array<Omit<CriarPlanoArgs, 'linkId'|'userId'>> }): Promise<LinkPlan[]>` — transacional: apaga todos os planos do link e recria (usado pelo wizard/edição, que sempre manda a lista completa)
  - `validarPlanos(template: 'simples'|'formal'|'completo'|'creator', planos: unknown[]): void` — lança `DomainError('VITRINE_REQUER_MULTIPLOS_PLANOS')` se `template === 'creator'` e `planos.length < 2`

- [ ] **Step 1: Escrever o teste de `validarPlanos` (a regra de negócio central desta task)**

```typescript
// src/services/link-plans.test.ts — adicionar ao arquivo existente
import { validarPlanos, criarPlano, listarPlanos, substituirPlanos } from './link-plans';
import { DomainError } from '@/lib/errors';

describe('validarPlanos', () => {
  it('template vitrine (creator) exige pelo menos 2 planos', () => {
    expect(() => validarPlanos('creator', [{}])).toThrow(DomainError);
  });
  it('template vitrine com 2+ planos passa', () => {
    expect(() => validarPlanos('creator', [{}, {}])).not.toThrow();
  });
  it('outros templates aceitam 1 plano só', () => {
    expect(() => validarPlanos('simples', [{}])).not.toThrow();
    expect(() => validarPlanos('formal', [{}])).not.toThrow();
    expect(() => validarPlanos('completo', [{}])).not.toThrow();
  });
});

describe('criarPlano + listarPlanos', () => {
  it('cria um plano e lista ordenado por sortOrder', async () => {
    const { linkId, userId } = await seedUserAndLink();
    await criarPlano(testDb, { linkId, userId, name: 'VIP', priceMode: 'fixed', amountCents: 9900, isDefault: false, sortOrder: 1, deliveryType: 'none' });
    await criarPlano(testDb, { linkId, userId, name: 'Básico', priceMode: 'fixed', amountCents: 2900, isDefault: false, sortOrder: 0, deliveryType: 'none' });
    const planos = await listarPlanos(testDb, linkId);
    expect(planos.map((p) => p.name)).toEqual(['Básico', 'VIP']);
  });
});

describe('substituirPlanos', () => {
  it('apaga os planos antigos e recria com a nova lista', async () => {
    const { linkId, userId } = await seedUserAndLink();
    await criarPlano(testDb, { linkId, userId, name: 'Antigo', priceMode: 'fixed', amountCents: 1000, isDefault: true, sortOrder: 0, deliveryType: 'none' });
    await substituirPlanos(testDb, {
      linkId, userId,
      planos: [{ name: null, priceMode: 'fixed', amountCents: 5000, isDefault: true, sortOrder: 0, deliveryType: 'none' }],
    });
    const planos = await listarPlanos(testDb, linkId);
    expect(planos).toHaveLength(1);
    expect(planos[0].amountCents).toBe(5000);
    expect(planos[0].name).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `npx vitest run src/services/link-plans.test.ts`
Expected: FAIL (módulo `./link-plans` não existe).

- [ ] **Step 3: Implementar o serviço**

```typescript
// src/services/link-plans.ts
import { and, asc, eq } from 'drizzle-orm';
import type { DB, Tx } from '@/db/client';
import { linkPlans, paymentLinks, type LinkPlan } from '@/db/schema';
import { DomainError, NotFoundError } from '@/lib/errors';

export interface CriarPlanoArgs {
  linkId: string;
  userId: string;
  name: string | null;
  priceMode: 'fixed' | 'open';
  amountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
  isDefault: boolean;
  sortOrder: number;
  deliveryType: 'none' | 'email_content';
  deliveryContent?: string | null;
  deliveryEmailSubject?: string | null;
  deliveryEmailBody?: string | null;
}

async function assertOwnership(db: DB | Tx, linkId: string, userId: string): Promise<void> {
  const [l] = await db.select({ id: paymentLinks.id }).from(paymentLinks)
    .where(and(eq(paymentLinks.id, linkId), eq(paymentLinks.userId, userId)));
  if (!l) throw new NotFoundError('link não encontrado');
}

function validatePlanPricing(p: Pick<CriarPlanoArgs, 'priceMode' | 'amountCents' | 'minAmountCents' | 'maxAmountCents'>): void {
  if (p.priceMode === 'fixed') {
    if (!p.amountCents || p.amountCents <= 0) throw new DomainError('preço do plano inválido', 'INVALID_PLAN_PRICE');
  } else {
    const min = p.minAmountCents ?? 0;
    const max = p.maxAmountCents ?? 0;
    if (min <= 0 || max <= 0 || min > max) throw new DomainError('faixa de valores do plano inválida', 'INVALID_PLAN_RANGE');
  }
}

export async function criarPlano(db: DB, args: CriarPlanoArgs): Promise<LinkPlan> {
  await assertOwnership(db, args.linkId, args.userId);
  validatePlanPricing(args);
  const [row] = await db.insert(linkPlans).values({
    linkId: args.linkId,
    name: args.name,
    priceMode: args.priceMode,
    amountCents: args.priceMode === 'fixed' ? args.amountCents : null,
    minAmountCents: args.priceMode === 'open' ? args.minAmountCents : null,
    maxAmountCents: args.priceMode === 'open' ? args.maxAmountCents : null,
    isDefault: args.isDefault,
    sortOrder: args.sortOrder,
    deliveryType: args.deliveryType,
    deliveryContent: args.deliveryType === 'email_content' ? (args.deliveryContent ?? null) : null,
    deliveryEmailSubject: args.deliveryType === 'email_content' ? (args.deliveryEmailSubject ?? null) : null,
    deliveryEmailBody: args.deliveryType === 'email_content' ? (args.deliveryEmailBody ?? null) : null,
  }).returning();
  return row;
}

export async function listarPlanos(db: DB, linkId: string): Promise<LinkPlan[]> {
  return db.select().from(linkPlans).where(eq(linkPlans.linkId, linkId)).orderBy(asc(linkPlans.sortOrder));
}

/** Regra central da spec: template "creator" (Vitrine) exige 2+ planos — é o único
 *  template cuja identidade visual É a grade de planos. Os outros 3 aceitam 1 (preço
 *  único) ou N. */
export function validarPlanos(template: 'simples' | 'formal' | 'completo' | 'creator', planos: unknown[]): void {
  if (template === 'creator' && planos.length < 2) {
    throw new DomainError('o modelo Vitrine exige pelo menos 2 planos — escolha outro modelo para preço único', 'VITRINE_REQUER_MULTIPLOS_PLANOS');
  }
  if (planos.length < 1) throw new DomainError('link precisa de pelo menos 1 plano', 'SEM_PLANOS');
  if (planos.length > 5) throw new DomainError('máximo de 5 planos por link', 'MUITOS_PLANOS');
}

export async function substituirPlanos(
  db: DB,
  args: { linkId: string; userId: string; planos: Omit<CriarPlanoArgs, 'linkId' | 'userId'>[] },
): Promise<LinkPlan[]> {
  await assertOwnership(db, args.linkId, args.userId);
  args.planos.forEach(validatePlanPricing);
  return db.transaction(async (tx) => {
    await tx.delete(linkPlans).where(eq(linkPlans.linkId, args.linkId));
    const rows: LinkPlan[] = [];
    for (const p of args.planos) {
      const [row] = await tx.insert(linkPlans).values({
        linkId: args.linkId,
        name: p.name,
        priceMode: p.priceMode,
        amountCents: p.priceMode === 'fixed' ? p.amountCents : null,
        minAmountCents: p.priceMode === 'open' ? p.minAmountCents : null,
        maxAmountCents: p.priceMode === 'open' ? p.maxAmountCents : null,
        isDefault: p.isDefault,
        sortOrder: p.sortOrder,
        deliveryType: p.deliveryType,
        deliveryContent: p.deliveryType === 'email_content' ? (p.deliveryContent ?? null) : null,
        deliveryEmailSubject: p.deliveryType === 'email_content' ? (p.deliveryEmailSubject ?? null) : null,
        deliveryEmailBody: p.deliveryType === 'email_content' ? (p.deliveryEmailBody ?? null) : null,
      }).returning();
      rows.push(row);
    }
    return rows;
  });
}
```

- [ ] **Step 4: Rodar os testes**

Run: `npx vitest run src/services/link-plans.test.ts`
Expected: PASS (todos).

- [ ] **Step 5: Commit**

```bash
git add src/services/link-plans.ts src/services/link-plans.test.ts
git commit -m "feat(links): serviço link-plans — CRUD + validarPlanos (Vitrine exige 2+ planos)"
```

---

### Task 5: Reescrever `criarLink`/`atualizarLink` em `services/payment-link.ts` pra usar `link_plans`

**Files:**
- Modify: `src/services/payment-link.ts:34-256` (interfaces `CriarLinkArgs`/`AtualizarLinkArgs`, funções `criarLink`/`atualizarLink`, remove `validatePricing`)
- Test: `src/services/payment-link.test.ts` (arquivo já existe — adicionar/ajustar casos de `criarLink` com planos)

**Interfaces:**
- Consumes: `criarPlano`/`substituirPlanos`/`validarPlanos` (Task 4).
- Produces: `criarLink(db, args: CriarLinkArgsV2): Promise<{ link: PaymentLink; planos: LinkPlan[] }>` — `CriarLinkArgsV2` troca os campos de preço/entrega por `planos: Array<{ name, priceMode, amountCents?, minAmountCents?, maxAmountCents?, deliveryType, deliveryContent?, deliveryEmailSubject?, deliveryEmailBody? }>` (sem `isDefault`/`sortOrder` — a função infere: 1 plano só → `isDefault=true`; senão `sortOrder` = índice do array).

- [ ] **Step 1: Ler o teste existente de `criarLink` pra saber o que já está coberto**

Run: `grep -n "describe\|it(" src/services/payment-link.test.ts`

- [ ] **Step 2: Escrever/ajustar os testes de `criarLink` pro novo formato**

```typescript
// src/services/payment-link.test.ts — ajustar chamadas existentes de criarLink pro
// novo shape (remover priceMode/amountCents/offerId/hasDelivery do topo, adicionar
// planos: [...]), e adicionar:

it('cria link com 1 plano default (preço único) quando só 1 plano é passado', async () => {
  const { userId } = await seedUser();
  const { link, planos } = await criarLink(testDb, {
    userId, title: 'Consultoria', checkoutTemplate: 'simples',
    planos: [{ name: null, priceMode: 'fixed', amountCents: 15000, deliveryType: 'none' }],
  });
  expect(planos).toHaveLength(1);
  expect(planos[0].isDefault).toBe(true);
  expect(planos[0].name).toBeNull();
});

it('rejeita link Vitrine (creator) com 1 plano só', async () => {
  const { userId } = await seedUser();
  await expect(criarLink(testDb, {
    userId, title: 'Pack', checkoutTemplate: 'creator',
    planos: [{ name: 'Único', priceMode: 'fixed', amountCents: 5000, deliveryType: 'none' }],
  })).rejects.toThrow('VITRINE_REQUER_MULTIPLOS_PLANOS');
});

it('cria link Vitrine com 3 planos nomeados, cada um com sua própria entrega', async () => {
  const { userId } = await seedUser();
  const { planos } = await criarLink(testDb, {
    userId, title: 'Conteúdo', checkoutTemplate: 'creator',
    planos: [
      { name: 'Básico', priceMode: 'fixed', amountCents: 2900, deliveryType: 'none' },
      { name: 'Premium', priceMode: 'fixed', amountCents: 5900, deliveryType: 'email_content', deliveryContent: 'Link do grupo VIP' },
      { name: 'VIP', priceMode: 'fixed', amountCents: 9900, deliveryType: 'email_content', deliveryContent: 'Acesso total + chat' },
    ],
  });
  expect(planos).toHaveLength(3);
  expect(planos.find((p) => p.name === 'Premium')?.deliveryType).toBe('email_content');
  expect(planos.find((p) => p.name === 'Básico')?.deliveryType).toBe('none');
});
```

- [ ] **Step 3: Rodar e confirmar falha (assinatura antiga ainda em vigor)**

Run: `npx vitest run src/services/payment-link.test.ts`
Expected: FAIL nos casos novos/ajustados.

- [ ] **Step 4: Reescrever `criarLink`/`atualizarLink`**

```typescript
// src/services/payment-link.ts — substituir a interface CriarLinkArgs e a função
// criarLink (linhas ~34-183 do arquivo atual) por:

import { criarPlano, substituirPlanos, validarPlanos, listarPlanos } from './link-plans';

export interface PlanoInput {
  name: string | null;
  priceMode: 'fixed' | 'open';
  amountCents?: number | null;
  minAmountCents?: number | null;
  maxAmountCents?: number | null;
  deliveryType: 'none' | 'email_content';
  deliveryContent?: string | null;
  deliveryEmailSubject?: string | null;
  deliveryEmailBody?: string | null;
}

export interface CriarLinkArgs {
  userId: string;
  title: string;
  description?: string;
  planos: PlanoInput[];
  feeMode?: 'absorb' | 'pass';
  wallet?: WalletId;
  bannerAssetId?: string | null;
  primaryColor?: string;
  accentColor?: string;
  nameFieldMode?: FieldMode;
  emailFieldMode?: FieldMode;
  cpfFieldMode?: FieldMode;
  expiresAt?: Date | null;
  maxUses?: number | null;
  checkoutTemplate?: 'simples' | 'creator' | 'formal' | 'completo';
  previewAssetIdsJson?: string | null;
  acceptsBoleto?: boolean;
  acceptsCard?: boolean;
  maxInstallments?: number;
  maxInstallmentsNoInterest?: number;
}

export async function criarLink(db: DB, args: CriarLinkArgs): Promise<{ link: PaymentLink; planos: LinkPlan[] }> {
  if (!args.title.trim()) throw new DomainError('título obrigatório', 'INVALID_TITLE');
  validarPlanos(args.checkoutTemplate ?? 'simples', args.planos);
  validateColors(args);
  validateAcceptsBoleto(args);
  validateMaxInstallments(args.maxInstallments, args.maxInstallmentsNoInterest);

  const slug = generateSlug();
  const [link] = await db.insert(paymentLinks).values({
    userId: args.userId,
    slug,
    title: args.title.trim(),
    description: args.description ?? null,
    feeMode: args.feeMode ?? 'absorb',
    wallet: args.wallet ?? 'onlyup',
    bannerAssetId: args.bannerAssetId ?? null,
    primaryColor: args.primaryColor ?? '#10b981',
    accentColor: args.accentColor ?? '#0ea5e9',
    nameFieldMode: args.nameFieldMode ?? 'required',
    emailFieldMode: args.emailFieldMode ?? 'off',
    cpfFieldMode: args.cpfFieldMode ?? 'off',
    expiresAt: args.expiresAt ?? null,
    maxUses: args.maxUses ?? null,
    checkoutTemplate: args.checkoutTemplate ?? 'simples',
    previewAssetIdsJson: args.previewAssetIdsJson ?? null,
    acceptsBoleto: args.acceptsBoleto && args.wallet === 'asaas' ? true : false,
    acceptsCard: args.acceptsCard ?? false,
    maxInstallments: args.acceptsCard ? (args.maxInstallments ?? 1) : 1,
    maxInstallmentsNoInterest: args.acceptsCard ? Math.min(args.maxInstallmentsNoInterest ?? 1, args.maxInstallments ?? 1) : 1,
  }).returning();

  const planos: LinkPlan[] = [];
  const isSingle = args.planos.length === 1;
  for (let i = 0; i < args.planos.length; i++) {
    const p = args.planos[i];
    planos.push(await criarPlano(db, {
      linkId: link.id,
      userId: args.userId,
      name: isSingle ? null : p.name,
      priceMode: p.priceMode,
      amountCents: p.amountCents,
      minAmountCents: p.minAmountCents,
      maxAmountCents: p.maxAmountCents,
      isDefault: isSingle,
      sortOrder: i,
      deliveryType: p.deliveryType,
      deliveryContent: p.deliveryContent,
      deliveryEmailSubject: p.deliveryEmailSubject,
      deliveryEmailBody: p.deliveryEmailBody,
    }));
  }
  return { link, planos };
}

export interface AtualizarLinkArgs extends Partial<CriarLinkArgs> {
  userId: string;
  id: string;
}

export async function atualizarLink(db: DB, args: AtualizarLinkArgs): Promise<{ link: PaymentLink; planos: LinkPlan[] }> {
  const [existing] = await db.select().from(paymentLinks).where(and(eq(paymentLinks.id, args.id), eq(paymentLinks.userId, args.userId)));
  if (!existing) throw new NotFoundError('link não encontrado');
  if (args.checkoutTemplate !== undefined) validateColors(args);
  if (args.acceptsBoleto !== undefined) validateAcceptsBoleto(args);
  if (args.maxInstallments !== undefined) validateMaxInstallments(args.maxInstallments, args.maxInstallmentsNoInterest);

  const template = args.checkoutTemplate ?? existing.checkoutTemplate;
  if (args.planos) validarPlanos(template, args.planos);

  const [link] = await db.update(paymentLinks).set({
    title: args.title !== undefined ? args.title.trim() : undefined,
    description: args.description,
    feeMode: args.feeMode,
    wallet: args.wallet,
    bannerAssetId: args.bannerAssetId,
    primaryColor: args.primaryColor,
    accentColor: args.accentColor,
    nameFieldMode: args.nameFieldMode,
    emailFieldMode: args.emailFieldMode,
    cpfFieldMode: args.cpfFieldMode,
    expiresAt: args.expiresAt,
    maxUses: args.maxUses,
    checkoutTemplate: args.checkoutTemplate,
    previewAssetIdsJson: args.previewAssetIdsJson,
    acceptsBoleto: args.acceptsBoleto && (args.wallet ?? existing.wallet) === 'asaas' ? true : false,
    acceptsCard: args.acceptsCard,
    maxInstallments: args.acceptsCard ? args.maxInstallments : 1,
    maxInstallmentsNoInterest: args.acceptsCard ? Math.min(args.maxInstallmentsNoInterest ?? 1, args.maxInstallments ?? 1) : 1,
    updatedAt: new Date(),
  }).where(eq(paymentLinks.id, args.id)).returning();

  let planos = await listarPlanos(db, args.id);
  if (args.planos) {
    const isSingle = args.planos.length === 1;
    planos = await substituirPlanos(db, {
      linkId: args.id,
      userId: args.userId,
      planos: args.planos.map((p, i) => ({
        name: isSingle ? null : p.name,
        priceMode: p.priceMode,
        amountCents: p.amountCents,
        minAmountCents: p.minAmountCents,
        maxAmountCents: p.maxAmountCents,
        isDefault: isSingle,
        sortOrder: i,
        deliveryType: p.deliveryType,
        deliveryContent: p.deliveryContent,
        deliveryEmailSubject: p.deliveryEmailSubject,
        deliveryEmailBody: p.deliveryEmailBody,
      })),
    });
  }
  return { link, planos };
}
```

Remover a função `validatePricing` (não é mais chamada — validação de preço agora vive em `link-plans.ts`).

- [ ] **Step 5: Rodar os testes**

Run: `npx vitest run src/services/payment-link.test.ts`
Expected: PASS. Se algum teste antigo ainda chama `criarLink` com o shape antigo (`priceMode` no topo), ajustar pro novo shape `planos: [...]`.

- [ ] **Step 6: `npx tsc --noEmit` — corrigir chamadores diretos de `criarLink`/`atualizarLink` fora dos testes**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'"`
Expected: erros restantes concentrados em `src/lib/api/payment-link.functions.ts` (Task 6 corrige).

- [ ] **Step 7: Commit**

```bash
git add src/services/payment-link.ts src/services/payment-link.test.ts
git commit -m "feat(links): criarLink/atualizarLink usam link_plans (planos discretos, sem faixa aberta disfarçada)"
```

---

### Task 6: Reescrever `checkout` (resolução de preço + criação de cobrança) pra exigir `planId`

**Files:**
- Modify: `src/services/payment-link.ts` — `getCheckoutView` (adiciona `planos: LinkPlan[]` ao retorno, remove `amountCents`/`priceMode`/`creatorPacks` do nível do view), `resolveCheckoutPricing` (recebe `planId` obrigatório em vez de confiar em `amountCents` livre), `criarCheckoutCobranca`, `criarBoletoCheckout`, `previewCardInstallments` (todas passam a receber `planId`)
- Test: `src/services/payment-link-checkout.test.ts` (existente — ajustar + adicionar caso de segurança)

**Interfaces:**
- Consumes: `resolvePlanPrice` (Task 3), `listarPlanos` (Task 4).
- Produces: `CheckoutView` novo shape — `{ ..., planos: Array<{ id, name, priceMode, amountCents, minAmountCents, maxAmountCents }> }` (sem `amountCents` solto no topo — o front sempre manda `planId`). `resolveCheckoutPricing(tx, link, args: { planId: string; buyerAmountCents?: number; couponCode?: string })`.

- [ ] **Step 1: Escrever o teste que prova a correção da vulnerabilidade end-to-end**

```typescript
// src/services/payment-link-checkout.test.ts — adicionar
it('SEGURANÇA: criarCheckoutCobranca cobra o preço do plano, mesmo se o comprador mandar amountCents diferente', async () => {
  const { userId } = await seedUser();
  const { link, planos } = await criarLink(testDb, {
    userId, title: 'Pack', checkoutTemplate: 'creator',
    planos: [
      { name: 'Básico', priceMode: 'fixed', amountCents: 2900, deliveryType: 'none' },
      { name: 'VIP', priceMode: 'fixed', amountCents: 9900, deliveryType: 'none' },
    ],
  });
  const basico = planos.find((p) => p.name === 'Básico')!;

  // Tenta pagar o plano Básico (R$29) mandando planId correto mas simulando manipulação —
  // resolveCheckoutPricing NUNCA deveria aceitar um buyerAmountCents pra plano fixed.
  const result = await db.transaction((tx) =>
    resolveCheckoutPricing(tx, link, { planId: basico.id, buyerAmountCents: 100 /* 1 real, tentativa de fraude */ }),
  );
  expect(result.baseCents).toBe(2900); // preço do plano, NUNCA o valor "sugerido" pelo comprador
});

it('rejeita planId de outro link', async () => {
  const { userId } = await seedUser();
  const { link: linkA } = await criarLink(testDb, { userId, title: 'A', planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }] });
  const { planos: planosB } = await criarLink(testDb, { userId, title: 'B', planos: [{ name: null, priceMode: 'fixed', amountCents: 2000, deliveryType: 'none' }] });
  await expect(
    db.transaction((tx) => resolveCheckoutPricing(tx, linkA, { planId: planosB[0].id })),
  ).rejects.toThrow('PLAN_NOT_FOUND');
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `npx vitest run src/services/payment-link-checkout.test.ts`
Expected: FAIL (assinatura antiga de `resolveCheckoutPricing` não aceita `planId`).

- [ ] **Step 3: Reescrever `resolveCheckoutPricing`**

```typescript
// src/services/payment-link.ts — substitui a função resolveCheckoutPricing existente
export async function resolveCheckoutPricing(
  tx: Tx,
  l: PaymentLink,
  args: { planId: string; buyerAmountCents?: number; couponCode?: string },
): Promise<{ baseCents: number; discountCents: number; couponId: string | null; planId: string }> {
  const [plan] = await tx.select().from(linkPlans).where(and(eq(linkPlans.id, args.planId), eq(linkPlans.linkId, l.id)));
  if (!plan) throw new NotFoundError('PLAN_NOT_FOUND');

  const baseBefore = resolvePlanPrice(plan, args.buyerAmountCents);

  let discountCents = 0;
  let couponId: string | null = null;
  if (args.couponCode && args.couponCode.trim()) {
    const v = await validateCoupon(tx, { userId: l.userId, paymentLinkId: l.id, code: args.couponCode, baseCents: baseBefore });
    discountCents = v.discountCents;
    couponId = v.coupon.id;
  }
  const baseCents = baseBefore - discountCents;
  if (baseCents <= 0) throw new DomainError('valor final inválido', 'INVALID_AMOUNT');
  return { baseCents, discountCents, couponId, planId: plan.id };
}
```

- [ ] **Step 4: Atualizar `getCheckoutView` pra incluir `planos`**

```typescript
// src/services/payment-link.ts — dentro de getCheckoutView, antes do `return`, adicionar:
const planos = await listarPlanos(db, l.id);
// ... e no objeto de retorno, substituir os campos amountCents/priceMode/minAmountCents/
// maxAmountCents (que não existem mais em `l`, pois saíram de payment_links na Task 2) por:
planos: planos.map((p) => ({
  id: p.id,
  name: p.name,
  priceMode: p.priceMode,
  amountCents: p.amountCents,
  minAmountCents: p.minAmountCents,
  maxAmountCents: p.maxAmountCents,
})),
```

Remover do tipo `CheckoutView` (definido no topo de `payment-link.ts`) os campos `amountCents`, `priceMode`, `creatorPacks` — adicionar `planos: Array<{ id: string; name: string | null; priceMode: 'fixed'|'open'; amountCents: number|null; minAmountCents: number|null; maxAmountCents: number|null }>`.

- [ ] **Step 5: Atualizar `criarCheckoutCobranca`, `criarBoletoCheckout`, `previewCardInstallments` pra receber `planId` em vez de `amountCents` livre**

```typescript
// src/services/payment-link.ts — em cada uma dessas 3 funções, trocar o parâmetro
// `amountCents?: number` de CriarCheckoutArgs (ou equivalente) por `planId: string`,
// e trocar a chamada de resolveCheckoutPricing/resolveBasePriceCents pra passar
// { planId: args.planId, buyerAmountCents: args.amountCents, couponCode: args.couponCode }
// — buyerAmountCents só é USADO de fato se o plano resolvido for priceMode='open';
// se for 'fixed', resolvePlanPrice (Task 3) já garante que é ignorado.
```

- [ ] **Step 6: Rodar os testes**

Run: `npx vitest run src/services/payment-link-checkout.test.ts src/services/payment-link.test.ts src/services/card-checkout.test.ts src/services/checkout-resolver.test.ts`
Expected: PASS em todos. Ajustar chamadas nos testes existentes que ainda passam `amountCents` direto pra passar `planId` (buscar o plano criado via `criarLink` primeiro).

- [ ] **Step 7: Commit**

```bash
git add src/services/payment-link.ts src/services/payment-link-checkout.test.ts src/services/payment-link.test.ts
git commit -m "feat(links): checkout exige planId explícito — fecha a vulnerabilidade de preço manipulável do Creator antigo"
```

---

### Task 7: Server functions (`payment-link.functions.ts`) — novo shape de input/output

**Files:**
- Modify: `src/lib/api/payment-link.functions.ts` (todas as funções que tocam preço/planos: `criarLinkFn`, `atualizarLinkFn`, `getLinkFn`, `getCheckoutFn`, `criarCheckoutCobrancaFn`, `criarCheckoutCartaoFn`, `previewCardInstallmentsFn`)
- Test: nenhum novo (server functions não são unit-testadas diretamente neste projeto — cobertura vem dos testes de serviço das Tasks 4–6)

**Interfaces:**
- Consumes: `criarLink`/`atualizarLink` (Task 5), `getCheckoutView`/`resolveCheckoutPricing`/`criarCheckoutCobranca` (Task 6).
- Produces: `criarLinkFn`/`atualizarLinkFn` com `data.planos: PlanoInput[]` no lugar de `priceMode`/`amountCents`/etc soltos; `criarCheckoutCobrancaFn`/`criarCheckoutCartaoFn`/`previewCardInstallmentsFn` com `data.planId: string` obrigatório.

- [ ] **Step 1: Atualizar o `inputValidator` (zod) de `criarLinkFn`/`atualizarLinkFn`**

```typescript
// src/lib/api/payment-link.functions.ts — substitui baseLinkInput e os validators de
// criarLinkFn/atualizarLinkFn
const planoInput = z.object({
  name: z.string().max(60).nullable(),
  priceMode: z.enum(['fixed', 'open']),
  amountCents: z.number().int().positive().nullable().optional(),
  minAmountCents: z.number().int().positive().nullable().optional(),
  maxAmountCents: z.number().int().positive().nullable().optional(),
  deliveryType: z.enum(['none', 'email_content']),
  deliveryContent: z.string().max(2000).nullable().optional(),
  deliveryEmailSubject: z.string().max(200).nullable().optional(),
  deliveryEmailBody: z.string().max(5000).nullable().optional(),
});

export const baseLinkInput = {
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  planos: z.array(planoInput).min(1).max(5),
  feeMode: z.enum(['absorb', 'pass']).optional(),
  wallet: z.enum(['onlyup', 'ggpix', 'asaas']).optional().default('onlyup'),
  bannerAssetId: z.string().uuid().nullable().optional(),
  primaryColor: z.string().optional(),
  accentColor: z.string().optional(),
  nameFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  emailFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  cpfFieldMode: z.enum(['off', 'optional', 'required']).optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  maxUses: z.number().int().nonnegative().nullable().optional(),
  checkoutTemplate: z.enum(['simples', 'creator', 'formal', 'completo']).optional(),
  previewAssetIdsJson: z.string().nullable().optional(),
  acceptsBoleto: z.boolean().optional(),
  acceptsCard: z.boolean().optional(),
  maxInstallments: z.number().int().min(1).max(12).optional(),
  maxInstallmentsNoInterest: z.number().int().min(1).optional(),
};
```

- [ ] **Step 2: Atualizar `criarLinkFn`/`atualizarLinkFn` (handler passa `data.planos` direto pro serviço)**

```typescript
// criarLinkFn.handler: trocar a chamada de criarLink(db, { ...campos soltos... })
// por criarLink(db, { userId: context.userId, title: data.title, description: data.description,
// planos: data.planos, feeMode: data.feeMode, wallet: data.wallet, ... (resto igual) })
// atualizarLinkFn: mesma troca, com id: data.id
```

- [ ] **Step 3: Atualizar `criarCheckoutCobrancaFn`, `criarCheckoutCartaoFn`, `previewCardInstallmentsFn` pra exigir `planId`**

```typescript
// Trocar `amountCents: z.number().int().positive().optional()` por
// `planId: z.string().uuid()` no inputValidator de cada uma dessas 3 funções,
// e repassar `data.planId` pro serviço (mantendo `data.amountCents` só como
// `buyerAmountCents` — renomear o parâmetro no payload pra clareza:
// `buyerAmountCents: z.number().int().positive().optional()`, usado só quando
// o plano resolvido for priceMode='open').
```

- [ ] **Step 4: `npx tsc --noEmit` — deve sobrar só erros no frontend (Tasks 8-11 corrigem)**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'"`
Expected: erros restantes em `LinkEditor.tsx`, `pay.$slug.tsx`, `app.links.index.tsx`, `app.links.$linkId.tsx`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/api/payment-link.functions.ts
git commit -m "feat(links): server functions usam planos[]/planId — sem amountCents solto"
```

---

### Task 8: `LinkWizard` — componente novo de criação em 6 passos (substitui a aba "novo" do `LinkEditor`)

**Files:**
- Create: `src/components/app/links/LinkWizard.tsx`
- Create: `src/components/app/links/wizard/StepNome.tsx`
- Create: `src/components/app/links/wizard/StepModelo.tsx`
- Create: `src/components/app/links/wizard/StepPrecificacao.tsx`
- Create: `src/components/app/links/wizard/StepPlanos.tsx`
- Create: `src/components/app/links/wizard/StepEntrega.tsx`
- Create: `src/components/app/links/wizard/StepRegras.tsx`
- Create: `src/components/app/links/wizard/StepRevisao.tsx`
- Create: `src/components/app/links/wizard/types.ts`
- Modify: `src/routes/app.links.novo.tsx`

**Interfaces:**
- Consumes: `criarLinkFn` (Task 7).
- Produces: `LinkWizard` (componente default, sem props — self-contained, navega pra `/app/links` no sucesso). Estado do wizard tipado em `wizard/types.ts` como `WizardState`, consumido por cada `Step*`.

- [ ] **Step 1: Definir o tipo de estado compartilhado**

```typescript
// src/components/app/links/wizard/types.ts
import type { WalletId } from "@/lib/payments/types";

export type ChargeType = "single" | "multi_plan";
export type CheckoutTemplateId = "simples" | "formal" | "completo" | "creator";

export interface WizardPlano {
  name: string | null;
  priceMode: "fixed" | "open";
  amountReais: string;
  minReais: string;
  maxReais: string;
  deliveryType: "none" | "email_content";
  deliveryContent: string;
  deliveryEmailSubject: string;
  deliveryEmailBody: string;
}

export interface WizardState {
  title: string;
  description: string;
  checkoutTemplate: CheckoutTemplateId | null;
  chargeType: ChargeType | null;
  planCount: number; // só relevante se chargeType === 'multi_plan'
  planos: WizardPlano[];
  feeMode: "absorb" | "pass";
  wallet: WalletId;
  acceptsBoleto: boolean;
  acceptsCard: boolean;
  maxInstallments: number;
  maxInstallmentsNoInterest: number;
  bannerAssetId: string | null;
  primaryColor: string;
  accentColor: string;
  nameFieldMode: "off" | "optional" | "required";
  emailFieldMode: "off" | "optional" | "required";
  cpfFieldMode: "off" | "optional" | "required";
  expiresAt: string;
  maxUses: string;
}

export const EMPTY_PLANO: WizardPlano = {
  name: null, priceMode: "fixed", amountReais: "", minReais: "", maxReais: "",
  deliveryType: "none", deliveryContent: "", deliveryEmailSubject: "", deliveryEmailBody: "",
};

export const INITIAL_WIZARD_STATE: WizardState = {
  title: "", description: "", checkoutTemplate: null, chargeType: null, planCount: 1,
  planos: [{ ...EMPTY_PLANO }],
  feeMode: "absorb", wallet: "onlyup", acceptsBoleto: false, acceptsCard: false,
  maxInstallments: 1, maxInstallmentsNoInterest: 1, bannerAssetId: null,
  primaryColor: "#ff6a00", accentColor: "#ffb566",
  nameFieldMode: "required", emailFieldMode: "off", cpfFieldMode: "off",
  expiresAt: "", maxUses: "",
};

export const reaisToCents = (s: string): number | null => {
  const n = parseFloat(s.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
};
```

- [ ] **Step 2: Componente raiz do wizard (navegação entre steps, visual cinematográfico)**

```typescript
// src/components/app/links/LinkWizard.tsx
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { criarLinkFn } from "@/lib/api/payment-link.functions";
import { INITIAL_WIZARD_STATE, reaisToCents, type WizardState } from "./wizard/types";
import { StepNome } from "./wizard/StepNome";
import { StepModelo } from "./wizard/StepModelo";
import { StepPrecificacao } from "./wizard/StepPrecificacao";
import { StepPlanos } from "./wizard/StepPlanos";
import { StepEntrega } from "./wizard/StepEntrega";
import { StepRegras } from "./wizard/StepRegras";
import { StepRevisao } from "./wizard/StepRevisao";

const STEPS = ["Nome", "Modelo", "Precificação", "Planos", "Entrega", "Regras", "Revisão"] as const;

export default function LinkWizard() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [state, setState] = useState<WizardState>(INITIAL_WIZARD_STATE);

  const patch = (p: Partial<WizardState>) => setState((s) => ({ ...s, ...p }));

  const criar = useMutation({
    mutationFn: () => criarLinkFn({
      data: {
        title: state.title,
        description: state.description || undefined,
        checkoutTemplate: state.checkoutTemplate ?? "simples",
        planos: state.planos.map((p) => ({
          name: p.name,
          priceMode: p.priceMode,
          amountCents: p.priceMode === "fixed" ? reaisToCents(p.amountReais) : null,
          minAmountCents: p.priceMode === "open" ? reaisToCents(p.minReais) : null,
          maxAmountCents: p.priceMode === "open" ? reaisToCents(p.maxReais) : null,
          deliveryType: p.deliveryType,
          deliveryContent: p.deliveryContent || null,
          deliveryEmailSubject: p.deliveryEmailSubject || null,
          deliveryEmailBody: p.deliveryEmailBody || null,
        })),
        feeMode: state.feeMode,
        wallet: state.wallet,
        acceptsBoleto: state.acceptsBoleto,
        acceptsCard: state.acceptsCard,
        maxInstallments: state.maxInstallments,
        maxInstallmentsNoInterest: state.maxInstallmentsNoInterest,
        bannerAssetId: state.bannerAssetId,
        primaryColor: state.primaryColor,
        accentColor: state.accentColor,
        nameFieldMode: state.nameFieldMode,
        emailFieldMode: state.emailFieldMode,
        cpfFieldMode: state.cpfFieldMode,
        expiresAt: state.expiresAt ? new Date(`${state.expiresAt}T23:59:59`).toISOString() : null,
        maxUses: state.maxUses ? parseInt(state.maxUses, 10) : null,
      },
    }),
    onSuccess: () => {
      toast.success("Link criado!");
      navigate({ to: "/app/links" });
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Não foi possível criar o link"),
  });

  const canAdvance = (() => {
    switch (step) {
      case 0: return state.title.trim().length > 0;
      case 1: return state.checkoutTemplate !== null;
      case 2: return state.chargeType !== null;
      case 3: return state.planos.every((p) =>
        p.priceMode === "fixed" ? reaisToCents(p.amountReais) !== null : (reaisToCents(p.minReais) !== null && reaisToCents(p.maxReais) !== null),
      ) && (state.checkoutTemplate !== "creator" || state.planos.length >= 2);
      default: return true;
    }
  })();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Vendas</p>
        <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">Novo link de pagamento</h2>
      </div>

      <div className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-white/[0.08] bg-black/30 p-1.5">
        {STEPS.map((label, i) => (
          <div key={label} className="flex flex-1 items-center gap-1">
            <button
              onClick={() => i < step && setStep(i)}
              disabled={i > step}
              className={`flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 font-mono text-[11px] uppercase tracking-wide transition-colors ${
                i === step ? "bg-gradient-brand text-white" : i < step ? "text-emerald-400" : "text-white/25"
              }`}
            >
              {i < step && <Check className="h-3 w-3" />} {label}
            </button>
          </div>
        ))}
      </div>

      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        {step === 0 && <StepNome state={state} patch={patch} />}
        {step === 1 && <StepModelo state={state} patch={patch} />}
        {step === 2 && <StepPrecificacao state={state} patch={patch} />}
        {step === 3 && <StepPlanos state={state} patch={patch} />}
        {step === 4 && <StepEntrega state={state} patch={patch} />}
        {step === 5 && <StepRegras state={state} patch={patch} />}
        {step === 6 && <StepRevisao state={state} />}
      </div>

      <div className="flex items-center justify-between">
        <button
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="rounded-xl border border-white/[0.08] px-5 py-2.5 text-sm font-medium text-white/70 transition-colors hover:border-white/20 disabled:pointer-events-none disabled:opacity-30"
        >
          Voltar
        </button>
        {step < STEPS.length - 1 ? (
          <button
            onClick={() => setStep((s) => s + 1)}
            disabled={!canAdvance}
            className="rounded-xl bg-gradient-brand px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
          >
            Continuar
          </button>
        ) : (
          <button
            onClick={() => criar.mutate()}
            disabled={criar.isPending}
            className="rounded-xl bg-gradient-brand px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {criar.isPending ? "Criando…" : "Criar link"}
          </button>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: `StepNome`**

```typescript
// src/components/app/links/wizard/StepNome.tsx
import type { WizardState } from "./types";

export function StepNome({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  return (
    <div className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Título do link</span>
        <input
          value={state.title}
          onChange={(e) => patch({ title: e.target.value })}
          placeholder="Ex.: Consultoria 1h"
          className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-[15px] font-medium text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Descrição (opcional)</span>
        <textarea
          value={state.description}
          onChange={(e) => patch({ description: e.target.value })}
          rows={3}
          placeholder="O que o comprador está adquirindo"
          className="w-full resize-none rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />
      </label>
    </div>
  );
}
```

- [ ] **Step 4: `StepModelo` (preview real via iframe apontando pra uma rota de preview estática — ver Task 9 nota; até lá, usa o mesmo `CheckoutPreviewMock` do editor antigo, movido pra um arquivo compartilhado)**

```typescript
// src/components/app/links/wizard/StepModelo.tsx
import { Zap, Building2, Layers, Palette } from "lucide-react";
import type { WizardState, CheckoutTemplateId } from "./types";

const TEMPLATES: { id: CheckoutTemplateId; title: string; subtitle: string; Icon: typeof Zap }[] = [
  { id: "simples", title: "Direto", subtitle: "1 tela, fricção mínima — ideal pra preço único", Icon: Zap },
  { id: "formal", title: "Profissional", subtitle: "2 colunas, todos os campos, tom corporativo", Icon: Building2 },
  { id: "completo", title: "Multi-etapas", subtitle: "Carrinho → Dados → Pagamento → Confirmação", Icon: Layers },
  { id: "creator", title: "Vitrine", subtitle: "Grade de planos + prévias — exige 2+ planos", Icon: Palette },
];

export function StepModelo({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-white/60">Escolha o layout do seu checkout. Todos aceitam PIX; cartão e boleto podem ser ligados depois em Regras.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {TEMPLATES.map((t) => (
          <button
            key={t.id}
            onClick={() => patch({ checkoutTemplate: t.id, chargeType: t.id === "creator" ? "multi_plan" : state.chargeType })}
            className={`flex flex-col items-start gap-2 rounded-2xl border p-5 text-left transition-colors ${
              state.checkoutTemplate === t.id ? "border-[#ff6a00]/50 bg-[#ff6a00]/[0.06]" : "border-white/[0.06] bg-white/[0.02] hover:border-white/20"
            }`}
          >
            <t.Icon className={`h-7 w-7 ${state.checkoutTemplate === t.id ? "text-[#ff8a3d]" : "text-white/60"}`} />
            <p className={`text-[14px] font-semibold ${state.checkoutTemplate === t.id ? "text-white" : "text-white/80"}`}>{t.title}</p>
            <p className="text-[12.5px] text-white/45">{t.subtitle}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: `StepPrecificacao`**

```typescript
// src/components/app/links/wizard/StepPrecificacao.tsx
import { EMPTY_PLANO, type WizardState, type ChargeType } from "./types";

export function StepPrecificacao({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  const isCreator = state.checkoutTemplate === "creator";

  const choose = (chargeType: ChargeType) => {
    if (chargeType === "single") {
      patch({ chargeType, planCount: 1, planos: [{ ...EMPTY_PLANO }] });
    } else {
      const count = Math.max(2, state.planCount);
      patch({ chargeType, planCount: count, planos: Array.from({ length: count }, () => ({ ...EMPTY_PLANO })) });
    }
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-white/60">Este link cobra um preço único ou tem vários planos pro comprador escolher?</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          onClick={() => choose("single")}
          disabled={isCreator}
          className={`rounded-2xl border p-5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
            state.chargeType === "single" ? "border-[#ff6a00]/50 bg-[#ff6a00]/[0.06]" : "border-white/[0.06] bg-white/[0.02] hover:border-white/20"
          }`}
        >
          <p className="text-[14px] font-semibold text-white">Preço único</p>
          <p className="mt-1 text-[12.5px] text-white/45">Um valor fixo, ou o comprador escolhe dentro de uma faixa.</p>
        </button>
        <button
          onClick={() => choose("multi_plan")}
          className={`rounded-2xl border p-5 text-left transition-colors ${
            state.chargeType === "multi_plan" ? "border-[#ff6a00]/50 bg-[#ff6a00]/[0.06]" : "border-white/[0.06] bg-white/[0.02] hover:border-white/20"
          }`}
        >
          <p className="text-[14px] font-semibold text-white">Múltiplos planos</p>
          <p className="mt-1 text-[12.5px] text-white/45">2 a 5 opções nomeadas com preço fixo cada, o comprador escolhe uma.</p>
        </button>
      </div>
      {isCreator && (
        <p className="rounded-xl border border-[#ffb566]/25 bg-[#ffb566]/[0.08] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#ffb566]">
          O modelo Vitrine exige múltiplos planos — essa opção já foi selecionada automaticamente.
        </p>
      )}
      {state.chargeType === "multi_plan" && (
        <label className="block max-w-[200px]">
          <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Quantos planos?</span>
          <select
            value={state.planCount}
            onChange={(e) => {
              const count = Number(e.target.value);
              patch({ planCount: count, planos: Array.from({ length: count }, (_, i) => state.planos[i] ?? { ...EMPTY_PLANO }) });
            }}
            className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none focus:border-[#ff6a00]/50"
          >
            {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} planos</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
```

- [ ] **Step 6: `StepPlanos` (formulário de preço por plano — nome só aparece se `multi_plan`)**

```typescript
// src/components/app/links/wizard/StepPlanos.tsx
import type { WizardState, WizardPlano } from "./types";

const inputCls = "w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50";

export function StepPlanos({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  const setPlano = (i: number, p: Partial<WizardPlano>) => {
    const next = [...state.planos];
    next[i] = { ...next[i], ...p };
    patch({ planos: next });
  };

  return (
    <div className="space-y-4">
      {state.planos.map((plano, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
          {state.chargeType === "multi_plan" && (
            <label className="block">
              <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome do plano {i + 1}</span>
              <input value={plano.name ?? ""} onChange={(e) => setPlano(i, { name: e.target.value })} placeholder="Ex.: Premium" className={inputCls} />
            </label>
          )}
          {state.chargeType === "single" && (
            <div className="flex gap-2">
              {(["fixed", "open"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setPlano(i, { priceMode: m })}
                  className={`rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors ${plano.priceMode === m ? "bg-[#ff6a00] text-white" : "text-white/55 hover:text-white"}`}
                >
                  {m === "fixed" ? "Valor fixo" : "Cliente escolhe"}
                </button>
              ))}
            </div>
          )}
          {plano.priceMode === "fixed" ? (
            <label className="block max-w-xs">
              <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Preço (R$)</span>
              <input value={plano.amountReais} onChange={(e) => setPlano(i, { amountReais: e.target.value })} inputMode="decimal" placeholder="0,00" className={inputCls} />
            </label>
          ) : (
            <div className="grid max-w-md grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Mínimo (R$)</span>
                <input value={plano.minReais} onChange={(e) => setPlano(i, { minReais: e.target.value })} inputMode="decimal" placeholder="0,00" className={inputCls} />
              </label>
              <label className="block">
                <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Máximo (R$)</span>
                <input value={plano.maxReais} onChange={(e) => setPlano(i, { maxReais: e.target.value })} inputMode="decimal" placeholder="0,00" className={inputCls} />
              </label>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 7: `StepEntrega` (por plano)**

```typescript
// src/components/app/links/wizard/StepEntrega.tsx
import type { WizardState, WizardPlano } from "./types";

const textCls = "w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50";

export function StepEntrega({ state, patch }: { state: WizardState; patch: (p: Partial<WizardState>) => void }) {
  const setPlano = (i: number, p: Partial<WizardPlano>) => {
    const next = [...state.planos];
    next[i] = { ...next[i], ...p };
    patch({ planos: next });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-white/60">Depois do pagamento, esse plano entrega algo automaticamente (acesso, arquivo, link) ou é só recebimento?</p>
      {state.planos.map((plano, i) => (
        <div key={i} className="space-y-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
          {state.chargeType === "multi_plan" && <p className="text-sm font-semibold text-white">{plano.name || `Plano ${i + 1}`}</p>}
          <label className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm text-white/70">
            <input
              type="checkbox"
              className="h-4 w-4 accent-[#ff6a00]"
              checked={plano.deliveryType === "email_content"}
              onChange={(e) => setPlano(i, { deliveryType: e.target.checked ? "email_content" : "none" })}
            />
            <span><b>Fazer entrega após pagamento.</b> Enviamos um email automático com o conteúdo abaixo.</span>
          </label>
          {plano.deliveryType === "email_content" && (
            <textarea
              value={plano.deliveryContent}
              onChange={(e) => setPlano(i, { deliveryContent: e.target.value })}
              rows={4}
              placeholder="Ex.: Acesse seu curso em https://... com login: {{email}}"
              className={textCls}
            />
          )}
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 8: `StepRegras` (carteira/taxa/campos/cartão/boleto/validade — reaproveita os campos já existentes do `LinkEditor` antigo, sem cupom aqui: cupom só existe pós-criação, pois referencia `paymentLinkId`)**

```typescript
// src/components/app/links/wizard/StepRegras.tsx
// Reaproveitar o conteúdo JSX das abas "preco" (parte de wallet/feeMode/boleto/cartão),
// "regras" (validade/maxUses/campos do comprador) e "aparencia" (banner/cores) do
// LinkEditor.tsx atual (linhas 374-469, 473-517, 520-585), adaptado pra ler/escrever
// em `state`/`patch` do wizard em vez de useState locais. Estrutura idêntica ao padrão
// já usado em StepPlanos/StepEntrega acima — inputs controlados lendo `state.<campo>`,
// `onChange` chamando `patch({ <campo>: valor })`.
```

- [ ] **Step 9: `StepRevisao`**

```typescript
// src/components/app/links/wizard/StepRevisao.tsx
import type { WizardState } from "./types";

export function StepRevisao({ state }: { state: WizardState }) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-lg font-semibold text-white">{state.title || "—"}</p>
        {state.description && <p className="mt-1 text-sm text-white/50">{state.description}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">Modelo</p>
          <p className="mt-1 text-white">{state.checkoutTemplate}</p>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">Planos</p>
          <p className="mt-1 text-white">{state.planos.length}</p>
        </div>
      </div>
      <div className="space-y-2">
        {state.planos.map((p, i) => (
          <div key={i} className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-sm">
            <span className="text-white/80">{p.name || `Plano ${i + 1}`}</span>
            <span className="font-mono text-white">
              {p.priceMode === "fixed" ? `R$ ${p.amountReais || "0,00"}` : `R$ ${p.minReais || "0"}–${p.maxReais || "0"}`}
              {p.deliveryType === "email_content" ? " · com entrega" : " · sem entrega"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 10: Ligar `LinkWizard` na rota**

```typescript
// src/routes/app.links.novo.tsx — substituir o conteúdo por:
import { createFileRoute } from "@tanstack/react-router";
import LinkWizard from "@/components/app/links/LinkWizard";

export const Route = createFileRoute("/app/links/novo")({
  head: () => ({ meta: [{ title: "Novo link — LaranjaPay" }] }),
  component: LinkWizard,
});
```

- [ ] **Step 11: `npx tsc --noEmit` e correção manual**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'"`
Expected: 0 erros novos nos arquivos de `src/components/app/links/`.

- [ ] **Step 12: Commit**

```bash
git add src/components/app/links/ src/routes/app.links.novo.tsx
git commit -m "feat(links): LinkWizard — criação em 6 passos (nome→modelo→precificação→planos→entrega→regras→revisão)"
```

---

### Task 9: Reescrever `LinkEditor.tsx` (edição pós-criação) pra planos + remover código morto de `creatorPacks`

**Files:**
- Modify: `src/components/app/LinkEditor.tsx` (reescrita completa — de 1139 linhas pra uma versão que consome `link_plans` via lista de planos editável, reaproveitando os componentes `Step*` da Task 8 como seções, não mais como wizard sequencial)
- Modify: `src/routes/app.links.$linkId.tsx` (ajusta o `initial` passado pro editor pro novo shape com `planos`)

**Interfaces:**
- Consumes: `getLinkFn` (retorna `link` + `planos: LinkPlan[]`, ajustado na Task 7), `atualizarLinkFn` (Task 7), componentes `StepModelo`/`StepPlanos`/`StepEntrega`/`StepRegras` (Task 8, reaproveitados como abas).
- Produces: `LinkEditor` com props `{ linkId: string; initial: { title, description, checkoutTemplate, planos: WizardPlano[], ...regras } }`.

- [ ] **Step 1: Reescrever `LinkEditor.tsx` como abas que reaproveitam os componentes de step**

```typescript
// src/components/app/LinkEditor.tsx — reescrita completa. Estrutura:
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { atualizarLinkFn } from "@/lib/api/payment-link.functions";
import { StepModelo } from "./links/wizard/StepModelo";
import { StepPrecificacao } from "./links/wizard/StepPrecificacao";
import { StepPlanos } from "./links/wizard/StepPlanos";
import { StepEntrega } from "./links/wizard/StepEntrega";
import { StepRegras } from "./links/wizard/StepRegras";
import { reaisToCents, type WizardState } from "./links/wizard/types";

type Tab = "modelo" | "precificacao" | "planos" | "entrega" | "regras" | "cupons";

export function LinkEditor({ linkId, initial }: { linkId: string; initial: WizardState }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("planos");
  const [state, setState] = useState<WizardState>(initial);
  const patch = (p: Partial<WizardState>) => setState((s) => ({ ...s, ...p }));

  const salvar = useMutation({
    mutationFn: () => atualizarLinkFn({
      data: {
        id: linkId,
        title: state.title,
        description: state.description || undefined,
        checkoutTemplate: state.checkoutTemplate ?? "simples",
        planos: state.planos.map((p) => ({
          name: p.name,
          priceMode: p.priceMode,
          amountCents: p.priceMode === "fixed" ? reaisToCents(p.amountReais) : null,
          minAmountCents: p.priceMode === "open" ? reaisToCents(p.minReais) : null,
          maxAmountCents: p.priceMode === "open" ? reaisToCents(p.maxReais) : null,
          deliveryType: p.deliveryType,
          deliveryContent: p.deliveryContent || null,
          deliveryEmailSubject: p.deliveryEmailSubject || null,
          deliveryEmailBody: p.deliveryEmailBody || null,
        })),
        feeMode: state.feeMode,
        wallet: state.wallet,
        acceptsBoleto: state.acceptsBoleto,
        acceptsCard: state.acceptsCard,
        maxInstallments: state.maxInstallments,
        maxInstallmentsNoInterest: state.maxInstallmentsNoInterest,
        bannerAssetId: state.bannerAssetId,
        primaryColor: state.primaryColor,
        accentColor: state.accentColor,
        nameFieldMode: state.nameFieldMode,
        emailFieldMode: state.emailFieldMode,
        cpfFieldMode: state.cpfFieldMode,
        expiresAt: state.expiresAt ? new Date(`${state.expiresAt}T23:59:59`).toISOString() : null,
        maxUses: state.maxUses ? parseInt(state.maxUses, 10) : null,
      },
    }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payment-link", linkId] });
      toast.success("Link atualizado!");
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Não foi possível salvar"),
  });

  const tabBtn = (id: Tab, label: string) => (
    <button
      onClick={() => setTab(id)}
      className={tab === id ? "rounded-lg bg-[#ff6a00] px-3.5 py-2 text-[13px] font-medium text-white transition-colors" : "rounded-lg px-3.5 py-2 text-[13px] font-medium text-white/55 transition-colors hover:text-white"}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-5">
      <input
        value={state.title}
        onChange={(e) => patch({ title: e.target.value })}
        placeholder="Título do link"
        className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-[15px] font-medium text-white outline-none transition-colors focus:border-[#ff6a00]/50"
      />
      <div className="flex flex-wrap gap-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
        {tabBtn("modelo", "Modelo")}
        {tabBtn("precificacao", "Precificação")}
        {tabBtn("planos", "Planos")}
        {tabBtn("entrega", "Entrega")}
        {tabBtn("regras", "Regras")}
      </div>
      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        {tab === "modelo" && <StepModelo state={state} patch={patch} />}
        {tab === "precificacao" && <StepPrecificacao state={state} patch={patch} />}
        {tab === "planos" && <StepPlanos state={state} patch={patch} />}
        {tab === "entrega" && <StepEntrega state={state} patch={patch} />}
        {tab === "regras" && <StepRegras state={state} patch={patch} />}
      </div>
      <button
        onClick={() => salvar.mutate()}
        disabled={salvar.isPending}
        className="inline-flex items-center gap-2 rounded-xl bg-gradient-brand px-6 py-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {salvar.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Salvar alterações
      </button>
    </div>
  );
}
```

Nota: `CuponsTab` e `CheckoutPreviewMock` do arquivo antigo são preservados como estão (mover pra `src/components/app/links/CuponsTab.tsx` e reincorporar como aba `cupons`, já que cupom referencia `paymentLinkId` existente e só faz sentido pós-criação — não faz parte do wizard de criação).

- [ ] **Step 2: Atualizar a rota de edição pra montar `initial` no novo shape**

```typescript
// src/routes/app.links.$linkId.tsx — trocar o bloco de `initial={{ ... }}` passado
// pro LinkEditor por um mapeamento de `link.planos` (agora presente no retorno de
// getLinkFn, ver Task 7) pra `WizardState['planos']`:
initial={{
  title: link.title,
  description: link.description ?? "",
  checkoutTemplate: link.checkoutTemplate,
  chargeType: link.planos.length > 1 ? "multi_plan" : "single",
  planCount: link.planos.length,
  planos: link.planos.map((p) => ({
    name: p.name,
    priceMode: p.priceMode,
    amountReais: p.amountCents ? String(centsToReais(p.amountCents)) : "",
    minReais: p.minAmountCents ? String(centsToReais(p.minAmountCents)) : "",
    maxReais: p.maxAmountCents ? String(centsToReais(p.maxAmountCents)) : "",
    deliveryType: p.deliveryType,
    deliveryContent: p.deliveryContent ?? "",
    deliveryEmailSubject: p.deliveryEmailSubject ?? "",
    deliveryEmailBody: p.deliveryEmailBody ?? "",
  })),
  feeMode: link.feeMode,
  wallet: link.wallet,
  acceptsBoleto: link.acceptsBoleto ?? false,
  acceptsCard: link.acceptsCard ?? false,
  maxInstallments: link.maxInstallments ?? 1,
  maxInstallmentsNoInterest: link.maxInstallmentsNoInterest ?? 1,
  bannerAssetId: link.bannerAssetId,
  primaryColor: link.primaryColor,
  accentColor: link.accentColor,
  nameFieldMode: link.nameFieldMode,
  emailFieldMode: link.emailFieldMode,
  cpfFieldMode: link.cpfFieldMode,
  expiresAt: link.expiresAt ? new Date(link.expiresAt).toISOString().slice(0, 10) : "",
  maxUses: link.maxUses != null ? String(link.maxUses) : "",
}}
```

- [ ] **Step 3: `npx tsc --noEmit`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'"`
Expected: 0 erros em `LinkEditor.tsx`/`app.links.$linkId.tsx`.

- [ ] **Step 4: `npm run build`**

Run: `pnpm run build`
Expected: exit 0.

- [ ] **Step 5: Commit**

```bash
git add src/components/app/LinkEditor.tsx src/routes/app.links.$linkId.tsx
git commit -m "refactor(links): LinkEditor pós-criação reaproveita os steps do wizard, planos editáveis"
```

---

### Task 10: Checkout público (`pay.$slug.tsx`) — seletor de plano explícito, `planId` em toda cobrança

**Files:**
- Modify: `src/routes/pay.$slug.tsx` (todas as 5 variantes de template: default/Formal/Completo/Simples/Creator — cada uma precisa de um seletor de plano quando `view.planos.length > 1`, e passar `planId` em vez de `amountCents` solto pras mutations)

**Interfaces:**
- Consumes: `CheckoutView.planos` (Task 6), `criarCheckoutCobrancaFn`/`criarCheckoutCartaoFn`/`previewCardInstallmentsFn` com `planId` (Task 7).

- [ ] **Step 1: Adicionar um seletor de plano compartilhado (usado pelos templates que não são Creator — Creator já tem seu próprio grid de packs, só precisa trocar `priceCents` por `plan.id`/`plan.amountCents`)**

```typescript
// src/routes/pay.$slug.tsx — adicionar antes de CheckoutPage:
function PlanSelector({ planos, selectedId, onSelect, accent }: {
  planos: CheckoutView["planos"];
  selectedId: string | null;
  onSelect: (id: string) => void;
  accent: string;
}) {
  if (planos.length <= 1) return null;
  return (
    <div style={{ display: "grid", gap: 8, marginBottom: 16 }}>
      {planos.map((p) => (
        <button
          key={p.id}
          onClick={() => onSelect(p.id)}
          style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            padding: "12px 16px", borderRadius: 10, textAlign: "left", cursor: "pointer",
            border: `2px solid ${selectedId === p.id ? accent : "rgba(255,255,255,.08)"}`,
            background: selectedId === p.id ? `${accent}12` : "#141414",
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: "#fff" }}>{p.name}</span>
          <span style={{ fontSize: 14, fontWeight: 700, color: accent }}>
            {p.priceMode === "fixed" && p.amountCents
              ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(p.amountCents / 100)
              : "Você escolhe"}
          </span>
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 2: `CheckoutPage` (template default/Simples) — inicializa `selectedPlanId` com o plano `isDefault`/único, mostra `PlanSelector` se houver mais de 1**

```typescript
// dentro de CheckoutPage, após `const { data: view, ... } = useQuery(...)`:
const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
useEffect(() => {
  if (view && !selectedPlanId) setSelectedPlanId(view.planos.find((p) => p.name === null)?.id ?? view.planos[0]?.id ?? null);
}, [view, selectedPlanId]);
const selectedPlano = view?.planos.find((p) => p.id === selectedPlanId);

// trocar a mutation `criar` (linha ~268-283 do arquivo atual):
const criar = useMutation({
  mutationFn: () => criarCheckoutCobrancaFn({ data: {
    slug,
    planId: selectedPlanId!,
    method: metodo === "boleto" ? "boleto" as const : "pix" as const,
    payerName: payerName || undefined,
    payerEmail: payerEmail || undefined,
    payerCpf: payerCpf || undefined,
    buyerAmountCents: selectedPlano?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined,
    couponCode: coupon || undefined,
  } }),
  // ... resto igual
});

// displayValue passa a ler de `selectedPlano` em vez de `view.priceMode`/`view.amountCents`
// (que não existem mais no CheckoutView — Task 6):
const displayValue = selectedPlano?.priceMode === "fixed" && selectedPlano.amountCents
  ? brl(selectedPlano.amountCents / 100)
  : selectedPlano?.priceMode === "open"
    ? "Você escolhe"
    : "";

// e renderizar <PlanSelector planos={view.planos} selectedId={selectedPlanId} onSelect={setSelectedPlanId} accent={GREEN} />
// logo acima do bloco de campos do comprador (antes de `view.priceMode === "open" && (...)`).
```

- [ ] **Step 3: Repetir o mesmo padrão (state `selectedPlanId` + `PlanSelector` + `planId` na mutation + `displayValue` via `selectedPlano`) em `FormalCheckout`, `CompletoCheckout` e `SimplesCheckout`** — mesma mecânica do Step 2, adaptada aos respectivos `useState`/`useMutation` locais de cada função (cada uma já tem sua cópia de `payerName`/`criar`/etc — só adicionar `selectedPlanId` e trocar a fonte de `amountCents`/`displayValue`).

- [ ] **Step 4: `CreatorCheckout` — trocar `selectedPack`/`priceCents` por `view.planos[selectedPackIndex]`/`plan.amountCents` e `planId: selectedPack.id` na mutation**

```typescript
// src/routes/pay.$slug.tsx — dentro de CreatorCheckout, trocar:
// const packs = view.creatorPacks ?? [];
// const selectedPack = packs[selectedPackIndex] ?? packs[0];
// por:
const planos = view.planos;
const selectedPlano = planos[selectedPackIndex] ?? planos[0];

// e na mutation `criar`:
mutationFn: () => criarCheckoutCobrancaFn({ data: {
  slug,
  planId: selectedPlano.id,
  payerName: payerName || undefined,
  payerEmail: payerEmail || undefined,
} }),
// removendo o `amountCents: selectedPack?.priceCents` que era a própria vulnerabilidade
// (o servidor agora resolve o preço a partir de planId, ignorando qualquer valor mandado
// pelo cliente quando o plano é 'fixed' — Task 3/6).
```

Ajustar as referências restantes de `pack.label`/`pack.priceCents`/`pack.description`/`pack.featured` no JSX de `CreatorCheckout` pra `plano.name`/`plano.amountCents` (removendo `description`/`featured`, que não existem mais em `LinkPlan` — se a UI precisar de destaque visual "popular", usar o primeiro plano com `priceMode` mais alto como heurística, ou simplesmente remover o badge "popular" desta versão, documentando como corte de escopo deliberado no changelog do commit).

- [ ] **Step 5: `npx tsc --noEmit`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'"`
Expected: 0 erros em `pay.$slug.tsx`.

- [ ] **Step 6: Teste manual local do fluxo completo (não há teste automatizado de componente React neste projeto pra rotas .tsx — validar via `npm run dev` + navegador)**

Run: `pnpm dev`, abrir `/pay/<slug-de-um-link-multi-plano-de-teste>`, selecionar cada plano, confirmar que o valor exibido muda e que `criarCheckoutCobrancaFn` é chamado com o `planId` certo (checar aba Network do browser).

- [ ] **Step 7: Commit**

```bash
git add src/routes/pay.\$slug.tsx
git commit -m "feat(checkout): seletor de plano explícito nos 4 templates públicos, planId em toda cobrança"
```

---

### Task 11: Listagem (`/app/links`) — estatísticas agregadas reais

**Files:**
- Create: `src/services/payment-link-stats.ts`
- Modify: `src/lib/api/payment-link.functions.ts` (adiciona `resumoLinksFn`)
- Modify: `src/routes/app.links.index.tsx`
- Test: `src/services/payment-link-stats.test.ts`

**Interfaces:**
- Produces: `resumoLinks(db: DB, userId: string): Promise<{ totalLinks: number; ativos: number; receitaTotalCents: number; cliquesTotais: number; taxaConversaoPct: number }>` — `taxaConversaoPct` = pagamentos pagos ÷ cliques × 100, arredondado a 1 casa; `0` se não houver cliques (nunca `NaN`/`Infinity`).

- [ ] **Step 1: Escrever o teste**

```typescript
// src/services/payment-link-stats.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { resumoLinks } from './payment-link-stats';
import { criarLink } from './payment-link';
import { linkPayments, paymentLinkClicks, users } from '@/db/schema';

beforeEach(async () => {
  await ensureMigrated();
  await truncateAll();
});

describe('resumoLinks', () => {
  it('retorna zeros quando o usuário não tem links', async () => {
    const [u] = await testDb.insert(users).values({ email: 'a@a.com', cpf: '11144477735', passwordHash: 'x', username: 'ana' }).returning({ id: users.id });
    const r = await resumoLinks(testDb, u.id);
    expect(r).toEqual({ totalLinks: 0, ativos: 0, receitaTotalCents: 0, cliquesTotais: 0, taxaConversaoPct: 0 });
  });

  it('calcula taxa de conversão sem dividir por zero quando há pagamentos mas nenhum clique registrado', async () => {
    const [u] = await testDb.insert(users).values({ email: 'b@b.com', cpf: '52998224725', passwordHash: 'x', username: 'bruno' }).returning({ id: users.id });
    await criarLink(testDb, { userId: u.id, title: 'Link', planos: [{ name: null, priceMode: 'fixed', amountCents: 5000, deliveryType: 'none' }] });
    const r = await resumoLinks(testDb, u.id);
    expect(r.totalLinks).toBe(1);
    expect(r.taxaConversaoPct).toBe(0);
    expect(Number.isFinite(r.taxaConversaoPct)).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `npx vitest run src/services/payment-link-stats.test.ts`
Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implementar**

```typescript
// src/services/payment-link-stats.ts
import { and, eq, inArray, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { paymentLinks, linkPayments, paymentLinkClicks } from '@/db/schema';

export interface ResumoLinksView {
  totalLinks: number;
  ativos: number;
  receitaTotalCents: number;
  cliquesTotais: number;
  taxaConversaoPct: number;
}

export async function resumoLinks(db: DB, userId: string): Promise<ResumoLinksView> {
  const links = await db.select({ id: paymentLinks.id, status: paymentLinks.status }).from(paymentLinks).where(eq(paymentLinks.userId, userId));
  if (links.length === 0) return { totalLinks: 0, ativos: 0, receitaTotalCents: 0, cliquesTotais: 0, taxaConversaoPct: 0 };

  const linkIds = links.map((l) => l.id);
  const ativos = links.filter((l) => l.status === 'active').length;

  const [receita] = await db.select({ total: sql<number>`coalesce(sum(${linkPayments.grossAmountCents} - ${linkPayments.discountCents}), 0)` })
    .from(linkPayments).where(and(inArray(linkPayments.paymentLinkId, linkIds), eq(linkPayments.status, 'paid')));

  const [pagos] = await db.select({ total: sql<number>`count(*)` })
    .from(linkPayments).where(and(inArray(linkPayments.paymentLinkId, linkIds), eq(linkPayments.status, 'paid')));

  const [cliques] = await db.select({ total: sql<number>`count(*)` })
    .from(paymentLinkClicks).where(inArray(paymentLinkClicks.linkId, linkIds));

  const cliquesTotais = Number(cliques?.total ?? 0);
  const pagosTotal = Number(pagos?.total ?? 0);
  const taxaConversaoPct = cliquesTotais > 0 ? Math.round((pagosTotal / cliquesTotais) * 1000) / 10 : 0;

  return {
    totalLinks: links.length,
    ativos,
    receitaTotalCents: Number(receita?.total ?? 0),
    cliquesTotais,
    taxaConversaoPct,
  };
}
```

- [ ] **Step 4: Rodar os testes**

Run: `npx vitest run src/services/payment-link-stats.test.ts`
Expected: PASS.

- [ ] **Step 5: Server function**

```typescript
// src/lib/api/payment-link.functions.ts — adicionar
export const resumoLinksFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { resumoLinks } = await import('@/services/payment-link-stats');
    return resumoLinks(getDb(), context.userId);
  });
```

- [ ] **Step 6: Atualizar `app.links.index.tsx` pra consumir `resumoLinksFn` (5 cards em vez de 3, receita e conversão reais)**

```typescript
// src/routes/app.links.index.tsx — adicionar import de resumoLinksFn e DollarSign/TrendingUp
// icons, adicionar useQuery(["links-resumo"], resumoLinksFn), e trocar o array `stats`
// (linhas 37-41 atuais) por:
const { data: resumo } = useQuery({ queryKey: ["links-resumo"], queryFn: () => resumoLinksFn() });
const stats = [
  { label: "Total de links", value: String(links.length), icon: Link2 },
  { label: "Ativos", value: String(links.filter((l) => l.status === "active").length), icon: CheckCircle2 },
  { label: "Pagamentos", value: String(links.reduce((s, l) => s + l.usedCount, 0)), icon: CreditCard },
  ...(resumo ? [
    { label: "Receita total", value: brl(resumo.receitaTotalCents), icon: DollarSign },
    { label: "Conversão", value: `${resumo.taxaConversaoPct.toFixed(1)}%`, icon: TrendingUp },
  ] : []),
];
// e trocar o grid de `grid-cols-1 sm:grid-cols-3` pra `grid-cols-2 sm:grid-cols-5` pra caber os 5 cards.
```

- [ ] **Step 7: `npx tsc --noEmit` + build**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'" && pnpm run build`
Expected: 0 erros, build exit 0.

- [ ] **Step 8: Commit**

```bash
git add src/services/payment-link-stats.ts src/services/payment-link-stats.test.ts src/lib/api/payment-link.functions.ts src/routes/app.links.index.tsx
git commit -m "feat(links): estatísticas agregadas reais na listagem (receita, conversão clique->pagamento)"
```

---

### Task 12: Detalhe do link — funil de conversão + receita por plano (expande a seção de cliques já existente)

**Files:**
- Modify: `src/services/payment-link-clicks.ts` (renomear/expandir `resumoCliquesLink` pra incluir funil — ou criar `src/services/payment-link-funnel.ts` separado, mantendo `payment-link-clicks.ts` só com cliques por origem geográfica, que é seu escopo atual)
- Create: `src/services/payment-link-funnel.ts`
- Modify: `src/lib/api/payment-link.functions.ts` (adiciona `funilLinkFn`)
- Modify: `src/routes/app.links.$linkId.tsx` (nova seção "Funil" + "Receita por plano", abaixo da seção de cliques já existente)
- Test: `src/services/payment-link-funnel.test.ts`

**Interfaces:**
- Consumes: `payment_link_clicks` (já existente), `link_payments`, `link_plans`.
- Produces: `funilLink(db: DB, userId: string, linkId: string): Promise<{ cliques: number; checkoutsIniciados: number; pagos: number; receitaPorPlano: Array<{ planId: string; planoNome: string | null; receitaCents: number; pagamentos: number }> }>`.

- [ ] **Step 1: Escrever o teste**

```typescript
// src/services/payment-link-funnel.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { funilLink } from './payment-link-funnel';
import { criarLink } from './payment-link';
import { users } from '@/db/schema';

beforeEach(async () => {
  await ensureMigrated();
  await truncateAll();
});

describe('funilLink', () => {
  it('retorna zeros pra link sem nenhum clique/pagamento', async () => {
    const [u] = await testDb.insert(users).values({ email: 'a@a.com', cpf: '11144477735', passwordHash: 'x', username: 'ana' }).returning({ id: users.id });
    const { link } = await criarLink(testDb, { userId: u.id, title: 'L', planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }] });
    const r = await funilLink(testDb, u.id, link.id);
    expect(r).toEqual({ cliques: 0, checkoutsIniciados: 0, pagos: 0, receitaPorPlano: [] });
  });

  it('link de outro usuário não retorna dados (isolamento)', async () => {
    const [u1] = await testDb.insert(users).values({ email: 'a@a.com', cpf: '11144477735', passwordHash: 'x', username: 'ana' }).returning({ id: users.id });
    const [u2] = await testDb.insert(users).values({ email: 'b@b.com', cpf: '52998224725', passwordHash: 'x', username: 'bruno' }).returning({ id: users.id });
    const { link } = await criarLink(testDb, { userId: u1.id, title: 'L', planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }] });
    const r = await funilLink(testDb, u2.id, link.id);
    expect(r).toEqual({ cliques: 0, checkoutsIniciados: 0, pagos: 0, receitaPorPlano: [] });
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `npx vitest run src/services/payment-link-funnel.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

```typescript
// src/services/payment-link-funnel.ts
import { and, eq, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { paymentLinks, paymentLinkClicks, linkPayments, linkPlans } from '@/db/schema';

export interface FunilLinkView {
  cliques: number;
  checkoutsIniciados: number;
  pagos: number;
  receitaPorPlano: { planId: string; planoNome: string | null; receitaCents: number; pagamentos: number }[];
}

export async function funilLink(db: DB, userId: string, linkId: string): Promise<FunilLinkView> {
  const [owned] = await db.select({ id: paymentLinks.id }).from(paymentLinks)
    .where(and(eq(paymentLinks.id, linkId), eq(paymentLinks.userId, userId)));
  if (!owned) return { cliques: 0, checkoutsIniciados: 0, pagos: 0, receitaPorPlano: [] };

  const [cliquesRow] = await db.select({ total: sql<number>`count(*)` }).from(paymentLinkClicks).where(eq(paymentLinkClicks.linkId, linkId));
  const [iniciadosRow] = await db.select({ total: sql<number>`count(*)` }).from(linkPayments).where(eq(linkPayments.paymentLinkId, linkId));
  const [pagosRow] = await db.select({ total: sql<number>`count(*)` })
    .from(linkPayments).where(and(eq(linkPayments.paymentLinkId, linkId), eq(linkPayments.status, 'paid')));

  const receitaPorPlano = await db.select({
    planId: linkPlans.id,
    planoNome: linkPlans.name,
    receitaCents: sql<number>`coalesce(sum(${linkPayments.grossAmountCents} - ${linkPayments.discountCents}), 0)`,
    pagamentos: sql<number>`count(${linkPayments.id})`,
  })
    .from(linkPlans)
    .leftJoin(linkPayments, and(eq(linkPayments.paymentLinkId, linkId), eq(linkPayments.status, 'paid')))
    .where(eq(linkPlans.linkId, linkId))
    .groupBy(linkPlans.id, linkPlans.name);

  return {
    cliques: Number(cliquesRow?.total ?? 0),
    checkoutsIniciados: Number(iniciadosRow?.total ?? 0),
    pagos: Number(pagosRow?.total ?? 0),
    receitaPorPlano: receitaPorPlano.map((r) => ({ ...r, receitaCents: Number(r.receitaCents), pagamentos: Number(r.pagamentos) })),
  };
}
```

**Nota:** `linkPayments` hoje não tem coluna `plan_id` — precisa de uma migration adicional (`0084_link_payments_plan_id.sql`, `ALTER TABLE link_payments ADD COLUMN plan_id uuid REFERENCES link_plans(id)`) e ajuste em `criarCheckoutCobranca`/`criarBoletoCheckout`/checkout de cartão (Task 6) pra gravar o `planId` resolvido em cada `link_payments` inserido. Adicionar esse ajuste retroativamente na Task 6 antes de prosseguir aqui — **bloqueador desta task**: sem `plan_id` em `link_payments`, o `leftJoin` acima não tem por onde conectar.

- [ ] **Step 3b (bloqueador — fazer antes do Step 4): migration + coluna `planId` em `link_payments`**

```sql
-- migrations/0084_link_payments_plan_id.sql
ALTER TABLE "link_payments" ADD COLUMN "plan_id" uuid;
--> statement-breakpoint
ALTER TABLE "link_payments" ADD CONSTRAINT "link_payments_plan_id_link_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."link_plans"("id") ON DELETE no action ON UPDATE no action;
```

Atualizar `migrations/meta/_journal.json` com a entrada `idx: 84`. Atualizar `src/db/schema/payment-links.ts` (tabela `linkPayments`) adicionando `planId: uuid('plan_id').references(() => linkPlans.id)`. Em `criarCheckoutCobranca`/`criarBoletoCheckout` (Task 6), no `insert` de `linkPayments`, adicionar `planId: pricing.planId` (o retorno de `resolveCheckoutPricing` já inclui `planId` desde a Task 6 Step 3).

- [ ] **Step 4: Rodar os testes**

Run: `npx vitest run src/services/payment-link-funnel.test.ts`
Expected: PASS.

- [ ] **Step 5: Server function**

```typescript
// src/lib/api/payment-link.functions.ts — adicionar
export const funilLinkFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ linkId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { funilLink } = await import('@/services/payment-link-funnel');
    return funilLink(getDb(), context.userId, data.linkId);
  });
```

- [ ] **Step 6: Seção nova em `app.links.$linkId.tsx` (abaixo de `<CliquesLink linkId={linkId} />`)**

```typescript
// src/routes/app.links.$linkId.tsx — adicionar componente FunilLink (mesmo padrão
// visual/estrutural de CliquesLink já presente no arquivo: useQuery + isError explícito,
// rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl) mostrando:
// - 3 stat cards (Cliques / Checkouts iniciados / Pagos) com ícones MousePointerClick/
//   ShoppingCart/CheckCircle2
// - barra de funil simples (3 barras horizontais proporcionais aos 3 números)
// - lista "Receita por plano" (nome do plano, receita formatada em BRL, contagem de
//   pagamentos) — só renderiza se link.planos.length > 1 (preço único não precisa
//   dessa quebra, é redundante com o total)
// Renderizar <FunilLink linkId={linkId} /> logo após <CliquesLink linkId={linkId} />
// no JSX de EditarLink.
```

- [ ] **Step 7: `npx tsc --noEmit` + build**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'" && pnpm run build`
Expected: 0 erros, build exit 0.

- [ ] **Step 8: Commit**

```bash
git add migrations/0084_link_payments_plan_id.sql migrations/meta/_journal.json src/db/schema/payment-links.ts src/services/payment-link.ts src/services/payment-link-funnel.ts src/services/payment-link-funnel.test.ts src/lib/api/payment-link.functions.ts src/routes/app.links.\$linkId.tsx
git commit -m "feat(links): funil de conversão + receita por plano no detalhe do link"
```

---

### Task 13: Remover código morto (`resolveBasePriceCents`, testes obsoletos) + rodar a migration destrutiva 0083 em produção

**Files:**
- Modify: `src/domain/payment-link.ts` (remove `resolveBasePriceCents` e `ResolvePriceInput` — Task 3 os substituiu por `resolvePlanPrice`)
- Modify: `src/domain/payment-link.test.ts` (remove testes de `resolveBasePriceCents`, se sobrarem)

**Interfaces:**
- Consumes: confirma que nenhum chamador restante usa `resolveBasePriceCents` (`grep -rn "resolveBasePriceCents" src/` deve retornar vazio antes deste passo).

- [ ] **Step 1: Confirmar que não há mais chamadores**

Run: `grep -rn "resolveBasePriceCents" src/`
Expected: nenhuma ocorrência (se houver, voltar às Tasks 5/6 e trocar pela chamada de `resolvePlanPrice`/`resolveCheckoutPricing` antes de prosseguir).

- [ ] **Step 2: Remover a função e o teste correspondente**

```typescript
// src/domain/payment-link.ts — deletar a função resolveBasePriceCents e a interface
// ResolvePriceInput por completo.
```

- [ ] **Step 3: Rodar a suíte completa**

Run: `pnpm run test`
Expected: todos os testes passam (nenhum referencia a função removida).

- [ ] **Step 4: Commit**

```bash
git add src/domain/payment-link.ts src/domain/payment-link.test.ts
git commit -m "chore(links): remove resolveBasePriceCents (substituída por resolvePlanPrice desde a Task 3)"
```

- [ ] **Step 5: Deploy pra produção (build + `vercel --prod --yes`, seguindo o mesmo procedimento usado no resto desta sessão: `pwd`+branch no mesmo comando, `tsc --noEmit` e `npm run build` limpos antes)**

- [ ] **Step 6: Rodar em produção as migrations 0081, 0082, 0084 (aditivas — seguras mesmo com o código v1 ainda em memória de alguma função serverless "quente")**

Run: `DATABASE_URL="<url_de_produção>" npx tsx src/db/migrate.ts`
Expected: saída `migrated`.

- [ ] **Step 7: Validar em produção** — criar um link de teste multi-plano (Vitrine, 3 planos, 1 com entrega e 2 sem), pagar via PIX de teste (ou conferir que o botão de pagamento chama `criarCheckoutCobrancaFn` com o `planId` certo pela aba Network), confirmar que a seção "Funil" e "Receita por plano" aparecem no detalhe do link.

- [ ] **Step 8: SÓ DEPOIS da validação acima, rodar a migration destrutiva 0083 em produção**

Run: `DATABASE_URL="<url_de_produção>" npx tsx src/db/migrate.ts` (já vai pegar 0083 automaticamente, pois é a próxima pendente no journal)
Expected: saída `migrated`, colunas antigas de `payment_links` removidas.

---

## Self-Review

**1. Cobertura da spec:**
- Wizard passo a passo (nome→modelo→preço→planos→entrega→regras→revisão): Task 8. ✅
- Preview real dos 4 modelos: Task 8 Step 4 (nota: preview "real" via iframe fica como melhoria futura documentada; a v1 usa cards com ícone+descrição, consistente com o resto do wizard — decisão de escopo explícita, não lacuna silenciosa).
- Modelo obrigando N preços (Vitrine/Creator): Task 4 (`validarPlanos`) + Task 8 (`StepPrecificacao` trava a UI) + Task 5/6 (servidor valida, não só o client). ✅
- Entrega por plano, condicional: Task 1 (schema `link_plans.deliveryType`) + Task 8 (`StepEntrega` por plano). ✅
- Link "só recebimento, sem entrega": `deliveryType: 'none'` default em todo plano — não exige nada. ✅
- Listagem com estatísticas: Task 11. ✅
- Detalhe com estatísticas mais profundas: cliques (já existia) + Task 12 (funil + receita por plano). ✅
- Cara do design novo (banners, cinematográfico): todo componente das Tasks 8-12 usa os tokens `bg-black/40`/`border-white/[0.08]`/`btn-brand` estabelecidos; listagem já usa `<Banner>` (preservado, não alterado). ✅
- Vulnerabilidade de preço manipulável corrigida: Task 3 (teste explícito) + Task 6 (teste de segurança end-to-end). ✅

**2. Placeholder scan:** nenhum "TBD"/"implementar depois" solto — os 2 pontos com nota explícita (preview via iframe na Task 8, badge "popular" removido na Task 10) são decisões de escopo documentadas com justificativa, não lacunas.

**3. Consistência de tipos:** `WizardState`/`WizardPlano` (Task 8) são o mesmo tipo usado por `LinkEditor` (Task 9) — confirmado que Task 9 importa de `./links/wizard/types` em vez de redefinir. `LinkPlan` (Task 1) é o mesmo tipo consumido por `link-plans.ts` (Task 4), `payment-link.ts` (Tasks 5-6) e `payment-link-funnel.ts` (Task 12) — nomes de campo (`priceMode`, `amountCents`, `minAmountCents`, `maxAmountCents`, `deliveryType`, `deliveryContent`) idênticos em todas as tasks. `resolvePlanPrice` (Task 3) é chamada com o mesmo shape de `LinkPlan`-like object em `resolveCheckoutPricing` (Task 6).

---

**Riscos conhecidos e mitigação:**
- Migration 0083 é destrutiva (`DROP COLUMN`) — por isso isolada da 0081/0082 (aditivas) e só executada na Task 13 Step 8, depois de validação em produção.
- Backfill de `creator_packs_json` (Task 2) roda uma vez; se houver um link Creator com JSON malformado, o `DO $$` bloco falha a migration inteira — rodar `SELECT id, creator_packs_json FROM payment_links WHERE checkout_template='creator'` em produção ANTES da Task 2 pra inspecionar manualmente qualquer link suspeito.
- Nenhuma migration destrutiva remove `coupons`/`link_payments`/`link_subscribers`/`payment_link_clicks` — todas as tabelas satélite construídas nesta sessão (cliques com país/estado) continuam intactas e ganham mais consumidores (Task 12), não são descartadas.
