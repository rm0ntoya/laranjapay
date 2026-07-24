# Marketplace de Scripts — Design

**Data:** 2026-07-24

## Goal

Criar um mini-marketplace **público** onde qualquer visitante navega e baixa os scripts que a
LaranjaPay disponibiliza. Cada script é um "produto" com imagem, descrição e link de download.
O painel admin ganha uma tela de CRUD pra cadastrar/editar/remover esses scripts.

Escopo v1 deliberadamente enxuto: lista plana, sem categorias/galeria/contador/login/pagamento.

## Público e acesso

- **Landing pública, aberta** — sem login pra navegar nem pra baixar.
- **Admin protegido** — só admin cadastra/edita (padrão `adminMiddleware` do projeto).

## Modelo de dados

Nova tabela `scripts` (`src/db/schema/scripts.ts`, exportada em `src/db/schema/index.ts`):

| campo | tipo Drizzle | notas |
|---|---|---|
| `id` | `uuid` PK (`defaultRandom`) | |
| `slug` | `text` NOT NULL, único | derivado do título (kebab-case); é a URL do detalhe |
| `title` | `text` NOT NULL | |
| `shortDescription` | `text` NOT NULL | texto do card (limite ~200 chars na validação) |
| `description` | `text` NOT NULL | descrição completa do detalhe (texto livre) |
| `imageUrl` | `text` NOT NULL | URL retornada pelo imgbb |
| `downloadUrl` | `text` NOT NULL | link externo (Drive/GitHub/S3/etc.) |
| `active` | `boolean` NOT NULL default `true` | inativo some da landing, continua no admin |
| `createdAt` | `timestamp` NOT NULL default now | ordenação: `createdAt` desc |
| `updatedAt` | `timestamp` NOT NULL default now | atualizado em cada edição |

**Migration:** arquivo `.sql` novo em `migrations/` (próximo índice sequencial — verificar o
maior existente no momento; hoje o topo é `0091_maintenance_mode`, então provavelmente `0092`) +
entrada em `migrations/meta/_journal.json`. **O campo `"when"` no journal DEVE ser `Date.now()`
real do momento de escrever** (não copiar incremento fixo — migrations com `"when"` menor que o
último `created_at` aplicado em prod são silenciosamente ignoradas pelo migrator). Aplicação em
prod é manual (`DATABASE_URL=... npx tsx src/db/migrate.ts`), Vercel não roda migrations.

## Domínio / validação

- `slug`: gerado do `title` via slugify (kebab-case, sem acento). Colisão de slug → sufixo
  numérico (`-2`, `-3`). Validado no servidor (nunca confiar em slug vindo do cliente na criação).
- `downloadUrl` e `imageUrl`: precisam ser URL http(s) válida (Zod `.url()`).
- `title`, `shortDescription`, `description`: obrigatórios, não vazios; `shortDescription` ≤ 200 chars.

## Rotas públicas

- `GET /scripts` — **landing/vitrine**: grid de cards (imagem, título, `shortDescription`, botão
  "Ver"). Lista só `active`, ordenado por `createdAt` desc. Visual da marca (laranja
  `#FF6A00` / `#050505`), responsivo.
- `GET /scripts/$slug` — **detalhe**: imagem grande, título, `description` completa, botão
  **Baixar** (`<a href={downloadUrl} target="_blank" rel="noopener noreferrer">`). Slug inativo
  ou inexistente → 404 (`notFound()`).

Server functions públicas (`src/lib/api/scripts.functions.ts`, sem middleware de auth):
- `getPublicScriptsFn()` → lista de scripts ativos (campos de card).
- `getScriptBySlugFn({ slug })` → 1 script ativo por slug, ou lança notFound.

## Admin

Tela `src/routes/admin.scripts.tsx` (protegida pelo `admin.tsx` `beforeLoad` existente):
- **Lista** todos os scripts (ativos + inativos) com miniatura, título, status e ações (editar,
  ativar/desativar, excluir).
- **Form** de criação/edição: `title`, `shortDescription`, `description`, **upload de imagem**,
  `downloadUrl`, toggle `active`.
- Visual: vocabulário cinematográfico do admin (`bg-black/40 backdrop-blur-xl`,
  `border-white/[0.08]`, `rounded-2xl`, `btn-brand`) — igual às outras telas `admin.*`.
- Link no menu admin, seguindo o padrão das demais rotas `admin.*`.

Server functions admin (`src/lib/api/admin-scripts.functions.ts`), todas com
`.middleware([adminMiddleware])` + `adminAudit(...)`:
- `listScriptsFn()` → todos os scripts (admin vê inativos também).
- `createScriptFn(input)` → valida, gera slug, insere. Audita `script.create`.
- `updateScriptFn({ id, ...fields })` → atualiza, re-slug se o título mudar, `updatedAt = now`. Audita `script.update`.
- `deleteScriptFn({ id })` → remove. Audita `script.delete`.

## Upload de imagem

Reusa `uploadToImgbb(apiKey, dataBase64)` de `src/lib/imgbb.ts` (mesmo caminho do checkout):
- No form admin, o input de arquivo lê a imagem como base64 (client) e chama uma server fn admin
  `uploadScriptImageFn({ dataBase64 })` que roda `uploadToImgbb(process.env.IMGBB_API_KEY, ...)`
  e devolve `{ url }`. Essa URL é gravada em `imageUrl` ao salvar o script.
- Mesma env `IMGBB_API_KEY` já usada pelo checkout (confirmar no wiring existente).

## Colocação dos links (navegação)

- **Menu lateral do app** — `src/painel/components/PainelShell.tsx`: adicionar um `NavItem`
  `{ label: 'Scripts', icon: <ícone lucide, ex. Download/FileCode>, to: '/scripts' }` num dos
  grupos do array de navegação.
- **Landing page pública** — `src/routes/index.tsx` via `@/landing/sections/Navbar`: adicionar um
  link "Scripts" (âncora `/scripts`) na navbar da landing.

## Fora de escopo (v1)

Categorias/tags, filtro/busca, galeria de imagens, contador de downloads, versão/requisitos,
login pra baixar, preço/pagamento, upload do próprio arquivo (download é sempre link externo).

## Testes

- Domínio: slugify + resolução de colisão de slug (unit, sem banco).
- Server fns: contra Postgres real (`DATABASE_URL_TEST`, `ensureMigrated()` + `truncateAll()`) —
  criar/listar/atualizar/excluir; `getPublicScriptsFn` não retorna inativos; `getScriptBySlugFn`
  lança notFound pra inativo/inexistente; admin fns exigem admin (403 pra não-admin).
- Rodar `npx tsc --noEmit` e `pnpm run build` ao final de cada task; não piorar o baseline de erros.

## Marca

Laranja `#FF6A00` / preto `#050505`. Nunca azul/verde. Landing pública com identidade da marca;
admin com o vocabulário glass/dark já padronizado nas telas `admin.*`.
