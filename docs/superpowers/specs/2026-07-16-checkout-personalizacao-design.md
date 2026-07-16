# Personalização do Checkout Público — Design

**Contexto:** o checkout público (`/pay/:slug`, 5 templates: Direto/CheckoutPage, Profissional/FormalCheckout, Multi-etapas/CompletoCheckout, Simples/SimplesCheckout, Vitrine/CreatorCheckout, todos em `src/routes/pay.$slug.tsx`) tem hoje 3 problemas concretos, confirmados por investigação de código:

1. **Banner não renderiza em nenhum template.** `payment_links.banner_asset_id` é salvo pelo wizard e chega em `CheckoutView.bannerAssetId`, mas nenhum dos 5 templates o usa — só o preview mock do wizard (`CheckoutPreviewMock.tsx`) mostra.
2. **O template Vitrine mostra dados inventados fixos no código**, sem nenhum campo real por trás: nota "4.9", fallback de "847 seguidores", e paddings numéricos somados (`+62`, `+58`, `+54`) nas contagens de conteúdo. A foto de perfil vem da conta do vendedor (mesma em todo link dele), não do link.
3. **Não existe upload de imagens de prévia no wizard** — `previewAssetIdsJson` é um campo só de banco/checkout, sem nenhuma tela pra populá-lo.

Além disso, o pedido inclui: tema claro/escuro por link (fixo, escolhido pelo vendedor), selo de segurança em todos os templates, e polimento visual dos 5 templates mantendo a identidade de cada um.

## Decisões (confirmadas com o usuário)

- Escopo único (não dividir em entregas menores).
- Nota/contagem de conteúdo do Vitrine: texto livre editável pelo vendedor (decoração, mas não inventada pelo código) — se vazio, o dado some da tela, nunca aparece um número fake.
- Foto de perfil: upload por link (não mais a foto da conta), via **imgbb**.
- Upload de imagem (banner + perfil + prévias): todos passam a usar imgbb (fora do nosso banco), usuário já tem API key própria.
- Tema claro/escuro: fixo, escolhido pelo vendedor no wizard (não é toggle pro comprador).
- Selo de segurança: cadeado + "Pagamento 100% seguro", perto do botão de pagar, nos 5 templates.
- Redesign: manter as 4 identidades visuais existentes (uma delas — Vitrine — cobre 2 "modos" de conteúdo), só polir qualidade (espaçamento, hierarquia, responsivo), sem unificar tudo num visual só.
- Prévias do Vitrine: até 6 imagens.

## Arquitetura

### 1. Upload de imagem via imgbb (substitui o mecanismo atual de asset interno pra esses 3 campos)

Novo módulo `src/lib/imgbb.ts`:
```ts
export async function uploadToImgbb(apiKey: string, dataBase64: string): Promise<{ url: string }> {
  const form = new URLSearchParams();
  form.set('key', apiKey);
  form.set('image', dataBase64); // base64 puro, sem o prefixo data:...;base64,
  const res = await fetch('https://api.imgbb.com/1/upload', { method: 'POST', body: form });
  const json = await res.json();
  if (!res.ok || !json?.data?.url) throw new Error(`imgbb: upload falhou (${res.status})`);
  return { url: json.data.url as string };
}
```

Credencial nova, mesmo padrão de `provider_credentials` já usado por Asaas/GGPix/Didit (`src/services/provider-credentials.ts`):
```ts
export type Provider = 'asaas' | 'ggpix' | 'didit' | 'imgbb';
// ...
imgbb: { API_KEY: 'IMGBB_API_KEY' },
```

Nova server function `src/lib/api/link-asset.functions.ts` (arquivo já existe, adiciona ao lado de `uploadAssetFn`):
```ts
export const uploadImgbbAssetFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ dataBase64: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getCredential } = await import('@/services/provider-credentials');
    const { uploadToImgbb } = await import('@/lib/imgbb');
    const db = getDb();
    const apiKey = await getCredential(db, 'imgbb', 'API_KEY');
    if (!apiKey) throw new DomainError('imgbb não configurado', 'IMGBB_NOT_CONFIGURED');
    return uploadToImgbb(apiKey, data.dataBase64);
  });
```
Mantém a mesma validação de mime/tamanho já existente no client (`StepRegras.tsx`, ≤1MB, png/jpeg/webp) antes de chamar essa função — não duplica no servidor além do necessário.

### 2. Schema (`payment_links`) — migration `0085_checkout_personalizacao.sql`

Substitui os 2 campos baseados em asset interno por URL (imgbb), e adiciona os campos novos:

```sql
ALTER TABLE "payment_links" ADD COLUMN "banner_image_url" text;
ALTER TABLE "payment_links" ADD COLUMN "avatar_image_url" text;
ALTER TABLE "payment_links" ADD COLUMN "preview_image_urls_json" text;
ALTER TABLE "payment_links" ADD COLUMN "checkout_theme" text NOT NULL DEFAULT 'dark';
ALTER TABLE "payment_links" ADD COLUMN "vitrine_display_name" text;
ALTER TABLE "payment_links" ADD COLUMN "vitrine_rating_label" text;
ALTER TABLE "payment_links" ADD COLUMN "vitrine_content_label" text;
ALTER TABLE "payment_links" DROP COLUMN "banner_asset_id";
ALTER TABLE "payment_links" DROP COLUMN "preview_asset_ids_json";
```

`checkout_theme`: `text` simples com `CHECK` (`'dark'|'light'`) em vez de `pgEnum` novo — só 2 valores, sem necessidade de tipo compartilhado com outra tabela.

**Nota de execução (lição da migration 0081-0084 desta mesma sessão):** o campo `"when"` desta migration no `_journal.json` PRECISA ser um valor maior que qualquer `created_at` já aplicado em produção (usar `Date.now()` no momento de escrever o arquivo, não copiar o padrão de "+100000" do arquivo anterior) — foi exatamente esse bug que fez as migrations 0081-0084 nunca rodarem de verdade em prod apesar do `migrate.ts` reportar sucesso. Verificar com uma consulta a `drizzle.__drizzle_migrations` antes de gerar o valor.

`src/db/schema/payment-links.ts`: remove `bannerAssetId`/`previewAssetIdsJson`, adiciona os novos campos (mode texto simples, sem FK — imgbb é armazenamento externo, não há o que referenciar). Remove o `import { linkAssets }` se não for mais usado por essa tabela (checar outros usos antes de remover o arquivo `link-assets.ts` em si — ele continua existindo, só essa tabela para de referenciá-lo).

### 3. `getCheckoutView` (`src/services/payment-link.ts`) — novo shape de `CheckoutView`

Troca `bannerAssetId`/`avatarAssetId` (hoje vindo de `users.avatarAssetId`)/`previewAssetIds` por:
```ts
bannerImageUrl: string | null;
avatarImageUrl: string | null;
previewImageUrls: string[]; // parse do JSON, [] se null
checkoutTheme: 'dark' | 'light';
vitrineDisplayName: string | null;
vitrineRatingLabel: string | null;
vitrineContentLabel: string | null;
```
Remove a leitura de `users.avatarAssetId` pro checkout (deixa de vazar foto de conta pro link).

### 4. `criarLink`/`atualizarLink` (`src/services/payment-link.ts`, Task 5 desta sessão) e server functions (`payment-link.functions.ts`, Task 7)

`CriarLinkArgs`/zod schema ganham os novos campos como opcionais:
```ts
bannerImageUrl?: string | null;
avatarImageUrl?: string | null;
previewImageUrls?: string[]; // validado max 6 no zod (.max(6))
checkoutTheme?: 'dark' | 'light';
vitrineDisplayName?: string | null;
vitrineRatingLabel?: string | null;
vitrineContentLabel?: string | null;
```
Sem lógica de negócio nova aqui além de persistir — a única regra é o limite de 6 em `previewImageUrls`, validado no zod (`z.array(z.string().url()).max(6)`).

### 5. Wizard (`src/components/app/links/wizard/`)

`types.ts`: `WizardState` ganha os campos acima (mesmo shape do args de criação). `INITIAL_WIZARD_STATE`: `checkoutTheme: 'dark'`, resto `null`/`[]`.

`StepRegras.tsx` — seção "Aparência":
- Upload de banner: troca a chamada de `uploadAssetFn` por `uploadImgbbAssetFn`, `patch({ bannerImageUrl: r.url })` em vez de `bannerAssetId`.
- Novo seletor de tema: 2 botões ("Escuro"/"Claro"), `patch({ checkoutTheme: 'dark'|'light' })`.
- Bloco condicional `state.checkoutTemplate === 'creator'` (só aparece quando o modelo é Vitrine):
  - Upload de foto de perfil (mesmo padrão do banner, 1 arquivo, `uploadImgbbAssetFn`, `patch({ avatarImageUrl: r.url })`).
  - Upload de prévias: lista de até 6, cada uma com botão remover; novo upload dispara `uploadImgbbAssetFn` e faz `patch({ previewImageUrls: [...state.previewImageUrls, r.url] })` (bloqueia botão de adicionar quando já tem 6).
  - Campo de texto "Nome de exibição" (`vitrineDisplayName`, placeholder = título do link).
  - Campo de texto "Nota (opcional)" (`vitrineRatingLabel`, ex.: "4.9 ★" — texto livre, sem validação de formato).
  - Campo de texto "Contagem de conteúdo (opcional)" (`vitrineContentLabel`, ex.: "62 conteúdos" — texto livre).

`LinkWizard.tsx` / `LinkEditor.tsx`: payload de `criarLinkFn`/`atualizarLinkFn` inclui os novos campos de `state` (mesmo padrão dos campos existentes).

### 6. Checkout público (`pay.$slug.tsx`) — os 5 templates

**Banner (bug fix, todos os 5):** cada template ganha um `<img src={view.bannerImageUrl}>` (ou não renderiza nada se `null` — nunca placeholder fake) posicionado no topo do card/coluna principal, substituindo os placeholders de gradiente estático que existem hoje em Formal/Simples/Completo (`ProductHeader` legado fica removido de vez, já que vira código morto de verdade agora).

**Tema claro/escuro (todos os 5):** cada template já define suas cores via `style={{...}}` inline com literais fixos. Introduzir, por template, um objeto de paleta com 2 variantes:
```ts
const PALETTE = {
  dark: { bg: '#0f0f0f', text: '#fff', border: 'rgba(255,255,255,.08)', card: '#141414' },
  light: { bg: '#FAFAF8', text: '#0D0D0D', border: 'rgba(13,13,13,.12)', card: '#fff' },
} as const;
const p = PALETTE[view.checkoutTheme];
```
e trocar os literais hardcoded por `p.bg`/`p.text`/etc — mecânico, arquivo por arquivo, sem mudar estrutura. (O template Direto/`CheckoutPage` já é claro por padrão hoje — sua paleta `light` vira a atual, e ganha uma variante `dark` nova pra simetria.)

**Selo de segurança (todos os 5):** componente pequeno reutilizável:
```tsx
function SecuritySeal({ color }: { color: string }) {
  return (
    <p style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color, opacity: .7, justifyContent: 'center', marginTop: 8 }}>
      🔒 Pagamento 100% seguro
    </p>
  );
}
```
Renderizado logo abaixo do botão de pagar em cada um dos 5 templates.

**Vitrine (`CreatorCheckout`):**
- Foto: `view.avatarImageUrl` (fallback: inicial do nome de exibição).
- Nome: `view.vitrineDisplayName ?? view.title` (com o mesmo tratamento de slugificação pra virar "@handle" só quando não há nome customizado — se houver nome customizado, usa ele direto, sem forçar `@`).
- Nota: só renderiza `view.vitrineRatingLabel` se não for `null`/vazio — sem elemento nenhum quando ausente (não colapsa o layout com espaço vazio, o `flex`/`gap` já cuida disso).
- Contagem de conteúdo: mesma regra — só `view.vitrineContentLabel` se setado, sem somar padding fake.
- Seguidores: continua usando `view.subscriberCount` real, remove o fallback de `847`.
- Prévia/bloqueado: usa só `view.previewImageUrls` reais (até 6) — remove os paddings `+62`/`+58`/`+54`; se `previewImageUrls.length === 0`, a seção de prévia inteira não renderiza (sem grade de cadeados decorativos sem imagem nenhuma por trás).

**Polimento visual (todos os 5):** aplicado durante a implementação via skill de design (`make-interfaces-feel-better`) — espaçamento, hierarquia tipográfica, sombras, comportamento responsivo (o problema visível na screenshot do usuário era especificamente o Vitrine no desktop). Sem mudança de arquitetura, é ajuste de CSS/inline styles dentro de cada template.

## Testes

- `src/services/payment-link.test.ts`: `criarLink`/`atualizarLink` com os novos campos (persistência + limite de 6 prévias rejeitado no zod).
- `src/services/payment-link-checkout.test.ts` (ou onde `getCheckoutView` já é testado): `CheckoutView` retorna os novos campos corretamente, `avatarImageUrl` não vaza mais `users.avatarAssetId`.
- `src/lib/imgbb.test.ts`: `uploadToImgbb` — sucesso (mock fetch) e erro (imgbb retorna `success:false`).
- Sem teste automatizado pra UI React das rotas (`pay.$slug.tsx`, wizard) — mesmo padrão já usado nas Tasks 8-10 desta sessão (verificação via `tsc`/`build`/inspeção manual).

## Riscos e mitigação

- **Migration 0081-0084 timestamp bug (histórico desta sessão):** mitigado explicitamente na seção 2 acima — gerar `"when"` como timestamp real, não copiado.
- **imgbb é serviço de terceiro:** se a API key não estiver configurada, `uploadImgbbAssetFn` falha com erro claro (`IMGBB_NOT_CONFIGURED`) em vez de mascarar — o upload trava no wizard com mensagem de erro visível, não silenciosamente.
- **Migração de dados existentes:** links que já têm `banner_asset_id`/`preview_asset_ids_json` preenchidos (armazenamento antigo) perdem essas imagens ao rodar a migration (`DROP COLUMN`) — como o banner nunca renderizava em produção mesmo (bug confirmado), o impacto real é baixo, mas vale avisar o vendedor que precisará re-subir banner/prévias depois do deploy.
