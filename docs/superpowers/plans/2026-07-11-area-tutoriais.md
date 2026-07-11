# Área de Tutoriais (/tutoriais) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Catálogo público de vídeo-tutoriais estilo Netflix (`/tutoriais` + `/tutoriais/$videoId`) com progresso pra logados e admin CRUD dedicado (`/admin/tutoriais`).

**Architecture:** 3 tabelas novas (`tutorial_modules`, `tutorial_videos`, `tutorial_progress`), service layer em `src/services/tutorials.ts`, server functions finas (público sem auth / progresso com `authMiddleware` / admin com `adminMiddleware`), rotas públicas standalone (sem AppShell) com direção visual "Cinema Laranja".

**Tech Stack:** TanStack Start (file routes + server functions), Drizzle/Postgres (Neon), zod, vitest. Vídeo = YouTube não-listado (embed `youtube-nocookie.com`).

**Spec:** `docs/superpowers/specs/2026-07-11-area-membros-tutoriais-design.md` — LER ANTES DE COMEÇAR.

## Global Constraints

- **Branch de trabalho: `worktree-carteira-asaas`** (worktree `.claude/worktrees/carteira-asaas`). É a branch de deploy do prod. NUNCA trabalhar na main. Todo comando git/vercel: conferir `pwd` + `git branch --show-current` no MESMO comando.
- Package manager: **pnpm**. Testes: `./node_modules/.bin/vitest run <arquivo>` (o wrapper `npx vitest` esbarra no hook rtk). Typecheck: `./node_modules/.bin/tsc --noEmit`.
- Baseline de testes pré-existente: **17 fail / 825 skip sem mudança nenhuma** — não é regressão. Skips = suites que exigem `DATABASE_URL` (o `.env.test` cobre quando presente).
- Testes de DB: `ensureMigrated()` no `beforeAll`, `truncateAll()` no `beforeEach` (ver `src/test/db.ts`). Pós-`truncateAll()` settings globais somem.
- Server functions: **dynamic import dentro do handler** (padrão do repo — ver `src/lib/api/boleto.functions.ts`).
- Mensagens de erro pro usuário em PT-BR; códigos em SCREAMING_SNAKE.
- **Migration nova NÃO roda no deploy** — rodar manual pós-deploy: `DATABASE_URL=... npx tsx src/db/migrate.ts`.
- Número da migration: conferir `ls migrations | tail -1` na hora (outros agentes comitam na branch; plano assume 0070, ajustar se ocupado).
- Commits: conventional commits PT-BR + sufixo `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`.

## Direção de design — leitura obrigatória pros Tasks 6–8

Os tasks de UI (6, 7, 8) NÃO são "montar uma página que funciona". São a vitrine
pública da marca. Cada um desses tasks começa invocando skills de design, nesta
ordem, e o resultado deve ser visivelmente diferente de um template genérico:

1. **`frontend-design`** (skill local) — invocar SEMPRE antes de escrever o
   primeiro componente das rotas públicas. Por quê: ela força a escolha de uma
   direção estética intencional e proíbe o vocabulário "AI slop" (Inter em
   título, gradiente roxo, cards uniformes). Como usar: passar como argumento a
   direção já fechada na spec — "Cinema Laranja: dark radical #050505, radial
   da marca, grain, Sora display + Figtree body, glow laranja como pontuação".
   A skill devolve a mentalidade; a spec §6 devolve os tokens exatos.
2. **`make-interfaces-feel-better`** (skill local) — invocar no polish de CADA
   componente interativo (cards, setas de rail, botões, sidebar do player).
   Por quê: é ela que cobre micro-interações que separam "bonito no screenshot"
   de "gostoso de usar": estados de hover com transform+shadow coordenados,
   foco visível, stagger de entrada, `tabular-nums` em duração, optical
   alignment do ícone ▶. Como usar: depois do componente funcional, passar por
   ele com a checklist da skill e ajustar transições (200ms ease-out padrão da
   página), border-radius consistente (12px), sombras em camadas.
3. **`typography`** (skill local) — consultar ao definir a escala tipográfica do
   hero e dos títulos de fileira. Por quê: hierarquia Netflix vive de contraste
   de tamanho/peso, não de cor; a skill dá o método (escala modular, line-height
   por tamanho, letter-spacing negativo em display grande). Como usar: fixar a
   escala do catálogo — hero ~clamp(40px,6vw,72px) Sora 800 ls -0.03em;
   título de fileira 22px Sora 700; card 14px Figtree 500; meta 12px 400
   `#7a7876` — e não inventar tamanhos fora dela.
4. **`color-system`** (skill local) — consultar se surgir dúvida de contraste
   (texto sobre thumbnail, badge sobre laranja). Por quê: página dark com
   overlay sobre imagem é onde contraste quebra; a skill dá os ratios AA. Regra
   fixa: texto sobre thumbnail SEMPRE sobre gradiente
   `linear-gradient(transparent, rgba(5,5,5,.92))`, nunca direto na imagem.
5. **`high-end-visual-design`** (skill local) — usar como REVIEW final dos
   Tasks 6 e 7: passar a checklist dela (sombras, cantos, espaçamento em
   múltiplos de 4, nada de borda cinza-média genérica) sobre o resultado e
   corrigir o que falhar. Por quê: é o gate anti-genérico.

Proibições concretas (valem pros 3 tasks de UI): nenhum `Inter` em heading;
nenhum card branco sobre fundo escuro; nenhum `border: 1px solid #333` sem
intenção; nenhum azul; verde SÓ no check de assistido (`#22c55e` proibido —
usar `#FF8A1F` pro check, conforme manual da marca que não usa verde).
Animações: CSS puro, `prefers-reduced-motion` respeitado (media query
desligando `animation`/`transition` de entrada e o glow).

---

### Task 1: Migration + schema Drizzle

**Files:**
- Create: `migrations/0070_tutorials.sql`
- Create: `src/db/schema/tutorials.ts`
- Modify: `src/db/schema/index.ts` (append export)

**Interfaces:**
- Produces: tabelas `tutorialModules`, `tutorialVideos`, `tutorialProgress` +
  types `TutorialModule`, `TutorialVideo`, `TutorialProgress` — consumidos por
  Tasks 3–5.

- [ ] **Step 1: Conferir número livre de migration**

Run: `cd /Users/r.montoya/projetos/ultrapay/.claude/worktrees/carteira-asaas && ls migrations | tail -2`
Se 0070 já existir, usar o próximo número livre em TODOS os passos seguintes.

- [ ] **Step 2: Escrever a migration**

```sql
-- migrations/0070_tutorials.sql
CREATE TABLE IF NOT EXISTS tutorial_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tutorial_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES tutorial_modules(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  youtube_id text NOT NULL,
  duration_seconds integer,
  thumb_asset_id uuid REFERENCES link_assets(id),
  sort_order integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tutorial_videos_module_idx ON tutorial_videos (module_id, sort_order);

CREATE TABLE IF NOT EXISTS tutorial_progress (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id uuid NOT NULL REFERENCES tutorial_videos(id) ON DELETE CASCADE,
  watched boolean NOT NULL DEFAULT false,
  seconds integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, video_id)
);
```

- [ ] **Step 3: Escrever o schema Drizzle**

```ts
// src/db/schema/tutorials.ts
import { pgTable, uuid, text, integer, boolean, timestamp, index, primaryKey } from 'drizzle-orm/pg-core';
import { users } from './users';
import { linkAssets } from './link-assets';

export const tutorialModules = pgTable('tutorial_modules', {
  id: uuid('id').defaultRandom().primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  sortOrder: integer('sort_order').notNull().default(0),
  published: boolean('published').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const tutorialVideos = pgTable('tutorial_videos', {
  id: uuid('id').defaultRandom().primaryKey(),
  moduleId: uuid('module_id').notNull().references(() => tutorialModules.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description'),
  // só o ID de 11 chars — nunca URL completa (parseYoutubeId valida na borda)
  youtubeId: text('youtube_id').notNull(),
  durationSeconds: integer('duration_seconds'),
  // capa custom opcional; null = thumbnail do YouTube (i.ytimg.com/vi/{id}/hqdefault.jpg)
  thumbAssetId: uuid('thumb_asset_id').references(() => linkAssets.id),
  sortOrder: integer('sort_order').notNull().default(0),
  published: boolean('published').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byModule: index('tutorial_videos_module_idx').on(t.moduleId, t.sortOrder),
}));

export const tutorialProgress = pgTable('tutorial_progress', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  videoId: uuid('video_id').notNull().references(() => tutorialVideos.id, { onDelete: 'cascade' }),
  watched: boolean('watched').notNull().default(false),
  seconds: integer('seconds').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  pk: primaryKey({ columns: [t.userId, t.videoId] }),
}));

export type TutorialModule = typeof tutorialModules.$inferSelect;
export type TutorialVideo = typeof tutorialVideos.$inferSelect;
export type TutorialProgress = typeof tutorialProgress.$inferSelect;
```

- [ ] **Step 4: Exportar no index**

Em `src/db/schema/index.ts`, adicionar ao final: `export * from './tutorials';`

- [ ] **Step 5: Typecheck + migration local**

Run: `./node_modules/.bin/tsc --noEmit` → sem erros novos.
Run: `./node_modules/.bin/vitest run src/services/boleto.test.ts 2>&1 | tail -3`
(qualquer suite de DB serve — `ensureMigrated` aplica a 0070 no banco de teste; se der "Failed query", o SQL tem erro).

- [ ] **Step 6: Commit**

```bash
git add migrations/0070_tutorials.sql src/db/schema/tutorials.ts src/db/schema/index.ts
git commit -m "feat(tutoriais): schema de módulos, vídeos e progresso (migration 0070)

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 2: parseYoutubeId (helper puro)

**Files:**
- Create: `src/lib/tutorials/youtube.ts`
- Create: `src/lib/tutorials/youtube.test.ts`

**Interfaces:**
- Produces: `parseYoutubeId(input: string): string | null` e
  `youtubeThumbUrl(id: string): string` — consumidos por Tasks 4, 5, 6, 7, 8.

- [ ] **Step 1: Teste que falha**

```ts
// src/lib/tutorials/youtube.test.ts
import { describe, expect, it } from 'vitest';
import { parseYoutubeId, youtubeThumbUrl } from './youtube';

describe('parseYoutubeId', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['  dQw4w9WgXcQ  ', 'dQw4w9WgXcQ'],
  ])('extrai de %s', (input, expected) => {
    expect(parseYoutubeId(input)).toBe(expected);
  });

  it.each([
    [''],
    ['abc'],                                     // curto demais
    ['https://vimeo.com/12345678901'],           // outro host
    ['https://www.youtube.com/watch?v=short'],   // id inválido
    ['dQw4w9WgXc$'],                             // char inválido
  ])('rejeita %s', (input) => {
    expect(parseYoutubeId(input)).toBeNull();
  });
});

describe('youtubeThumbUrl', () => {
  it('monta URL hqdefault', () => {
    expect(youtubeThumbUrl('dQw4w9WgXcQ')).toBe('https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `./node_modules/.bin/vitest run src/lib/tutorials/youtube.test.ts`
Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implementar**

```ts
// src/lib/tutorials/youtube.ts
// ID de vídeo do YouTube: exatamente 11 chars [A-Za-z0-9_-].
const ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Extrai o ID de 11 chars de URL do YouTube (watch/youtu.be/embed/shorts) ou ID puro. */
export function parseYoutubeId(input: string): string | null {
  const s = input.trim();
  if (ID_RE.test(s)) return s;
  let url: URL;
  try { url = new URL(s); } catch { return null; }
  const host = url.hostname.replace(/^www\./, '');
  let candidate: string | null = null;
  if (host === 'youtu.be') {
    candidate = url.pathname.slice(1).split('/')[0] || null;
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') candidate = url.searchParams.get('v');
    else {
      const m = url.pathname.match(/^\/(?:embed|shorts)\/([^/?]+)/);
      candidate = m?.[1] ?? null;
    }
  }
  return candidate && ID_RE.test(candidate) ? candidate : null;
}

export function youtubeThumbUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `./node_modules/.bin/vitest run src/lib/tutorials/youtube.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/tutorials/
git commit -m "feat(tutoriais): parseYoutubeId + youtubeThumbUrl

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 3: Service layer

**Files:**
- Create: `src/services/tutorials.ts`
- Create: `src/services/tutorials.test.ts`

**Interfaces:**
- Consumes: schema do Task 1.
- Produces (consumido por Tasks 4–5):

```ts
export interface CatalogVideo { id: string; title: string; durationSeconds: number | null; youtubeId: string; thumbAssetId: string | null; sortOrder: number }
export interface CatalogModule { id: string; title: string; description: string | null; videos: CatalogVideo[] }
export interface VideoDetail { video: TutorialVideo; moduleTitle: string; moduleId: string; siblings: CatalogVideo[] }

getCatalog(db: DB): Promise<CatalogModule[]>
getVideo(db: DB, videoId: string): Promise<VideoDetail | null>
saveProgress(db: DB, userId: string, videoId: string, seconds: number, watched: boolean): Promise<void>
getMyProgress(db: DB, userId: string): Promise<Record<string, { watched: boolean; seconds: number }>>
adminListTutorials(db: DB): Promise<Array<TutorialModule & { videos: TutorialVideo[] }>>
createModule(db: DB, input: { title: string; description?: string }): Promise<TutorialModule>
updateModule(db: DB, id: string, patch: { title?: string; description?: string | null; published?: boolean }): Promise<void>
deleteModule(db: DB, id: string): Promise<{ deletedVideos: number }>
moveModule(db: DB, id: string, direction: 'up' | 'down'): Promise<void>
createVideo(db: DB, input: { moduleId: string; title: string; description?: string; youtubeId: string; durationSeconds?: number; thumbAssetId?: string }): Promise<TutorialVideo>
updateVideo(db: DB, id: string, patch: { title?: string; description?: string | null; youtubeId?: string; durationSeconds?: number | null; thumbAssetId?: string | null; published?: boolean }): Promise<void>
deleteVideo(db: DB, id: string): Promise<void>
moveVideo(db: DB, id: string, direction: 'up' | 'down'): Promise<void>
```

Regras de implementação:
- `getCatalog`: 2 selects (módulos published ordenados; vídeos published ordenados por module+sort), montagem em memória; módulo sem vídeo publicado é filtrado.
- `getVideo`: join vídeo+módulo, ambos published, senão null. `siblings` = vídeos published do módulo ordenados (inclui o próprio).
- `saveProgress`: upsert `onConflictDoUpdate` na PK composta; `watched` só transiciona false→true (`watched: sql\`tutorial_progress.watched OR excluded.watched\`` ou ler antes na transação); vídeo inexistente → capturar FK error e no-op.
- `createModule/createVideo`: `sortOrder` = `max(sort_order)+1` do escopo (transação).
- `moveModule/moveVideo`: transação — achar vizinho imediato na direção; se não houver, no-op; senão trocar os dois `sort_order`.
- `deleteModule`: contar vídeos antes, deletar módulo (cascade), retornar contagem.
- Erros de "não encontrado" nos updates admin: `NotFoundError` de `@/lib/errors`.

- [ ] **Step 1: Escrever testes (falham)**

```ts
// src/services/tutorials.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import {
  getCatalog, getVideo, saveProgress, getMyProgress,
  createModule, updateModule, deleteModule, moveModule,
  createVideo, updateVideo, deleteVideo, moveVideo, adminListTutorials,
} from './tutorials';

const YT = 'dQw4w9WgXcQ';

async function seedModule(over: { title?: string; published?: boolean } = {}) {
  const m = await createModule(testDb, { title: over.title ?? 'Primeiros passos' });
  if (over.published !== false) await updateModule(testDb, m.id, { published: true });
  return m;
}
async function seedVideo(moduleId: string, over: { title?: string; published?: boolean } = {}) {
  const v = await createVideo(testDb, { moduleId, title: over.title ?? 'Criando sua conta', youtubeId: YT });
  if (over.published !== false) await updateVideo(testDb, v.id, { published: true });
  return v;
}

describe('tutorials service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('catálogo só mostra published dentro de published, ordenado', async () => {
    const m1 = await seedModule({ title: 'A' });
    const m2 = await seedModule({ title: 'B' });
    const rascunhoMod = await seedModule({ title: 'C', published: false });
    await seedVideo(m1.id, { title: 'v1' });
    await seedVideo(m1.id, { title: 'v2' });
    await seedVideo(m1.id, { title: 'rascunho', published: false });
    await seedVideo(rascunhoMod.id); // módulo rascunho: some inteiro
    // m2 publicado mas sem vídeo publicado: some
    await seedVideo(m2.id, { published: false });

    const cat = await getCatalog(testDb);
    expect(cat.map((m) => m.title)).toEqual(['A']);
    expect(cat[0].videos.map((v) => v.title)).toEqual(['v1', 'v2']);
  });

  it('getVideo 404 pra despublicado (vídeo ou módulo) e traz irmãos ordenados', async () => {
    const m = await seedModule();
    const v1 = await seedVideo(m.id, { title: 'v1' });
    const v2 = await seedVideo(m.id, { title: 'v2' });
    const draft = await seedVideo(m.id, { title: 'v3', published: false });

    const d = await getVideo(testDb, v2.id);
    expect(d?.video.id).toBe(v2.id);
    expect(d?.moduleTitle).toBe('Primeiros passos');
    expect(d?.siblings.map((s) => s.title)).toEqual(['v1', 'v2']);
    expect(await getVideo(testDb, draft.id)).toBeNull();

    await updateModule(testDb, m.id, { published: false });
    expect(await getVideo(testDb, v1.id)).toBeNull();
  });

  it('saveProgress upsert; watched é terminal; vídeo inexistente é no-op', async () => {
    const { user } = await createUser();
    const m = await seedModule();
    const v = await seedVideo(m.id);

    await saveProgress(testDb, user.id, v.id, 30, false);
    await saveProgress(testDb, user.id, v.id, 300, true);
    await saveProgress(testDb, user.id, v.id, 10, false); // volta posição, watched fica
    const p = await getMyProgress(testDb, user.id);
    expect(p[v.id]).toEqual({ watched: true, seconds: 10 });

    await expect(saveProgress(testDb, user.id, '00000000-0000-0000-0000-000000000000', 5, false)).resolves.toBeUndefined();
  });

  it('move troca vizinhos; extremo é no-op', async () => {
    const m = await seedModule();
    const v1 = await seedVideo(m.id, { title: 'v1' });
    const v2 = await seedVideo(m.id, { title: 'v2' });
    const v3 = await seedVideo(m.id, { title: 'v3' });

    await moveVideo(testDb, v3.id, 'up');
    await moveVideo(testDb, v1.id, 'up'); // topo: no-op
    const cat = await getCatalog(testDb);
    expect(cat[0].videos.map((v) => v.title)).toEqual(['v1', 'v3', 'v2']);
  });

  it('deleteModule cascade e retorna contagem', async () => {
    const m = await seedModule();
    await seedVideo(m.id);
    await seedVideo(m.id);
    const r = await deleteModule(testDb, m.id);
    expect(r.deletedVideos).toBe(2);
    expect(await getCatalog(testDb)).toEqual([]);
  });

  it('adminListTutorials inclui rascunhos', async () => {
    const m = await seedModule({ published: false });
    await seedVideo(m.id, { published: false });
    const list = await adminListTutorials(testDb);
    expect(list).toHaveLength(1);
    expect(list[0].videos).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `./node_modules/.bin/vitest run src/services/tutorials.test.ts` → FAIL (módulo não existe).

- [ ] **Step 3: Implementar `src/services/tutorials.ts`** seguindo as regras do bloco Interfaces acima. Imports: `and, asc, eq, sql, max` de drizzle-orm; tabelas de `@/db/schema`; `NotFoundError` de `@/lib/errors`; tipo `DB` de `@/db/client`.

- [ ] **Step 4: Rodar e ver passar**

Run: `./node_modules/.bin/vitest run src/services/tutorials.test.ts` → PASS (6 testes).

- [ ] **Step 5: Typecheck + commit**

```bash
./node_modules/.bin/tsc --noEmit
git add src/services/tutorials.ts src/services/tutorials.test.ts
git commit -m "feat(tutoriais): service layer (catálogo, progresso, CRUD admin)

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 4: Server functions públicas + progresso

**Files:**
- Create: `src/lib/api/tutorial.functions.ts`

**Interfaces:**
- Consumes: Task 3 (`getCatalog`, `getVideo`, `saveProgress`, `getMyProgress`).
- Produces: `getTutorialCatalogFn()`, `getTutorialVideoFn({ data: { videoId } })`,
  `saveTutorialProgressFn({ data: { videoId, seconds, watched } })`,
  `getMyTutorialProgressFn()` — consumidos por Tasks 6–7.

- [ ] **Step 1: Implementar**

```ts
// src/lib/api/tutorial.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const getTutorialCatalogFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { getCatalog } = await import('@/services/tutorials');
  return getCatalog(getDb());
});

export const getTutorialVideoFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ videoId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getVideo } = await import('@/services/tutorials');
    return getVideo(getDb(), data.videoId);
  });

export const saveTutorialProgressFn = createServerFn({ method: 'POST' }).middleware([authMiddleware])
  .inputValidator(z.object({ videoId: z.string().uuid(), seconds: z.number().int().min(0), watched: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { checkRateLimit } = await import('@/lib/server/rate-limit');
    if (!checkRateLimit(`tutorial-progress:${context.userId}`, { limit: 60, windowMs: 60_000 })) return { ok: false };
    const { getDb } = await import('@/lib/server/db.server');
    const { saveProgress } = await import('@/services/tutorials');
    await saveProgress(getDb(), context.userId, data.videoId, data.seconds, data.watched);
    return { ok: true };
  });

export const getMyTutorialProgressFn = createServerFn({ method: 'GET' }).middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getMyProgress } = await import('@/services/tutorials');
    return getMyProgress(getDb(), context.userId);
  });
```

Antes de codar, conferir a assinatura exata de `authMiddleware`/`context.userId`
em `src/lib/api/boleto.functions.ts` e copiar o padrão.

- [ ] **Step 2: Typecheck + commit**

```bash
./node_modules/.bin/tsc --noEmit
git add src/lib/api/tutorial.functions.ts
git commit -m "feat(tutoriais): server functions públicas + progresso

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 5: Server functions admin

**Files:**
- Create: `src/lib/api/tutorial-admin.functions.ts`

**Interfaces:**
- Consumes: Task 3 (CRUD) + Task 2 (`parseYoutubeId`).
- Produces (consumido pelo Task 8): `adminListTutorialsFn()`,
  `adminCreateModuleFn`, `adminUpdateModuleFn`, `adminDeleteModuleFn` (retorna `{ deletedVideos }`),
  `adminMoveModuleFn`, `adminCreateVideoFn`, `adminUpdateVideoFn`, `adminDeleteVideoFn`, `adminMoveVideoFn`.

- [ ] **Step 1: Implementar** — todas com `.middleware([adminMiddleware])`
(import de `./admin.functions`), dynamic imports no handler, zod:

```ts
// validadores (mesmo arquivo)
const moduleInput = z.object({ title: z.string().trim().min(1).max(120), description: z.string().max(500).optional() });
const videoInput = z.object({
  moduleId: z.string().uuid(),
  title: z.string().trim().min(1).max(120),
  description: z.string().max(2000).optional(),
  youtubeUrl: z.string().min(1),        // handler roda parseYoutubeId; inválido → DomainError('URL do YouTube inválida', 'INVALID_YOUTUBE_URL')
  durationSeconds: z.number().int().positive().optional(),
  thumbAssetId: z.string().uuid().optional(),
});
const direction = z.enum(['up', 'down']);
```

`adminUpdateVideoFn` aceita `youtubeUrl` opcional (re-parse), demais campos parciais.

- [ ] **Step 2: Typecheck + commit**

```bash
./node_modules/.bin/tsc --noEmit
git add src/lib/api/tutorial-admin.functions.ts
git commit -m "feat(tutoriais): server functions admin (CRUD módulos/vídeos)

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 6: Rota pública `/tutoriais` (catálogo Netflix)

**Files:**
- Create: `src/routes/tutoriais.index.tsx`
- Create: `src/components/tutoriais/CatalogPage.tsx` (página inteira)
- Create: `src/components/tutoriais/VideoCard.tsx`
- Create: `src/components/tutoriais/Rail.tsx` (fileira com scroll + setas)
- Create: `src/components/tutoriais/TutorialHeader.tsx` (header público sticky)

**Interfaces:**
- Consumes: `getTutorialCatalogFn`, `getMyTutorialProgressFn` (Task 4),
  `youtubeThumbUrl` (Task 2).
- Produces: componentes `VideoCard`, `Rail`, `TutorialHeader` reutilizados no Task 7.

**PROCESSO DE DESIGN OBRIGATÓRIO (ver seção "Direção de design" no topo):**

- [ ] **Step 1: Invocar skill `frontend-design`** com argumento:
  "Catálogo público de tutoriais LaranjaPay, direção 'Cinema Laranja' da spec
  §6: dark radical #050505 + radial #1c0e04→#071014→#050505 + grain
  feTurbulence, Sora 800 display / Figtree body (já no __root), laranja #FF6A00
  como pontuação, rails Netflix com scroll-snap". Ler a spec §6 na íntegra.

- [ ] **Step 2: Estrutura da rota**

```tsx
// src/routes/tutoriais.index.tsx
import { createFileRoute } from '@tanstack/react-router';
import { getTutorialCatalogFn } from '@/lib/api/tutorial.functions';
import { CatalogPage } from '@/components/tutoriais/CatalogPage';

export const Route = createFileRoute('/tutoriais/')({
  loader: () => getTutorialCatalogFn(),
  head: () => ({
    meta: [
      { title: 'Tutoriais LaranjaPay — Aprenda a usar a plataforma' },
      { name: 'description', content: 'Vídeos passo a passo: conta, PIX, links de pagamento, bots de Telegram e mais.' },
      { property: 'og:title', content: 'Tutoriais LaranjaPay' },
      { property: 'og:image', content: 'https://www.laranja.site/og-image.png' },
    ],
  }),
  component: () => <CatalogPage catalog={Route.useLoaderData()} />,
});
```

- [ ] **Step 3: Implementar componentes** seguindo a spec §6 à risca. Tokens em
  `src/components/tutoriais/tokens.ts` (`const BG = '#050505'` etc. — um lugar
  só, importado pelos 4 componentes). Requisitos que o review vai cobrar:
  - Hero com glow respirando (keyframes 8s, opacity 0.25↔0.5) e headline
    `clamp(40px, 6vw, 72px)` Sora 800.
  - Grain: SVG feTurbulence inline como background-image data-URI, opacity .03.
  - Rail: `overflow-x: auto`, `scroll-snap-type: x mandatory`, setas ‹ ›
    absolutas visíveis só em hover do rail (desktop), `scrollBy` suave.
  - VideoCard: 300×169 desktop / 72vw mobile, thumb `youtubeThumbUrl(v.youtubeId)`
    ou `/api/link-asset/{thumbAssetId}`, gradiente inferior, título 2 linhas
    (`-webkit-line-clamp: 2`), duração `tabular-nums`, hover scale(1.04) +
    borda `#FF6A00` + ▶ central com fade 200ms. Check assistido: círculo
    `#FF8A1F` canto sup. direito.
  - Entrada: cada rail com `animation: fadeRise .5s ease-out both` e
    `animation-delay: calc(index * 80ms)`.
  - `@media (prefers-reduced-motion: reduce)`: animações e glow desligados.
  - Progresso (logado): `useQuery(getMyTutorialProgressFn)` com `retry: false`
    — 401 de anônimo vira catálogo sem progresso, sem erro na tela. Fileira
    "Continuar assistindo" primeiro se houver progresso parcial.
  - Busca no header: filtro client-side por título (state + `includes`),
    esconde rails sem match, mostra "nenhum resultado" no mesmo visual.
  - Estado vazio (catálogo []): hero + "Em breve" com glow.

- [ ] **Step 4: Invocar skill `make-interfaces-feel-better`** e passar a
  checklist em VideoCard, Rail e header (transições coordenadas, foco visível
  `outline: 2px solid #FF6A00; outline-offset: 2px` nos cards via keyboard).

- [ ] **Step 5: Verificação visual**

Run: `pnpm dev` (na worktree) e abrir `http://localhost:3000/tutoriais`.
Sem dados ainda: verificar estado vazio. Seed manual rápido no banco de dev via
`npx tsx` inserindo 2 módulos/5 vídeos publicados, recarregar, verificar rails,
hover, teclado, mobile (devtools 390px). Screenshot pro usuário.

- [ ] **Step 6: Invocar skill `high-end-visual-design`** como review final;
  corrigir falhas da checklist (espaçamento múltiplo de 4, sombras, cantos).

- [ ] **Step 7: Typecheck + commit**

```bash
./node_modules/.bin/tsc --noEmit
git add src/routes/tutoriais.index.tsx src/components/tutoriais/
git commit -m "feat(tutoriais): catálogo público estilo Netflix (/tutoriais)

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 7: Rota `/tutoriais/$videoId` (player)

**Files:**
- Create: `src/routes/tutoriais.$videoId.tsx`
- Create: `src/components/tutoriais/PlayerPage.tsx`
- Create: `src/components/tutoriais/useYoutubeProgress.ts` (hook)

**Interfaces:**
- Consumes: `getTutorialVideoFn`, `saveTutorialProgressFn` (Task 4);
  `VideoCard`/`TutorialHeader`/tokens (Task 6).

- [ ] **Step 1: Rota com loader + head dinâmico**

```tsx
// src/routes/tutoriais.$videoId.tsx
import { createFileRoute, notFound } from '@tanstack/react-router';
import { getTutorialVideoFn } from '@/lib/api/tutorial.functions';
import { youtubeThumbUrl } from '@/lib/tutorials/youtube';
import { PlayerPage } from '@/components/tutoriais/PlayerPage';

export const Route = createFileRoute('/tutoriais/$videoId')({
  loader: async ({ params }) => {
    const d = await getTutorialVideoFn({ data: { videoId: params.videoId } });
    if (!d) throw notFound();
    return d;
  },
  head: ({ loaderData }) => ({
    meta: loaderData ? [
      { title: `${loaderData.video.title} — Tutoriais LaranjaPay` },
      { name: 'description', content: loaderData.video.description ?? 'Tutorial LaranjaPay' },
      { property: 'og:title', content: loaderData.video.title },
      { property: 'og:description', content: loaderData.video.description ?? '' },
      { property: 'og:image', content: youtubeThumbUrl(loaderData.video.youtubeId) },
    ] : [],
  }),
  notFoundComponent: () => <PlayerPage notFound />,   // aviso no mesmo visual dark
  component: () => <PlayerPage data={Route.useLoaderData()} />,
});
```

Obs: `params.videoId` não-uuid → zod da fn rejeita; capturar no loader com
try/catch → `notFound()`.

- [ ] **Step 2: Hook de progresso `useYoutubeProgress`**

```ts
// Contrato: recebe { videoId, durationSeconds, enabled } (enabled = user logado).
// Iframe com ?enablejsapi=1&origin=window.location.origin.
// postMessage {'event':'listening'} no onLoad; escuta message events do player
// (infoDelivery.currentTime, playerState). Throttle 10s: saveTutorialProgressFn
// com a posição. watched: currentTime/duration >= 0.9 quando duration conhecida;
// senão playerState === 0 (ended). Flush no beforeunload e no unmount.
// enabled=false: hook inerte (anônimo).
```

Implementar completo — sem lib externa, só postMessage cru (documentado em
developers.google.com/youtube/iframe_api_reference; o formato de message do
YouTube é JSON string com `event`/`info`).

- [ ] **Step 3: PlayerPage** — spec §6 player: grid 2 colunas
  (`minmax(0,1fr) 340px`, gap 24, empilha < 1024px), iframe 16:9 cantos 12px +
  `box-shadow: 0 0 80px rgba(255,106,0,.15)`, breadcrumb, título Sora 32px,
  descrição `white-space: pre-line` Figtree, sidebar "Neste módulo" com item
  atual borda laranja, Anterior/Próximo (Link pra irmão adjacente; disabled nos
  extremos). Reuso: `TutorialHeader`, tokens, e miniatura do VideoCard em
  variante compacta (row horizontal 120px).

- [ ] **Step 4: Passar `make-interfaces-feel-better`** na sidebar + botões.

- [ ] **Step 5: Verificação manual** — dev server: navegar catálogo → vídeo,
  conferir player toca, meta tags no view-source, 404 de uuid aleatório,
  Anterior/Próximo, mobile. Logado: progresso salva (ver tabela) e check
  aparece no catálogo. Screenshot pro usuário.

- [ ] **Step 6: Typecheck + commit**

```bash
./node_modules/.bin/tsc --noEmit
git add src/routes/tutoriais.\$videoId.tsx src/components/tutoriais/
git commit -m "feat(tutoriais): página de player com progresso e og tags

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 8: Admin `/admin/tutoriais`

**Files:**
- Create: `src/routes/admin.tutoriais.tsx`
- Modify: nav do admin (localizar onde `admin.integracoes`/`admin.taxas` são listados — provavelmente `admin.tsx` layout ou componente de nav; seguir o padrão existente)

**Interfaces:**
- Consumes: Task 5 (todas as fns admin) + Task 2 (`parseYoutubeId`, `youtubeThumbUrl`).

- [ ] **Step 1: Ler `src/routes/admin.integracoes.tsx` inteiro** — copiar
  estrutura (layout, componentes ui, toasts, dialogs). Admin usa o design system
  interno (Tailwind + ui-pro), NÃO o visual Cinema Laranja.

- [ ] **Step 2: Implementar** conforme spec §7:
  - `useQuery(adminListTutorialsFn)`; módulos em cards colapsáveis ordenados.
  - Header do card: título, badge Publicado (laranja) / Rascunho (cinza),
    contagem, ações ↑ ↓ editar publicar excluir.
  - Excluir módulo: dialog confirm com "{deletedVideos} vídeos serão removidos"
    (a fn retorna a contagem ANTES via… não — a fn deleta e retorna; pro
    confirm, mostrar contagem local `module.videos.length`).
  - Vídeos do módulo: lista com thumb 80px (`youtubeThumbUrl` ou asset), título,
    duração, badge, ações.
  - Dialog de vídeo: campo URL YouTube com preview instantâneo
    (`parseYoutubeId` client-side → `<img src={youtubeThumbUrl(id)}>` ou erro
    inline "URL inválida"); título; descrição textarea; duração `mm:ss`
    (converter: `const [m, s] = val.split(':').map(Number); m*60+s`); upload de
    capa custom copiando o fluxo de upload de asset do `LinkEditor.tsx`
    (localizar `link_assets` upload lá e reusar a mesma server function).
  - Mutations com invalidate da query + toast sucesso/erro (padrão do repo).

- [ ] **Step 3: Nav** — adicionar item "Tutoriais" (ícone `GraduationCap` ou
  `PlaySquare` de lucide-react) na lista de páginas do admin.

- [ ] **Step 4: Verificação manual** — criar módulo, colar URL de YouTube real,
  ver preview, salvar, publicar, reordenar, abrir `/tutoriais` e conferir
  aparecendo. Despublicar → some. Excluir → confirm correto.

- [ ] **Step 5: Typecheck + commit**

```bash
./node_modules/.bin/tsc --noEmit
git add src/routes/admin.tutoriais.tsx <arquivo-de-nav>
git commit -m "feat(tutoriais): página admin de gestão de módulos e vídeos

Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>"
```

---

### Task 9: Verificação final + entrega

- [ ] **Step 1: Suites completas do feature**

Run: `./node_modules/.bin/vitest run src/lib/tutorials/ src/services/tutorials.test.ts` → tudo PASS.
Run: `./node_modules/.bin/tsc --noEmit` → limpo.

- [ ] **Step 2: Smoke geral** — `./node_modules/.bin/vitest run 2>&1 | tail -5`
  e comparar com baseline (17 fail / 825 skip). Falha NOVA = investigar antes de seguir.

- [ ] **Step 3: Review visual final** — skill `high-end-visual-design` sobre
  screenshots de `/tutoriais` (desktop + mobile) e `/tutoriais/$videoId`.
  Qualquer item genérico (borda cinza sem intenção, espaçamento quebrado,
  heading em Inter) → corrigir antes de entregar.

- [ ] **Step 4: NÃO deployar sem o usuário mandar.** Quando mandar:
  1. `pwd && git branch --show-current` (esperar `worktree-carteira-asaas`) `&& vercel deploy --prod --yes` — mesmo comando.
  2. Migration manual: `DATABASE_URL=<prod> npx tsx src/db/migrate.ts`.
  3. Smoke em prod: `curl -s https://www.laranja.site/tutoriais | head -c 200`.
