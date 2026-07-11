# Área de Tutoriais LaranjaPay (`/tutoriais`) — Design Spec

**Data:** 2026-07-11 · **Status:** aprovado pelo usuário (brainstorming)
**Branch alvo:** `worktree-carteira-asaas` (branch de deploy do prod — NÃO a main)

## 1. Resumo

Catálogo público de vídeo-tutoriais da LaranjaPay, estilo Netflix: módulos como
fileiras horizontais, cards de vídeo com thumbnail, página de player dedicada com
deep-link. Admin gerencia módulos e vídeos numa página própria. Vídeos hospedados
no YouTube (não-listado); progresso persistido no banco só para usuários logados.

**Fora de escopo (v1):** upload de vídeo próprio, drag-and-drop de ordenação,
comentários, avaliações, certificados, busca full-text, trilhas/pré-requisitos,
página pública por módulo.

## 2. Decisões de produto (fechadas no brainstorming)

| Decisão | Escolha |
|---|---|
| Hospedagem de vídeo | YouTube não-listado — admin cola URL/ID |
| Acesso | Público, sem login |
| Progresso | Banco, só p/ logados; anônimo não tem progresso |
| Thumbnails | Automática do YouTube + override opcional por upload |
| URL pública | `/tutoriais` e `/tutoriais/$videoId` |
| Admin | Página dedicada `/admin/tutoriais` |

## 3. Schema (migration 0070)

Numeração: próxima livre após `0069_asaas_sandbox_toggle.sql`. Conferir no
momento da implementação (outros agentes trabalham na branch).

```sql
CREATE TABLE tutorial_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tutorial_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES tutorial_modules(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  youtube_id text NOT NULL,             -- só o ID (11 chars), nunca URL completa
  duration_seconds integer,             -- informativo; admin preenche manualmente
  thumb_asset_id uuid REFERENCES link_assets(id),  -- null = thumbnail do YouTube
  sort_order integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tutorial_videos_module_idx ON tutorial_videos (module_id, sort_order);

CREATE TABLE tutorial_progress (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id uuid NOT NULL REFERENCES tutorial_videos(id) ON DELETE CASCADE,
  watched boolean NOT NULL DEFAULT false,
  seconds integer NOT NULL DEFAULT 0,   -- última posição conhecida
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, video_id)
);
```

Schema Drizzle em `src/db/schema/tutorials.ts` (3 tabelas no mesmo arquivo — são
um agregado coeso), export em `src/db/schema/index.ts`.

Regras:
- `published` em módulo E vídeo. Público vê só vídeo publicado dentro de módulo
  publicado. Admin vê tudo.
- Módulo sem vídeos publicados não aparece no catálogo público.
- `ON DELETE CASCADE`: apagar módulo leva vídeos; apagar vídeo leva progresso.
- `thumb_asset_id` referencia `link_assets` (tabela bytea existente) — capa custom
  servida pela rota existente `/api/link-asset/$id`.

## 4. Service layer — `src/services/tutorials.ts`

Toda lógica de domínio aqui; server functions são cascas finas (padrão do repo).

```ts
// Público
getCatalog(db): Promise<CatalogModule[]>
  // módulos published com >=1 vídeo published, ordenados por sort_order;
  // vídeos published ordenados. Campos: id, title, description, videos[]
  // (id, title, durationSeconds, youtubeId, thumbAssetId, sortOrder).
getVideo(db, videoId): Promise<VideoDetail | null>
  // vídeo published + módulo published; irmãos do módulo (ordenados) juntos.
  // null se não publicado/não existe → rota devolve 404.

// Progresso (logado)
saveProgress(db, userId, videoId, seconds, watched): Promise<void>
  // upsert; watched=true é terminal (nunca volta a false por save de posição).
  // videoId inexistente/despublicado → no-op silencioso (não é erro do usuário).
getMyProgress(db, userId): Promise<Record<videoId, {watched, seconds}>>

// Admin
createModule / updateModule / deleteModule
createVideo / updateVideo / deleteVideo
moveModule(db, id, direction: 'up'|'down') / moveVideo(...)
  // troca sort_order com o vizinho na transação; extremos = no-op.
deleteModule retorna { deletedVideos: number } pro confirm do admin.
```

Extração do YouTube ID: helper puro `parseYoutubeId(input): string | null` em
`src/lib/tutorials/youtube.ts`. Aceita `youtube.com/watch?v=`, `youtu.be/`,
`youtube.com/embed/`, `youtube.com/shorts/` e ID puro; valida `[A-Za-z0-9_-]{11}`.
Testado unitariamente.

Thumbnail: `https://i.ytimg.com/vi/{id}/hqdefault.jpg` como padrão de exibição
(sempre existe; `maxresdefault` falha em vídeos antigos/baixa-res). Se
`thumb_asset_id` presente, usar `/api/link-asset/{id}`.

## 5. Server functions

`src/lib/api/tutorial.functions.ts` (público):
- `getTutorialCatalogFn` (GET, sem middleware) → `getCatalog`
- `getTutorialVideoFn` (GET, sem middleware, zod `{ videoId: uuid }`) → `getVideo`
- `saveTutorialProgressFn` (POST, `authMiddleware`, zod `{ videoId: uuid, seconds: int >=0, watched: bool }`)
- `getMyTutorialProgressFn` (GET, `authMiddleware`)

Anônimo na página: as fns de progresso simplesmente não são chamadas (o client
sabe se há sessão); não há erro visível.

`src/lib/api/tutorial-admin.functions.ts` (todas `adminMiddleware`, zod):
- `adminListTutorialsFn` — árvore completa (inclusive rascunhos)
- `adminCreateModuleFn` `{ title: 1..120, description?: ..500 }`
- `adminUpdateModuleFn` `{ id, title?, description?, published? }`
- `adminDeleteModuleFn` `{ id }`
- `adminMoveModuleFn` `{ id, direction }`
- `adminCreateVideoFn` `{ moduleId, title: 1..120, description?: ..2000, youtubeUrl: string (parseYoutubeId valida), durationSeconds?: int, thumbAssetId?: uuid }`
- `adminUpdateVideoFn` / `adminDeleteVideoFn` / `adminMoveVideoFn` — análogas

Rate limit: desnecessário nas públicas (leitura cacheável); `saveProgress` com
`checkRateLimit` padrão (60/min por usuário) contra spam de writes.

## 6. Rotas públicas + Direção visual

### Direção de design — "Cinema Laranja"

Página pública standalone (sem AppShell), dark-first radical, tratada como
lobby de cinema da marca — não como página interna de app. Referência de tom:
landing-v2 (glassmorphism escuro) levada pro vocabulário Netflix.

**Tokens** (constantes no arquivo da rota, mesmo padrão de `pay.$slug.tsx`):
- Fundo: `#050505` base com radial `#1c0e04 → #071014 → #050505` (mesma
  assinatura do design-tokens-dark do motion) + grain/noise overlay sutil
  (SVG feTurbulence inline, opacity ~0.03) — evita banding do gradiente.
- Marca: `#FF6A00` (ações, focos), `#FF8A1F` (hover/realce), glow
  `rgba(255,106,0,.35)` reservado pro hero e pro card em hover.
- Texto: `#F5F5F5` títulos, `#B8B6B8` corpo, `#7a7876` meta.
- Tipografia: **Sora** (títulos — já carregada no `__root.tsx`, peso 700/800,
  tracking -0.02em) + **Figtree** (corpo — idem, 400/500). Nada de Inter em
  título. Números de duração em `font-variant-numeric: tabular-nums`.

### `/tutoriais` — catálogo

- **Header próprio** (sticky, blur): logo LaranjaPay à esquerda; direita: busca
  (filtro client-side por título, ícone expande input) + CTA "Criar conta grátis"
  (anônimo) ou "Ir para o app" (logado).
- **Hero** (~45vh): eyebrow "TUTORIAIS" em laranja com letter-spacing largo,
  headline Sora 800 grande ("Domine a LaranjaPay"), sub em Figtree, contagem
  ("X vídeos · Y módulos"). Fundo: radial + glow laranja respirando (CSS
  animation lenta, 8s) atrás do texto. Sem imagem de stock.
- **Fileira "Continuar assistindo"** (só logado com progresso parcial): primeira
  fileira, cards com barra de progresso laranja na base do thumbnail.
- **Uma fileira por módulo**: título do módulo (Sora 700) + descrição (1 linha,
  truncada) + contador de vídeos; scroll horizontal com `scroll-snap`, setas
  ‹ › aparecem no hover da fileira (desktop), swipe nativo no mobile.
- **Card de vídeo** (~300px, 16:9): thumbnail com `object-fit: cover`,
  cantos 12px, borda 1px `rgba(255,255,255,.06)`. Overlay inferior com gradiente
  pra legibilidade: título (2 linhas máx) + duração (mm:ss). Hover: `scale(1.04)`
  + borda laranja + play button central (círculo laranja, ícone ▶) com fade-in;
  transição 200ms ease-out. Assistido: check laranja no canto superior direito.
- **Entrada da página**: fade+rise staggerado das fileiras (animation-delay
  incremental ~80ms, CSS only). Uma vez só, sem scroll-trigger no v1.
- **Estado vazio** (nenhum módulo publicado): hero + mensagem "Em breve" com
  glow — página nunca quebra.

### `/tutoriais/$videoId` — player

- Layout 2 colunas desktop (player ~70% + sidebar), empilhado no mobile.
- **Player**: iframe `youtube-nocookie.com/embed/{id}?rel=0&modestbranding=1&enablejsapi=1&origin={APP_URL}`
  (enablejsapi obrigatório pro tracking de progresso via postMessage),
  16:9, cantos 12px, glow laranja sutil por trás (box-shadow difusa).
- Abaixo: breadcrumb "Tutoriais › {módulo}" (link volta), título Sora,
  descrição Figtree com quebras preservadas (`white-space: pre-line`).
- **Sidebar "Neste módulo"**: lista vertical dos irmãos ordenados — thumb
  pequena, título, duração, ✓ assistido; item atual com borda laranja.
  Botões Anterior/Próximo no rodapé do player.
- **Progresso (logado)**: postMessage API do YouTube iframe pra ler posição;
  `saveTutorialProgressFn` a cada 10s (throttle) e no `beforeunload`/troca de
  vídeo; `watched=true` ao atingir 90% da duração conhecida (se
  `duration_seconds` null, marca watched só no evento `ended` do player).
- **SSR/meta**: loader do TanStack busca o vídeo no server; `head()` da rota
  seta `<title>`, `og:title`, `og:description`, `og:image` (thumbnail) — link
  compartilhado no WhatsApp mostra preview. Vídeo inexistente/despublicado:
  status 404 com página de aviso no mesmo visual.

Acessibilidade: navegação por teclado nas fileiras (tab nos cards, foco visível
laranja), `alt` nas thumbs, `prefers-reduced-motion` desliga animações de entrada
e o glow respirando.

## 7. Admin — `/admin/tutoriais`

Padrão visual das admin pages existentes (Tailwind + componentes do repo).
Entrada no nav do admin (onde estão Usuários/Taxas/etc.).

- **Lista de módulos** em cards colapsáveis, ordenados por `sort_order`:
  header do card = título + badge Publicado/Rascunho + contagem de vídeos +
  ações (↑ ↓ · editar · publicar/despublicar · excluir).
- **Excluir módulo**: dialog de confirm mostrando "{n} vídeos serão removidos
  junto" (vem de `deleteModule`).
- **Expandir módulo** → tabela/lista de vídeos: thumb 80px, título, duração,
  badge status, ações (↑ ↓ · editar · publicar · excluir).
- **Form de vídeo** (criar/editar, dialog): campo URL do YouTube → ao colar,
  `parseYoutubeId` roda no client e mostra preview da thumbnail imediatamente
  (ou erro "URL inválida"); título; descrição (textarea); duração (input
  `mm:ss`, convertido pra segundos); upload de capa custom opcional (mesmo
  fluxo de upload de `link_assets` usado no LinkEditor).
- **Form de módulo** (criar/editar, dialog): título + descrição.
- Toggles de publicado com feedback otimista + toast (padrão do repo).

## 8. Erros e casos-limite

- Vídeo YouTube deletado/privado: iframe mostra erro do YouTube; não detectamos
  no v1 (admin remove manualmente).
- Módulo despublicado com progresso existente: progresso fica no banco (não
  apaga); some da UI.
- `getVideo` de vídeo em módulo despublicado → 404 (mesma regra do catálogo).
- Dois admins reordenando ao mesmo tempo: última escrita vence — aceitável.
- `saveProgress` anônimo (chamada forjada): `authMiddleware` rejeita — client
  legítimo nunca chama sem sessão.

## 9. Testes

- `src/lib/tutorials/youtube.test.ts` — parseYoutubeId: todas as formas de URL,
  ID puro, inválidas.
- `src/services/tutorials.test.ts` (DB, padrão ensureMigrated/truncateAll):
  - catálogo só mostra published dentro de published; ordenação respeitada
  - módulo sem vídeo publicado não aparece
  - getVideo 404 p/ despublicado; irmãos corretos e ordenados
  - saveProgress upsert; watched terminal; no-op p/ vídeo inexistente
  - move up/down troca vizinhos; extremo é no-op
  - deleteModule cascade conta vídeos
- Server functions admin: validação zod (title vazio, youtubeUrl inválida).
- Baseline de testes pré-existente da branch: 17 fail/825 skip — não confundir
  com regressão.

## 10. Entrega

- Sem migration automática no deploy: rodar `DATABASE_URL=... npx tsx src/db/migrate.ts`
  manual no Neon pós-merge (memória do projeto).
- Deploy: `vercel deploy --prod` DA WORKTREE `carteira-asaas` (conferir
  `pwd` + branch no mesmo comando — incidente 2026-07-11).
- Conteúdo inicial (módulos/vídeos reais) é responsabilidade do usuário via admin.
