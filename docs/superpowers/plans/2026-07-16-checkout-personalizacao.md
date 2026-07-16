# Personalização do Checkout Público — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corrigir o banner (nunca renderiza hoje em nenhum dos 5 templates de `/pay/:slug`), adicionar tema claro/escuro por link, personalização real do template Vitrine (foto de perfil, nome, prévias, nota/contagem editáveis — removendo os números inventados fixos no código), selo de segurança em todos os templates, e polir a qualidade visual dos 5 templates mantendo suas identidades.

**Architecture:** Uploads de imagem (banner/avatar/prévias) passam a usar imgbb (host externo) em vez do armazenamento atual em `link_assets` — `payment_links` ganha campos de URL (`banner_image_url`, `avatar_image_url`, `preview_image_urls_json`) no lugar dos antigos baseados em asset interno, mais `checkout_theme` e 3 campos de texto livre do Vitrine (`vitrine_display_name`, `vitrine_rating_label`, `vitrine_content_label`). O wizard (`StepRegras.tsx`) ganha upload de avatar/prévias (só quando o modelo é Vitrine) e um seletor de tema. Os 5 templates de `pay.$slug.tsx` passam a: renderizar o banner de verdade, escolher paleta clara/escura via `view.checkoutTheme`, e mostrar um selo de segurança perto do botão de pagar. O Vitrine para de inventar nota/contagem/foto — usa só dado real ou texto que o vendedor escreveu.

**Tech Stack:** TanStack Start (server functions), Drizzle ORM + Postgres (Neon), React 19, TanStack Query, imgbb API (upload de imagem externo), Zod.

## Global Constraints

- Banco local de teste real disponível (`.env.test` → `DATABASE_URL_TEST`) — rodar testes de verdade contra ele, nunca reportar "passaria" sem rodar (esta sessão já pegou 2 implementadores fazendo isso).
- Nova migration usa índice `0085` — **o campo `"when"` no `_journal.json` PRECISA ser gerado com `Date.now()` real no momento de escrever o arquivo** (não copiar o padrão de incremento fixo dos arquivos anteriores). As migrations 0081-0084 desta mesma sessão nunca rodaram de verdade em produção por exatamente esse motivo: o `"when"` ficou menor que o `created_at` real da última migration aplicada em prod, e o migrator do drizzle silenciosamente não aplicou nada (sem erro). Antes de escrever o valor, rodar `SELECT max(created_at) FROM drizzle.__drizzle_migrations` (local) só pra referência de ordem de grandeza — mas o valor real usado deve ser `Date.now()` do momento em que o arquivo é escrito.
- `npx tsc --noEmit` e, quando o arquivo tocado for de frontend, `pnpm run build` ao final de cada task — baseline atual é ~39 erros pré-existentes em arquivos não relacionados a este plano (não tentar zerar esse baseline, só não piorar).
- Nunca fabricar estatística/dado decorativo sem fonte real — regra já estabelecida nesta sessão (Task 11 do plano anterior). Nota/contagem do Vitrine são texto livre que o VENDEDOR escreveu, nunca um número calculado/inventado pelo código.
- Vocabulário visual cinematográfico (`bg-black/40`, `border-white/[0.08]`, `rounded-2xl`/`rounded-3xl`, `font-mono text-[11px] uppercase tracking-[0.14em] text-white/40`) se aplica ao WIZARD/EDITOR (dentro do app), não ao checkout público — o checkout público mantém sua própria linguagem visual por template (inline styles), conforme já estabelecido em specs anteriores desta sessão.
- Sem toggle de tema pro COMPRADOR ver na hora — o tema é fixo, escolhido pelo vendedor no wizard.

---

## Parte 1 — Schema e serviço

### Task 1: Migration `0085` + schema `payment_links`

**Files:**
- Create: `migrations/0085_checkout_personalizacao.sql`
- Modify: `migrations/meta/_journal.json`
- Modify: `src/db/schema/payment-links.ts`
- Test: `src/services/payment-link.test.ts` (adiciona ao arquivo existente)

**Interfaces:**
- Produces: colunas novas em `payment_links` — `bannerImageUrl: text | null`, `avatarImageUrl: text | null`, `previewImageUrlsJson: text | null` (JSON array de até 6 strings), `checkoutTheme: text` (`'dark'|'light'`, not null, default `'dark'`), `vitrineDisplayName: text | null`, `vitrineRatingLabel: text | null`, `vitrineContentLabel: text | null`. Remove `bannerAssetId`, `previewAssetIdsJson`.

- [ ] **Step 1: Escrever a migration SQL**

```sql
-- migrations/0085_checkout_personalizacao.sql
ALTER TABLE "payment_links" ADD COLUMN "banner_image_url" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "avatar_image_url" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "preview_image_urls_json" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "checkout_theme" text NOT NULL DEFAULT 'dark';
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "vitrine_display_name" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "vitrine_rating_label" text;
--> statement-breakpoint
ALTER TABLE "payment_links" ADD COLUMN "vitrine_content_label" text;
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN "banner_asset_id";
--> statement-breakpoint
ALTER TABLE "payment_links" DROP COLUMN "preview_asset_ids_json";
```

- [ ] **Step 2: Adicionar a entrada no journal (usar `Date.now()` real — ver Global Constraints)**

Rodar `node -e "console.log(Date.now())"` e usar o número impresso como `"when"` (não copiar de outro arquivo). Adicionar ao array `entries` de `migrations/meta/_journal.json`:

```json
    {
      "idx": 85,
      "version": "7",
      "when": <COLAR_O_NUMERO_REAL_AQUI>,
      "tag": "0085_checkout_personalizacao",
      "breakpoints": true
    }
```

- [ ] **Step 3: Atualizar o schema TS**

```typescript
// src/db/schema/payment-links.ts — no objeto `paymentLinks`:
// REMOVER a linha: bannerAssetId: uuid('banner_asset_id').references(() => linkAssets.id),
// REMOVER a linha: previewAssetIdsJson: text('preview_asset_ids_json'),
// ADICIONAR no lugar (mesma posição relativa):
  bannerImageUrl: text('banner_image_url'),
  avatarImageUrl: text('avatar_image_url'),
  previewImageUrlsJson: text('preview_image_urls_json'),
  checkoutTheme: text('checkout_theme').notNull().default('dark'),
  vitrineDisplayName: text('vitrine_display_name'),
  vitrineRatingLabel: text('vitrine_rating_label'),
  vitrineContentLabel: text('vitrine_content_label'),
```

Remover também o `import { linkAssets } from './link-assets';` do topo do arquivo **só se** nenhum outro campo da tabela ainda o usar — conferir com `grep -n "linkAssets" src/db/schema/payment-links.ts` antes de remover (deve sobrar zero usos depois da Task 1; se sobrar algum, manter o import).

- [ ] **Step 4: Rodar o teste da suíte de link (via `ensureMigrated()`, aplica a migration de verdade contra o Postgres local de teste)**

Run: `npx vitest run src/services/payment-link.test.ts`
Expected: os testes existentes continuam passando (nenhum ainda usa os campos novos — isso é só a base de schema).

- [ ] **Step 5: `npx tsc --noEmit` — confirmar a lista de erros esperada**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'"`
Expected: novos erros aparecem em todo arquivo que ainda referencia `bannerAssetId`/`previewAssetIdsJson` (`src/services/payment-link.ts`, `payment-link.functions.ts`, `LinkWizard.tsx`, `LinkEditor.tsx`, `app.links.$linkId.tsx`, `pay.$slug.tsx`, `CheckoutPreviewMock.tsx`) — esperado, corrigido pelas Tasks 3-9. Confirmar que a lista bate com esse conjunto (não deve haver erro em arquivo fora dele).

- [ ] **Step 6: Commit**

```bash
git add migrations/0085_checkout_personalizacao.sql migrations/meta/_journal.json src/db/schema/payment-links.ts
git commit -m "feat(links): schema pra personalização de checkout (banner/avatar/prévias via URL, tema, campos Vitrine)"
```

---

### Task 2: Upload via imgbb

**Files:**
- Create: `src/lib/imgbb.ts`
- Create: `src/lib/imgbb.test.ts`
- Modify: `src/services/provider-credentials.ts`
- Modify: `src/lib/api/link-asset.functions.ts`

**Interfaces:**
- Produces: `uploadToImgbb(apiKey: string, dataBase64: string): Promise<{ url: string }>`; `uploadImgbbAssetFn` (server function, input `{ dataBase64: string }`, output `{ url: string }`).

- [ ] **Step 1: Escrever o teste de `uploadToImgbb`**

```typescript
// src/lib/imgbb.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { uploadToImgbb } from './imgbb';

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; vi.restoreAllMocks(); });

describe('uploadToImgbb', () => {
  it('retorna a url em caso de sucesso', async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({
      success: true, status: 200, data: { url: 'https://i.ibb.co/abc123/foo.png' },
    }), { status: 200 })) as unknown as typeof fetch;

    const r = await uploadToImgbb('fake-key', 'ZmFrZS1iYXNlNjQ=');
    expect(r).toEqual({ url: 'https://i.ibb.co/abc123/foo.png' });
  });

  it('lança erro quando a resposta não tem status ok', async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({
      success: false, status: 400, error: { message: 'invalid key' },
    }), { status: 400 })) as unknown as typeof fetch;

    await expect(uploadToImgbb('bad-key', 'ZmFrZQ==')).rejects.toThrow(/imgbb/);
  });

  it('lança erro quando a resposta não tem data.url mesmo com status 200', async () => {
    global.fetch = vi.fn(async () => new Response(JSON.stringify({ success: true, status: 200 }), { status: 200 })) as unknown as typeof fetch;

    await expect(uploadToImgbb('key', 'ZmFrZQ==')).rejects.toThrow(/imgbb/);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `npx vitest run src/lib/imgbb.test.ts`
Expected: FAIL (`./imgbb` não existe).

- [ ] **Step 3: Implementar `uploadToImgbb`**

```typescript
// src/lib/imgbb.ts
/** Upload de imagem pro imgbb (api.imgbb.com) — usado por banner/avatar/prévias do link
 *  de pagamento (substitui o armazenamento anterior em `link_assets`, ver Task 2 do plano
 *  de personalização de checkout). `dataBase64` é o conteúdo puro em base64, sem o prefixo
 *  `data:image/...;base64,`. */
export async function uploadToImgbb(apiKey: string, dataBase64: string): Promise<{ url: string }> {
  const form = new URLSearchParams();
  form.set('key', apiKey);
  form.set('image', dataBase64);

  const res = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: form });
  const json = await res.json().catch(() => null) as { data?: { url?: string } } | null;

  if (!res.ok || !json?.data?.url) {
    throw new Error(`imgbb: upload falhou (status ${res.status})`);
  }
  return { url: json.data.url };
}
```

- [ ] **Step 4: Rodar o teste de novo**

Run: `npx vitest run src/lib/imgbb.test.ts`
Expected: PASS (3/3).

- [ ] **Step 5: Credencial nova (`provider_credentials`)**

```typescript
// src/services/provider-credentials.ts — trocar:
export type Provider = 'asaas' | 'ggpix' | 'didit';
// por:
export type Provider = 'asaas' | 'ggpix' | 'didit' | 'imgbb';

// e no objeto ENV_VAR_MAP, adicionar a entrada (depois de `didit: {...}`):
  imgbb: {
    API_KEY: 'IMGBB_API_KEY',
  },
```

- [ ] **Step 6: Server function `uploadImgbbAssetFn`**

```typescript
// src/lib/api/link-asset.functions.ts — adicionar ao final do arquivo
export const uploadImgbbAssetFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    dataBase64: z.string().min(1).max(2_000_000), // ~1.5MB em base64, folga sobre o limite de 1MB do arquivo original
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCredential } = await import('@/services/provider-credentials');
    const { uploadToImgbb } = await import('@/lib/imgbb');
    const { DomainError } = await import('@/lib/errors');
    const db = getDb();
    const apiKey = await getCredential(db, 'imgbb', 'API_KEY');
    if (!apiKey) throw new DomainError('upload de imagem não configurado (imgbb)', 'IMGBB_NOT_CONFIGURED');
    return uploadToImgbb(apiKey, data.dataBase64);
  });
```

- [ ] **Step 7: `npx tsc --noEmit`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'"`
Expected: 0 erros novos nesses 3 arquivos (baseline da Task 1 continua igual).

- [ ] **Step 8: Commit**

```bash
git add src/lib/imgbb.ts src/lib/imgbb.test.ts src/services/provider-credentials.ts src/lib/api/link-asset.functions.ts
git commit -m "feat(links): upload de imagem via imgbb (banner/avatar/prévias)"
```

---

### Task 3: `criarLink`/`atualizarLink`/`getCheckoutView` — novos campos

**Files:**
- Modify: `src/services/payment-link.ts`
- Test: `src/services/payment-link.test.ts`, `src/services/payment-link-checkout.test.ts` (ou onde `getCheckoutView` já é testado — checar com `grep -rn "getCheckoutView" src/services/*.test.ts` antes de escrever, adicionar ao arquivo certo)

**Interfaces:**
- Consumes: nenhuma nova (usa os campos do schema da Task 1).
- Produces: `CriarLinkArgs`/`AtualizarLinkArgs` com `bannerImageUrl?`, `avatarImageUrl?`, `previewImageUrls?: string[]` (máx 6, validado aqui — não só no zod, pra cobrir qualquer chamador direto do serviço), `checkoutTheme?: 'dark'|'light'`, `vitrineDisplayName?`, `vitrineRatingLabel?`, `vitrineContentLabel?`. `CheckoutView` com os mesmos campos (mais `previewImageUrls: string[]`, sempre `[]` se vazio) no lugar de `bannerAssetId`/`avatarAssetId` (que deixa de vir de `users.avatarAssetId`)/`previewAssetIds`.

- [ ] **Step 1: Escrever os testes (RED)**

```typescript
// src/services/payment-link.test.ts — adicionar
it('cria link com banner/avatar/prévias/tema/campos do Vitrine', async () => {
  const { userId } = await seedUser();
  const { link } = await criarLink(testDb, {
    userId, title: 'Vitrine', checkoutTemplate: 'creator',
    planos: [
      { name: 'A', priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' },
      { name: 'B', priceMode: 'fixed', amountCents: 2000, deliveryType: 'none' },
    ],
    bannerImageUrl: 'https://i.ibb.co/banner.png',
    avatarImageUrl: 'https://i.ibb.co/avatar.png',
    previewImageUrls: ['https://i.ibb.co/1.png', 'https://i.ibb.co/2.png'],
    checkoutTheme: 'light',
    vitrineDisplayName: 'Loja da Ana',
    vitrineRatingLabel: '4.9 ★',
    vitrineContentLabel: '62 conteúdos',
  });
  expect(link.bannerImageUrl).toBe('https://i.ibb.co/banner.png');
  expect(link.avatarImageUrl).toBe('https://i.ibb.co/avatar.png');
  expect(link.checkoutTheme).toBe('light');
  expect(link.vitrineDisplayName).toBe('Loja da Ana');
  expect(link.vitrineRatingLabel).toBe('4.9 ★');
  expect(link.vitrineContentLabel).toBe('62 conteúdos');
});

it('rejeita mais de 6 imagens de prévia', async () => {
  const { userId } = await seedUser();
  const seven = Array.from({ length: 7 }, (_, i) => `https://i.ibb.co/${i}.png`);
  await expect(criarLink(testDb, {
    userId, title: 'X', checkoutTemplate: 'simples',
    planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    previewImageUrls: seven,
  })).rejects.toThrow('MUITAS_PREVIAS');
});

it('atualizarLink preserva banner/tema existentes quando não enviados', async () => {
  const { userId } = await seedUser();
  const { link } = await criarLink(testDb, {
    userId, title: 'Y', checkoutTemplate: 'simples',
    planos: [{ name: null, priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' }],
    bannerImageUrl: 'https://i.ibb.co/banner.png', checkoutTheme: 'light',
  });
  const { link: updated } = await atualizarLink(testDb, { userId, id: link.id, title: 'Y renomeado' });
  expect(updated.bannerImageUrl).toBe('https://i.ibb.co/banner.png');
  expect(updated.checkoutTheme).toBe('light');
});
```

```typescript
// no arquivo de teste onde getCheckoutView já é coberto (ex.: payment-link-checkout.test.ts),
// adicionar:
it('getCheckoutView retorna os campos de personalização e nunca usa o avatar da CONTA', async () => {
  const { userId } = await seedUser();
  // seedUser deve criar o usuário com algum avatarAssetId de conta, se o factory já suportar;
  // caso não suporte, este teste só precisa confirmar que o campo do link (avatarImageUrl)
  // é o que aparece em `view.avatarImageUrl`, independente do que exista em `users`.
  const { link } = await criarLink(testDb, {
    userId, title: 'Z', checkoutTemplate: 'creator',
    planos: [
      { name: 'A', priceMode: 'fixed', amountCents: 1000, deliveryType: 'none' },
      { name: 'B', priceMode: 'fixed', amountCents: 2000, deliveryType: 'none' },
    ],
    avatarImageUrl: 'https://i.ibb.co/link-avatar.png',
    previewImageUrls: ['https://i.ibb.co/p1.png'],
    checkoutTheme: 'light',
    vitrineDisplayName: 'Loja da Ana',
  });
  const view = await getCheckoutView(testDb, link.slug);
  expect(view?.avatarImageUrl).toBe('https://i.ibb.co/link-avatar.png');
  expect(view?.previewImageUrls).toEqual(['https://i.ibb.co/p1.png']);
  expect(view?.checkoutTheme).toBe('light');
  expect(view?.vitrineDisplayName).toBe('Loja da Ana');
  expect(view?.vitrineRatingLabel).toBeNull();
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `npx vitest run src/services/payment-link.test.ts`
Expected: FAIL (campos não existem em `CriarLinkArgs`/schema TS ainda não aplicado — os testes vão falhar por tipo/runtime).

- [ ] **Step 3: Implementar — `CriarLinkArgs`/`validatePreviewImageUrls`/`criarLink`**

```typescript
// src/services/payment-link.ts — em CriarLinkArgs, adicionar (mesma posição de bannerAssetId/previewAssetIdsJson, que SAEM):
export interface CriarLinkArgs {
  userId: string;
  title: string;
  description?: string;
  planos: PlanoInput[];
  feeMode?: "absorb" | "pass";
  wallet?: WalletId;
  bannerImageUrl?: string | null;
  avatarImageUrl?: string | null;
  previewImageUrls?: string[];
  checkoutTheme?: "dark" | "light";
  vitrineDisplayName?: string | null;
  vitrineRatingLabel?: string | null;
  vitrineContentLabel?: string | null;
  primaryColor?: string;
  accentColor?: string;
  nameFieldMode?: FieldMode;
  emailFieldMode?: FieldMode;
  cpfFieldMode?: FieldMode;
  expiresAt?: Date | null;
  maxUses?: number | null;
  checkoutTemplate?: "simples" | "creator" | "formal" | "completo";
  acceptsBoleto?: boolean;
  acceptsCard?: boolean;
  maxInstallments?: number;
  maxInstallmentsNoInterest?: number;
}

// nova função de validação, ao lado de validateColors:
function validatePreviewImageUrls(urls?: string[]): void {
  if (urls && urls.length > 6) {
    throw new DomainError("máximo de 6 imagens de prévia", "MUITAS_PREVIAS");
  }
}
```

```typescript
// dentro de criarLink, logo após validateMaxInstallments(...):
  validatePreviewImageUrls(args.previewImageUrls);

// no .values({...}) do insert, trocar:
//   bannerAssetId: args.bannerAssetId ?? null,
//   ...
//   previewAssetIdsJson: args.previewAssetIdsJson ?? null,
// por:
          bannerImageUrl: args.bannerImageUrl ?? null,
          avatarImageUrl: args.avatarImageUrl ?? null,
          previewImageUrlsJson: args.previewImageUrls ? JSON.stringify(args.previewImageUrls) : null,
          checkoutTheme: args.checkoutTheme ?? "dark",
          vitrineDisplayName: args.vitrineDisplayName ?? null,
          vitrineRatingLabel: args.vitrineRatingLabel ?? null,
          vitrineContentLabel: args.vitrineContentLabel ?? null,
```

- [ ] **Step 4: `atualizarLink` — mesmo padrão "preserva se não enviado" já usado pros outros campos opcionais**

```typescript
// dentro de atualizarLink, logo após validateColors(args):
  validatePreviewImageUrls(args.previewImageUrls);

// no .set({...}) do update, trocar:
//   bannerAssetId: args.bannerAssetId === undefined ? existing.bannerAssetId : args.bannerAssetId,
//   ...
//   previewAssetIdsJson: args.previewAssetIdsJson === undefined ? existing.previewAssetIdsJson : args.previewAssetIdsJson,
// por:
      bannerImageUrl: args.bannerImageUrl === undefined ? existing.bannerImageUrl : args.bannerImageUrl,
      avatarImageUrl: args.avatarImageUrl === undefined ? existing.avatarImageUrl : args.avatarImageUrl,
      previewImageUrlsJson: args.previewImageUrls === undefined
        ? existing.previewImageUrlsJson
        : JSON.stringify(args.previewImageUrls),
      checkoutTheme: args.checkoutTheme ?? existing.checkoutTheme,
      vitrineDisplayName: args.vitrineDisplayName === undefined ? existing.vitrineDisplayName : args.vitrineDisplayName,
      vitrineRatingLabel: args.vitrineRatingLabel === undefined ? existing.vitrineRatingLabel : args.vitrineRatingLabel,
      vitrineContentLabel: args.vitrineContentLabel === undefined ? existing.vitrineContentLabel : args.vitrineContentLabel,
```

Nota: `AtualizarLinkArgs extends Partial<Omit<CriarLinkArgs, "planos">>` já herda os campos novos automaticamente (interface existente, sem mudança extra).

- [ ] **Step 5: `CheckoutView`/`getCheckoutView`**

```typescript
// src/services/payment-link.ts — CheckoutView: trocar
//   bannerAssetId: string | null;
//   ...
//   previewAssetIds: string[];
//   avatarAssetId: string | null;
// por:
export interface CheckoutView {
  linkId: string;
  slug: string;
  title: string;
  description: string | null;
  planos: CheckoutViewPlano[];
  feeMode: "absorb" | "pass";
  bannerImageUrl: string | null;
  avatarImageUrl: string | null;
  previewImageUrls: string[];
  checkoutTheme: "dark" | "light";
  vitrineDisplayName: string | null;
  vitrineRatingLabel: string | null;
  vitrineContentLabel: string | null;
  primaryColor: string;
  accentColor: string;
  fields: { name: FieldMode; email: FieldMode; cpf: FieldMode };
  expired: boolean;
  paused: boolean;
  exhausted: boolean;
  checkoutTemplate: "simples" | "creator" | "formal" | "completo";
  subscriberCount: number;
  acceptsBoleto: boolean;
  acceptsCard: boolean;
  maxInstallments: number;
  maxInstallmentsNoInterest: number;
}
```

```typescript
// dentro de getCheckoutView: REMOVER o bloco que busca users.avatarAssetId
// (const [userRow] = await db.select({ avatarAssetId: users.avatarAssetId })...) —
// o avatar deixa de vir da conta, é só do link agora. Se `users`/`eq` deixarem de ser
// usados em algum outro lugar do arquivo, checar com grep antes de remover o import.

// no objeto de retorno, trocar:
//   bannerAssetId: l.bannerAssetId,
//   ...
//   previewAssetIds: l.previewAssetIdsJson ? JSON.parse(l.previewAssetIdsJson) as string[] : [],
//   avatarAssetId: userRow?.avatarAssetId ?? null,
// por:
    bannerImageUrl: l.bannerImageUrl,
    avatarImageUrl: l.avatarImageUrl,
    previewImageUrls: l.previewImageUrlsJson ? JSON.parse(l.previewImageUrlsJson) as string[] : [],
    checkoutTheme: (l.checkoutTheme as "dark" | "light") ?? "dark",
    vitrineDisplayName: l.vitrineDisplayName,
    vitrineRatingLabel: l.vitrineRatingLabel,
    vitrineContentLabel: l.vitrineContentLabel,
```

- [ ] **Step 6: Rodar os testes**

Run: `npx vitest run src/services/payment-link.test.ts src/services/payment-link-checkout.test.ts`
Expected: PASS em todos (incluindo os já existentes — nenhuma quebra).

- [ ] **Step 7: `npx tsc --noEmit`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'"`
Expected: erros restantes concentrados em `payment-link.functions.ts`, `LinkWizard.tsx`, `LinkEditor.tsx`, `app.links.$linkId.tsx`, `pay.$slug.tsx`, `CheckoutPreviewMock.tsx` (Tasks 4-9 corrigem).

- [ ] **Step 8: Commit**

```bash
git add src/services/payment-link.ts src/services/payment-link.test.ts src/services/payment-link-checkout.test.ts
git commit -m "feat(links): criarLink/atualizarLink/getCheckoutView com banner/avatar/prévias/tema/campos Vitrine"
```

---

### Task 4: `payment-link.functions.ts` — zod schema

**Files:**
- Modify: `src/lib/api/payment-link.functions.ts`

**Interfaces:**
- Consumes: `CriarLinkArgs`/`CheckoutView` (Task 3).
- Produces: `baseLinkInput` com os campos novos validados.

- [ ] **Step 1: Atualizar `baseLinkInput`**

```typescript
// src/lib/api/payment-link.functions.ts — em baseLinkInput, remover:
//   bannerAssetId: z.string().uuid().nullable().optional(),
//   ...
//   previewAssetIdsJson: z.string().nullable().optional(),
// adicionar no lugar:
  bannerImageUrl: z.string().url().nullable().optional(),
  avatarImageUrl: z.string().url().nullable().optional(),
  previewImageUrls: z.array(z.string().url()).max(6).optional(),
  checkoutTheme: z.enum(['dark', 'light']).optional(),
  vitrineDisplayName: z.string().max(80).nullable().optional(),
  vitrineRatingLabel: z.string().max(40).nullable().optional(),
  vitrineContentLabel: z.string().max(40).nullable().optional(),
```

`criarLinkFn`/`atualizarLinkFn` já fazem `...data` (spread) — nenhuma mudança de handler necessária, os campos passam direto pro serviço.

- [ ] **Step 2: `npx tsc --noEmit`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'"`
Expected: erro deste arquivo específico desaparece; restantes em `LinkWizard.tsx`/`LinkEditor.tsx`/`app.links.$linkId.tsx`/`pay.$slug.tsx`/`CheckoutPreviewMock.tsx` (Tasks 5-9).

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/payment-link.functions.ts
git commit -m "feat(links): zod schema de criarLinkFn/atualizarLinkFn com campos de personalização"
```

---

## Parte 2 — Wizard

### Task 5: `wizard/types.ts` + `StepRegras.tsx`

**Files:**
- Modify: `src/components/app/links/wizard/types.ts`
- Modify: `src/components/app/links/wizard/StepRegras.tsx`

**Interfaces:**
- Consumes: `uploadImgbbAssetFn` (Task 2).
- Produces: `WizardState` com os campos novos; `StepRegras` com seletor de tema (todos os modelos) e, só quando `state.checkoutTemplate === 'creator'`, upload de avatar + galeria de até 6 prévias + campos de texto (nome/nota/contagem).

- [ ] **Step 1: `WizardState`/`INITIAL_WIZARD_STATE`**

```typescript
// src/components/app/links/wizard/types.ts — em WizardState, trocar:
//   bannerAssetId: string | null;
// por (mesma posição):
  bannerImageUrl: string | null;
  avatarImageUrl: string | null;
  previewImageUrls: string[];
  checkoutTheme: "dark" | "light";
  vitrineDisplayName: string;
  vitrineRatingLabel: string;
  vitrineContentLabel: string;
```

```typescript
// INITIAL_WIZARD_STATE — trocar `bannerAssetId: null,` por:
  bannerImageUrl: null, avatarImageUrl: null, previewImageUrls: [],
  checkoutTheme: "dark", vitrineDisplayName: "", vitrineRatingLabel: "", vitrineContentLabel: "",
```

- [ ] **Step 2: `StepRegras.tsx` — trocar upload de banner pra imgbb + seletor de tema + bloco Vitrine**

```typescript
// src/components/app/links/wizard/StepRegras.tsx — trocar o import:
// import { uploadAssetFn } from "@/lib/api/link-asset.functions";
// por:
import { uploadImgbbAssetFn } from "@/lib/api/link-asset.functions";
```

```typescript
// handleFile (banner) — trocar a chamada e o patch:
//   const r = await uploadAssetFn({ data: { mime: file.type as "image/png", dataBase64 } });
//   patch({ bannerAssetId: r.id });
// por:
      const r = await uploadImgbbAssetFn({ data: { dataBase64 } });
      patch({ bannerImageUrl: r.url });
```

```typescript
// no JSX do botão de banner, trocar:
//   {state.bannerAssetId ? "Trocar banner" : "Enviar banner"}
// por:
            {state.bannerImageUrl ? "Trocar banner" : "Enviar banner"}
```

- [ ] **Step 3: Novo estado local + handlers de upload de avatar/prévia (mesmo padrão de validação de `handleFile`, reaproveitado)**

```typescript
// StepRegras.tsx — adicionar logo abaixo de `const [uploading, setUploading] = useState(false);`
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingPreview, setUploadingPreview] = useState(false);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const previewFileRef = useRef<HTMLInputElement>(null);

  async function readFileAsBase64(file: File): Promise<string> {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res((fr.result as string).split(",")[1]);
      fr.onerror = rej;
      fr.readAsDataURL(file);
    });
  }

  function validateImageFile(file: File): string | null {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return "Use PNG, JPEG ou WebP";
    if (file.size > 1_048_576) return "Imagem acima de 1 MB";
    return null;
  }

  const handleAvatarFile = async (file: File) => {
    const err = validateImageFile(file);
    if (err) { toast.error(err); return; }
    setUploadingAvatar(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const r = await uploadImgbbAssetFn({ data: { dataBase64 } });
      patch({ avatarImageUrl: r.url });
      toast.success("Foto de perfil enviada");
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Falha no upload");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePreviewFile = async (file: File) => {
    if (state.previewImageUrls.length >= 6) { toast.error("Máximo de 6 prévias"); return; }
    const err = validateImageFile(file);
    if (err) { toast.error(err); return; }
    setUploadingPreview(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const r = await uploadImgbbAssetFn({ data: { dataBase64 } });
      patch({ previewImageUrls: [...state.previewImageUrls, r.url] });
    } catch (e) {
      toast.error((e as { message?: string })?.message ?? "Falha no upload");
    } finally {
      setUploadingPreview(false);
    }
  };
```

- [ ] **Step 4: Seletor de tema (todos os modelos) — adicionar dentro da seção "Aparência", antes do bloco de cor primária/destaque**

```tsx
{/* dentro de <div className="space-y-4"> da seção Aparência, logo após o bloco de banner: */}
<div>
  <p className="text-sm font-medium text-white">Tema do checkout</p>
  <div className="mt-2 flex gap-2">
    {(["dark", "light"] as const).map((t) => (
      <button
        key={t}
        type="button"
        onClick={() => patch({ checkoutTheme: t })}
        className={`rounded-lg border px-3.5 py-2 text-[13px] font-medium transition-colors ${
          state.checkoutTheme === t
            ? "border-[#ff6a00]/50 bg-[#ff6a00]/[0.06] text-white"
            : "border-white/[0.08] text-white/55 hover:border-white/20 hover:text-white"
        }`}
      >
        {t === "dark" ? "Escuro" : "Claro"}
      </button>
    ))}
  </div>
</div>
```

- [ ] **Step 5: Bloco condicional Vitrine — adicionar ao final da seção "Aparência" (depois do bloco de cores), só quando `state.checkoutTemplate === "creator"`**

```tsx
{state.checkoutTemplate === "creator" && (
  <div className="space-y-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
    <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Perfil da Vitrine</p>

    <div>
      <p className="text-sm font-medium text-white">Foto de perfil</p>
      <input
        ref={avatarFileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => e.target.files?.[0] && handleAvatarFile(e.target.files[0])}
      />
      <button
        type="button"
        onClick={() => avatarFileRef.current?.click()}
        disabled={uploadingAvatar}
        className="mt-2 inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-sm text-white/80 transition-colors hover:border-white/20"
      >
        {uploadingAvatar ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{" "}
        {state.avatarImageUrl ? "Trocar foto" : "Enviar foto"}
      </button>
    </div>

    <div>
      <p className="text-sm font-medium text-white">Prévias ({state.previewImageUrls.length}/6)</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {state.previewImageUrls.map((url, i) => (
          <div key={url} className="relative h-16 w-16 overflow-hidden rounded-lg border border-white/[0.08]">
            <img src={url} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => patch({ previewImageUrls: state.previewImageUrls.filter((_, idx) => idx !== i) })}
              className="absolute right-0.5 top-0.5 rounded-full bg-black/70 px-1.5 text-[11px] text-white"
            >
              ×
            </button>
          </div>
        ))}
      </div>
      {state.previewImageUrls.length < 6 && (
        <>
          <input
            ref={previewFileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => e.target.files?.[0] && handlePreviewFile(e.target.files[0])}
          />
          <button
            type="button"
            onClick={() => previewFileRef.current?.click()}
            disabled={uploadingPreview}
            className="mt-2 inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-2.5 text-sm text-white/80 transition-colors hover:border-white/20"
          >
            {uploadingPreview ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Adicionar prévia
          </button>
        </>
      )}
    </div>

    <label className="block">
      <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nome de exibição</span>
      <input
        value={state.vitrineDisplayName}
        onChange={(e) => patch({ vitrineDisplayName: e.target.value })}
        placeholder={state.title || "Nome que aparece no topo do checkout"}
        className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
      />
    </label>
    <div className="grid grid-cols-2 gap-3">
      <label className="block">
        <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Nota (opcional)</span>
        <input
          value={state.vitrineRatingLabel}
          onChange={(e) => patch({ vitrineRatingLabel: e.target.value })}
          placeholder="Ex.: 4.9 ★"
          className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />
      </label>
      <label className="block">
        <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Contagem (opcional)</span>
        <input
          value={state.vitrineContentLabel}
          onChange={(e) => patch({ vitrineContentLabel: e.target.value })}
          placeholder="Ex.: 62 conteúdos"
          className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-2.5 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
        />
      </label>
    </div>
  </div>
)}
```

- [ ] **Step 6: `npx tsc --noEmit` + `pnpm run build`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'" && pnpm run build`
Expected: 0 erros nestes 2 arquivos; build passa. Erros restantes só em `LinkWizard.tsx`/`LinkEditor.tsx`/`app.links.$linkId.tsx`/`pay.$slug.tsx`/`CheckoutPreviewMock.tsx` (próximas tasks).

- [ ] **Step 7: Commit**

```bash
git add src/components/app/links/wizard/types.ts src/components/app/links/wizard/StepRegras.tsx
git commit -m "feat(links): wizard — upload de banner via imgbb, tema, perfil da Vitrine (avatar/prévias/nome/nota)"
```

---

### Task 6: `LinkWizard.tsx` + `LinkEditor.tsx` + `app.links.$linkId.tsx` — threading do payload

**Files:**
- Modify: `src/components/app/links/LinkWizard.tsx`
- Modify: `src/components/app/LinkEditor.tsx`
- Modify: `src/routes/app.links.$linkId.tsx`

**Interfaces:**
- Consumes: `criarLinkFn`/`atualizarLinkFn` (Task 4), `WizardState` (Task 5).

- [ ] **Step 1: `LinkWizard.tsx` — payload de `criarLinkFn`**

```typescript
// src/components/app/links/LinkWizard.tsx — dentro do mutationFn de `criar`, trocar:
//   bannerAssetId: state.bannerAssetId,
// por:
        bannerImageUrl: state.bannerImageUrl,
        avatarImageUrl: state.avatarImageUrl,
        previewImageUrls: state.previewImageUrls,
        checkoutTheme: state.checkoutTheme,
        vitrineDisplayName: state.vitrineDisplayName || null,
        vitrineRatingLabel: state.vitrineRatingLabel || null,
        vitrineContentLabel: state.vitrineContentLabel || null,
```

- [ ] **Step 2: `LinkEditor.tsx` — mesmo payload em `atualizarLinkFn`**

```typescript
// src/components/app/LinkEditor.tsx — dentro do mutationFn de `salvar`, trocar:
//   bannerAssetId: state.bannerAssetId,
// por (mesmo bloco de campos acima):
          bannerImageUrl: state.bannerImageUrl,
          avatarImageUrl: state.avatarImageUrl,
          previewImageUrls: state.previewImageUrls,
          checkoutTheme: state.checkoutTheme,
          vitrineDisplayName: state.vitrineDisplayName || null,
          vitrineRatingLabel: state.vitrineRatingLabel || null,
          vitrineContentLabel: state.vitrineContentLabel || null,
```

- [ ] **Step 3: `app.links.$linkId.tsx` — mapeamento de `initial`**

```typescript
// src/routes/app.links.$linkId.tsx — dentro do objeto `initial={{...}}`, trocar:
//   bannerAssetId: link.bannerAssetId,
// por:
          bannerImageUrl: link.bannerImageUrl,
          avatarImageUrl: link.avatarImageUrl,
          previewImageUrls: link.previewImageUrlsJson ? JSON.parse(link.previewImageUrlsJson) as string[] : [],
          checkoutTheme: (link.checkoutTheme as "dark" | "light") ?? "dark",
          vitrineDisplayName: link.vitrineDisplayName ?? "",
          vitrineRatingLabel: link.vitrineRatingLabel ?? "",
          vitrineContentLabel: link.vitrineContentLabel ?? "",
```

- [ ] **Step 4: `npx tsc --noEmit` + `pnpm run build`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'" && pnpm run build`
Expected: 0 erros nesses 3 arquivos. Erros restantes só em `pay.$slug.tsx`/`CheckoutPreviewMock.tsx` (Tasks 7-9).

- [ ] **Step 5: Commit**

```bash
git add src/components/app/links/LinkWizard.tsx src/components/app/LinkEditor.tsx src/routes/app.links.\$linkId.tsx
git commit -m "feat(links): wizard/editor mandam e recebem os campos novos de personalização"
```

---

## Parte 3 — Checkout público

### Task 7: `CheckoutPreviewMock.tsx` + `SecuritySeal` compartilhado + `CheckoutPage` (template Direto) — banner real, tema, selo

**Files:**
- Modify: `src/components/app/links/CheckoutPreviewMock.tsx`
- Modify: `src/routes/pay.$slug.tsx`

**Interfaces:**
- Produces: `SecuritySeal` (componente compartilhado, usado por todos os 5 templates a partir daqui); `CheckoutPage` (template Direto) com banner real, paleta clara/escura via `view.checkoutTheme`, e selo de segurança.

- [ ] **Step 1: `CheckoutPreviewMock.tsx` — trocar leitura de `bannerAssetId` por `bannerImageUrl`**

Ler o arquivo atual (`src/components/app/links/CheckoutPreviewMock.tsx`) e trocar toda referência a `bannerAssetId`/`/api/link-asset/${bannerAssetId}` por `bannerImageUrl` direto (já é uma URL completa agora, sem montar o path `/api/link-asset/...`). Mesma troca pra qualquer referência de avatar/prévia que o mock já tenha (`avatarAssetId`→`avatarImageUrl`, `previewAssetIds`→`previewImageUrls`, sem prefixo de path).

- [ ] **Step 2: Componente `SecuritySeal` compartilhado — adicionar em `pay.$slug.tsx`, logo após `LockIcon`**

```tsx
// src/routes/pay.$slug.tsx — adicionar depois da função LockIcon()
/** Selo de confiança perto do botão de pagar — mesmo texto nos 5 templates. */
function SecuritySeal({ color }: { color: string }) {
  return (
    <p style={{
      display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
      fontSize: 12, color, opacity: 0.7, marginTop: 10, fontFamily: FONT,
    }}>
      <Lock style={{ width: 12, height: 12 }} /> Pagamento 100% seguro
    </p>
  );
}
```

- [ ] **Step 3: `CheckoutPage` — banner real**

```tsx
// dentro de CheckoutPage, no bloco `<div className="mx-auto max-w-md px-6 py-10">`,
// ANTES do primeiro filho ({paid ? ... : result ? ... : ...}), adicionar:
{view.bannerImageUrl && (
  <img
    src={view.bannerImageUrl}
    alt=""
    style={{ width: "100%", aspectRatio: "16/6", objectFit: "cover", borderRadius: 16, marginBottom: 24 }}
  />
)}
```

- [ ] **Step 4: `CheckoutPage` — paleta clara/escura**

O template hoje é sempre claro (`background: "#FAFAF8"`, texto `#0D0D0D`). Adicionar a variante escura e escolher via `view.checkoutTheme`:

```tsx
// dentro de CheckoutPage, antes do `return (`:
const isDark = view.checkoutTheme === "dark";
const pageBg = isDark ? "#0f0f0f" : "#FAFAF8";
const textColor = isDark ? "#fff" : "#0D0D0D";
const borderColor = isDark ? "rgba(255,255,255,.08)" : "rgba(13,13,13,0.06)";
const mutedText = isDark ? "rgba(255,255,255,.4)" : "rgba(13,13,13,0.35)";
```

Trocar os literais fixos usados no JSX deste template (`background: "#FAFAF8"` → `background: pageBg`, `color: "#0D0D0D"` → `color: textColor`, `borderBottom: "1px solid rgba(13,13,13,0.06)"` → `` borderBottom: `1px solid ${borderColor}` ``, e as ocorrências de `rgba(13,13,13,0.35)`/`rgba(13,13,13,0.5)`/`rgba(13,13,13,0.12)`/`rgba(13,13,13,0.04)` pelos equivalentes já derivados acima ou por uma versão clara/escura equivalente construída com a mesma opacidade sobre `isDark ? "255,255,255" : "13,13,13"`). Usar `grep -n "0D0D0D\|FAFAF8\|13,13,13" src/routes/pay.\$slug.tsx | sed -n '/^29[0-9]/,/^548/p'` (ajustando o range pras linhas reais de `CheckoutPage` no momento da implementação) pra achar todas as ocorrências dentro da função — trocar cada uma pela variável de tema correspondente, mantendo o texto/estrutura idêntica, só a cor.

**Verde de destaque (`GREEN`)**: mantém fixo (é a cor de marca do template, não muda com o tema).

- [ ] **Step 5: `CheckoutPage` — selo de segurança**

```tsx
// logo após o botão de pagar (o <button onClick={() => criar.mutate()}>...</button>)
// e a linha "PIX via Banco Central · Dados criptografados" já existente, adicionar:
<SecuritySeal color={mutedText} />
```

- [ ] **Step 6: `npx tsc --noEmit` + `pnpm run build`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'" && pnpm run build`
Expected: 0 erros nestes 2 arquivos.

- [ ] **Step 7: Teste manual (sem teste automatizado de UI nesta rota, mesmo padrão já usado nesta sessão)**

Run: `pnpm dev`, abrir `/pay/<slug-de-teste>` com `checkoutTemplate=simples`, banner configurado, e testar os dois temas (mudar `checkoutTheme` no banco ou via editor) — confirmar visualmente que o banner aparece, as duas paletas têm contraste de texto legível, e o selo aparece perto do botão.

- [ ] **Step 8: Commit**

```bash
git add src/components/app/links/CheckoutPreviewMock.tsx src/routes/pay.\$slug.tsx
git commit -m "feat(checkout): banner real, tema claro/escuro e selo de segurança no template Direto"
```

---

### Task 8: `FormalCheckout` / `SimplesCheckout` / `CompletoCheckout` — mesmo tratamento

**Files:**
- Modify: `src/routes/pay.$slug.tsx`

**Interfaces:**
- Consumes: `SecuritySeal` (Task 7).

- [ ] **Step 1: Ler as 3 funções por completo primeiro**

```bash
grep -n "^function FormalCheckout\|^function SimplesCheckout\|^function CompletoCheckout\|^function CreatorCheckout" src/routes/pay.$slug.tsx
```

Ler cada uma na íntegra (do `function` até o `}` de fechamento) antes de editar — os 3 templates são dark-themed hoje (fundo por volta de `#0f0f0f`/`#141414`, texto branco), cada um com sua própria cópia de `useState`/`useMutation` (não compartilham lógica entre si).

- [ ] **Step 2: Pra cada uma das 3 funções, aplicar o MESMO padrão do Task 7 (banner + tema + selo):**

1. **Banner**: adicionar `{view.bannerImageUrl && <img src={view.bannerImageUrl} alt="" style={{ width: "100%", aspectRatio: "16/6", objectFit: "cover", borderRadius: ..., marginBottom: ... }} />}` logo no topo do card/coluna principal de cada template (o placeholder de gradiente estático que já existe em cada um — procurar por `linear-gradient(135deg,#1c1c1c` ou similar — deve ser REMOVIDO e substituído por esse bloco condicional, não somado ao lado dele).

2. **Tema**: cada função já é 100% dark hoje — adicionar, no topo da função (antes do `return`):
   ```tsx
   const isDark = view.checkoutTheme === "dark";
   const pageBg = isDark ? "#0f0f0f" /* valor dark já usado hoje nesta função */ : "#FAFAF8";
   const textColor = isDark ? "#fff" : "#0D0D0D";
   const cardBg = isDark ? "#141414" /* valor já usado hoje */ : "#fff";
   const borderColor = isDark ? "rgba(255,255,255,.08)" : "rgba(13,13,13,0.12)";
   const mutedText = isDark ? "rgba(255,255,255,.4)" : "rgba(13,13,13,0.35)";
   ```
   Confirmar os valores hex EXATOS já usados hoje em cada função (podem variar ligeiramente entre as 3) antes de definir a constante `pageBg`/`cardBg` da variante `dark` — usar o valor real da função, não assumir `#0f0f0f`/`#141414` cegamente. Trocar cada literal de cor fixa no corpo da função pela variável correspondente (mesmo processo do Task 7 Step 4), preservando qualquer cor de destaque de marca (`ACCENT`) sem alterar.

3. **Selo**: adicionar `<SecuritySeal color={mutedText} />` logo após o botão principal de pagar de cada template (existe exatamente 1 botão de submit por template — procurar `criar.mutate()` dentro de cada função).

- [ ] **Step 3: `npx tsc --noEmit` + `pnpm run build`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'" && pnpm run build`
Expected: 0 erros neste arquivo (fora do baseline).

- [ ] **Step 4: Teste manual**

Run: `pnpm dev`, testar `/pay/<slug>` com `checkoutTemplate` = `formal`, `simples`, `completo` — cada um com banner configurado e alternando tema, mesma checagem visual do Task 7.

- [ ] **Step 5: Commit**

```bash
git add src/routes/pay.\$slug.tsx
git commit -m "feat(checkout): banner, tema e selo nos templates Profissional/Simples/Multi-etapas"
```

---

### Task 9: `CreatorCheckout` (Vitrine) — personalização real, remove dados inventados

**Files:**
- Modify: `src/routes/pay.$slug.tsx`

**Interfaces:**
- Consumes: `view.avatarImageUrl`, `view.previewImageUrls`, `view.vitrineDisplayName`, `view.vitrineRatingLabel`, `view.vitrineContentLabel` (Task 3), `SecuritySeal` (Task 7).

- [ ] **Step 1: Cabeçalho de perfil — trocar avatar/nome/nota/contagem**

```tsx
// dentro de CreatorCheckout, trocar o bloco do avatar:
//   {view.avatarAssetId ? (
//     <img src={`/api/link-asset/${view.avatarAssetId}`} ... />
//   ) : (
//     <div ...><span ...>{(view.title[0] ?? "C").toUpperCase()}</span></div>
//   )}
// por:
{view.avatarImageUrl ? (
  <img src={view.avatarImageUrl} style={{ width: 52, height: 52, borderRadius: "50%", flexShrink: 0, border: `2px solid rgba(249,115,22,.25)`, objectFit: "cover" }} alt="avatar" />
) : (
  <div style={{ width: 52, height: 52, borderRadius: "50%", flexShrink: 0, background: "linear-gradient(135deg,#3a1f0a,#1a1030)", border: "2px solid rgba(249,115,22,.25)", display: "flex", alignItems: "center", justifyContent: "center" }}>
    <span style={{ fontWeight: 800, fontSize: 20, color: "rgba(249,155,22,.5)" }}>{((view.vitrineDisplayName || view.title)[0] ?? "C").toUpperCase()}</span>
  </div>
)}
```

```tsx
// trocar o bloco de nome/nota/contagem:
//   <div style={{ fontWeight: 700, fontSize: 17 }}>@{view.title.toLowerCase().replace(/\s+/g, "_")}</div>
//   <div style={{ fontSize: 12, color: "rgba(255,255,255,.4)", marginTop: 2, display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}><Star style={{ width: 11, height: 11 }} fill="currentColor" /> 4.9 · {view.subscriberCount ?? 847} seguidores · {previewIds.length + 62} conteúdos</div>
// por:
<div style={{ fontWeight: 700, fontSize: 17 }}>{view.vitrineDisplayName || view.title}</div>
<div style={{ fontSize: 12, color: "rgba(255,255,255,.4)", marginTop: 2, display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
  {view.vitrineRatingLabel && (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      <Star style={{ width: 11, height: 11 }} fill="currentColor" /> {view.vitrineRatingLabel}
    </span>
  )}
  {view.vitrineRatingLabel && " · "}
  {view.subscriberCount} seguidores
  {view.vitrineContentLabel && ` · ${view.vitrineContentLabel}`}
</div>
```

Nota: `view.subscriberCount` já é sempre um número real (nunca `null`/`undefined` — `getCheckoutView` retorna `Number(countRow?.cnt ?? 0)`), então o `??` antigo era morto; a troca acima só remove o fallback decorativo `847` que nunca deveria ter existido.

- [ ] **Step 2: Prévias reais — remover os paddings `+62`/`+58`/`+54` e a grade decorativa sem imagem**

```tsx
// trocar:
//   const previewIds = view.previewAssetIds ?? [];
// por:
  const previewIds = view.previewImageUrls;
```

```tsx
// no bloco "Free preview", trocar:
//   <Eye style={{ width: 13, height: 13 }} /> Prévia Gratuita <span ...>2 de {previewIds.length + 62} itens</span>
// por:
              <Eye style={{ width: 13, height: 13 }} /> Prévia Gratuita <span style={{ fontSize: 11, fontWeight: 400, color: "rgba(255,255,255,.25)" }}>{freePreviewIds.length} de {previewIds.length} itens</span>
```

```tsx
// no map de freePreviewIds, trocar `src={`/api/link-asset/${id}`}` por `src={id}` (já é URL completa).
// REMOVER o bloco `{freePreviewIds.length === 0 && (<>...</>)}` inteiro (as 2 caixas de gradiente
// decorativas fake) — se não há prévia real, a seção inteira de "Free preview" já não renderiza
// (condicional `{freePreviewIds.length > 0 && (...)}` que envolve todo o bloco, mantém como está).
```

```tsx
// no bloco "Locked grid", trocar o título:
//   <Lock style={{ width: 13, height: 13 }} /> Conteúdo Exclusivo <span ...>{lockedIds.length + 58} itens bloqueados</span>
// por:
            <Lock style={{ width: 13, height: 13 }} /> Conteúdo Exclusivo <span style={{ fontSize: 11, fontWeight: 400, color: "rgba(255,255,255,.25)" }}>{lockedIds.length} itens bloqueados</span>
```

```tsx
// a grade [0,1,2,3].map(...) hoje sempre desenha 4 células mesmo sem imagem real (fallback
// de gradiente decorativo). Trocar por: renderiza só as células que têm imagem real, e o
// bloco inteiro ("Locked grid") só aparece se lockedIds.length > 0. Envolver a div externa
// desse bloco (a que tem `<Lock .../> Conteúdo Exclusivo`) numa condicional:
{lockedIds.length > 0 && (
  <div style={{ padding: "14px 18px", borderBottom: "1px solid rgba(255,255,255,.06)" }}>
    <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,.5)", marginBottom: 10, display: "flex", alignItems: "center", gap: 7 }}>
      <Lock style={{ width: 13, height: 13 }} /> Conteúdo Exclusivo <span style={{ fontSize: 11, fontWeight: 400, color: "rgba(255,255,255,.25)" }}>{lockedIds.length} itens bloqueados</span>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(lockedIds.length, 5)},1fr)`, gap: 6 }}>
      {lockedIds.map((url) => (
        <div key={url} style={{ aspectRatio: "1", borderRadius: 7, overflow: "hidden", position: "relative" }}>
          <img src={url} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", filter: "blur(8px)", transform: "scale(1.15)" }} />
          <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.35)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="12" height="14" viewBox="0 0 12 14" fill="rgba(255,255,255,.6)">
              <rect x="1.5" y="6" width="9" height="8" rx="1.5" />
              <path d="M3.5 6V4.5a2.5 2.5 0 015 0V6" stroke="rgba(255,255,255,.6)" strokeWidth="1.3" fill="none" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      ))}
    </div>
  </div>
)}
```

Remove a célula final `+{lockedIds.length + 54}` por completo (não há mais "resto oculto" — todas as prévias reais enviadas já aparecem, sem inventar um total maior que o real).

- [ ] **Step 3: Tema (claro/escuro) — mesmo padrão das Tasks 7/8**

```tsx
// no topo de CreatorCheckout, antes do `return`:
const isDark = view.checkoutTheme === "dark";
const pageBg = isDark ? "#0f0f0f" : "#FAFAF8";
const textColor = isDark ? "#fff" : "#0D0D0D";
```
Trocar `background: "#0f0f0f", color: "#fff"` (na div raiz do componente) pelas variáveis. Os demais tons internos (`#141414`, `rgba(255,255,255,...)`) podem ficar como estão nesta task específica se o tempo apertar — **mínimo obrigatório**: fundo/texto principal reagem ao tema; polimento fino do resto da paleta interna fica coberto pela Task 10 (polish visual) se sobrar trabalho.

- [ ] **Step 4: Banner — adicionar ao cabeçalho (Vitrine hoje não tem espaço de banner, só o gradiente de fundo do cabeçalho)**

```tsx
// logo ANTES da div do cabeçalho (`{/* Creator header */}`), se view.bannerImageUrl existir:
{view.bannerImageUrl && (
  <img src={view.bannerImageUrl} alt="" style={{ width: "100%", aspectRatio: "16/5", objectFit: "cover", display: "block" }} />
)}
```

- [ ] **Step 5: Selo de segurança**

```tsx
// logo após o botão "Desbloquear ..." (o que tem `onClick={() => criar.mutate()}`), trocar a linha:
//   <div style={{ textAlign: "center", fontSize: 11, color: "rgba(255,255,255,.22)" }}>Acesso imediato · Pagamento discreto e seguro</div>
// por, mantendo a linha existente E adicionando o selo:
<div style={{ textAlign: "center", fontSize: 11, color: "rgba(255,255,255,.22)" }}>Acesso imediato · Pagamento discreto e seguro</div>
<SecuritySeal color="rgba(255,255,255,.4)" />
```

- [ ] **Step 6: `npx tsc --noEmit` + `pnpm run build`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'" && pnpm run build`
Expected: 0 erros neste arquivo.

- [ ] **Step 7: Teste manual**

Run: `pnpm dev`, criar um link `checkoutTemplate=creator` com 2+ planos, avatar, 3 prévias, nome/nota/contagem preenchidos no wizard, abrir `/pay/<slug>` — confirmar: foto/nome/nota/contagem aparecem certos, prévias reais aparecem (sem números inventados), banner aparece, tema muda corretamente, selo aparece. Testar também um link Vitrine SEM nenhum desses campos preenchidos — confirmar que nota/contagem/prévias simplesmente não aparecem (sem espaço vazio estranho, sem número fake).

- [ ] **Step 8: Commit**

```bash
git add src/routes/pay.\$slug.tsx
git commit -m "feat(checkout): Vitrine usa foto/nome/nota/contagem/prévias reais do link, remove números inventados"
```

---

### Task 10: Polimento visual dos 5 templates

**Files:**
- Modify: `src/routes/pay.$slug.tsx`

**Interfaces:**
- Nenhuma nova — só ajuste de estilo dentro dos 5 templates já existentes.

- [ ] **Step 1: Rodar `pnpm dev` e abrir cada um dos 5 templates (`simples`, `formal`, `completo`, `creator`, e o default) em desktop E mobile (DevTools responsive), com dados reais (banner, planos, e no caso do Vitrine também avatar/prévias configurados)**

- [ ] **Step 2: Aplicar a skill `make-interfaces-feel-better` em cada template, focando no que a screenshot do usuário mostrou como problema concreto (Vitrine no desktop): espaçamento vertical entre seções, alinhamento da grade de prévias/bloqueados, hierarquia tipográfica (tamanhos/pesos de fonte consistentes), sombras sutis em cards, e o layout não ficar esticado/vazio em telas largas (considerar um `max-width` centralizado consistente entre os 5 — hoje `CreatorCheckout` já usa `maxWidth: 520` centralizado; os outros 4 usam `max-w-md`/estruturas próprias — não precisa unificar o valor exato, só garantir que nenhum template fica com conteúdo "boiando" solto numa tela grande sem nenhum limite de largura).**

Sem código fixo neste step — é ajuste iterativo de estilo, cada mudança pequena e visualmente verificada no navegador antes de seguir pra próxima.

- [ ] **Step 3: `npx tsc --noEmit` + `pnpm run build`**

Run: `npx tsc --noEmit 2>&1 | grep -v "three'" && pnpm run build`
Expected: 0 erros novos.

- [ ] **Step 4: Commit**

```bash
git add src/routes/pay.\$slug.tsx
git commit -m "style(checkout): polimento visual dos 5 templates (espaçamento, hierarquia, responsivo)"
```

---

## Self-Review

**1. Cobertura da spec:**
- Banner renderiza em todos os 5: Tasks 7-9. ✅
- Tema claro/escuro por link, escolhido pelo vendedor: Task 5 (wizard) + Tasks 7-9 (checkout). ✅
- Personalização Vitrine (foto/nome/prévias/nota/contagem): Task 5 (wizard) + Task 9 (checkout), sem dado inventado (Task 9 remove os paddings fixos). ✅
- Upload via imgbb (banner+avatar+prévias): Task 2 + Task 5. ✅
- Selo de segurança nos 5: Tasks 7-9. ✅
- Redesign mantendo as 4 identidades: Task 10. ✅

**2. Placeholder scan:** nenhum "TBD"/"implementar depois" solto. Task 8 e Task 10 têm instruções de "ler o arquivo primeiro e adaptar" em vez de código linha-a-linha completo pros 3 templates restantes — decisão de escopo explícita (arquivo de 1600+ linhas, 3 templates quase idênticos em estrutura mas com literais de cor próprios; dar código exato pros 3 infinfinitamente comparável ao que já foi mostrado em detalhe no Task 7/CreatorCheckout infla o plano sem agregar — mesmo padrão que Tasks 8/10 do plano anterior desta sessão já usaram com sucesso pra esses mesmos templates).

**3. Consistência de tipos:** `CriarLinkArgs`/`AtualizarLinkArgs` (Task 3), `baseLinkInput` zod (Task 4), `WizardState` (Task 5) e o payload de `LinkWizard`/`LinkEditor` (Task 6) usam os mesmos nomes de campo em todo lugar: `bannerImageUrl`, `avatarImageUrl`, `previewImageUrls` (array de string, vira `previewImageUrlsJson` só no banco/schema — nunca no meio do caminho), `checkoutTheme`, `vitrineDisplayName`, `vitrineRatingLabel`, `vitrineContentLabel`. `CheckoutView` (Task 3) usa os mesmos nomes, consumidos por `pay.$slug.tsx` (Tasks 7-9) sem nenhuma renomeação no meio.

---

**Riscos conhecidos:**
- Migration destrutiva (`DROP COLUMN banner_asset_id`/`preview_asset_ids_json`) — links que já tinham banner/prévia no mecanismo antigo perdem essas imagens (nunca renderizavam mesmo, impacto real baixo). Vendedor precisa re-subir depois do deploy.
- `IMGBB_API_KEY` precisa estar configurada (credencial em `provider_credentials`, provider `imgbb`) antes do wizard conseguir fazer qualquer upload — sem isso, `uploadImgbbAssetFn` falha com erro claro (`IMGBB_NOT_CONFIGURED`), não silenciosamente.
