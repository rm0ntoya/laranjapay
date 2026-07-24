# Marketplace de Scripts — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mini-marketplace público em `/scripts` onde qualquer visitante navega e baixa os scripts da LaranjaPay, com uma tela de CRUD no painel admin pra cadastrar/editar/remover cada script.

**Architecture:** Tabela `scripts` (Drizzle/Postgres). Toda a lógica de dados vive em `src/services/scripts.ts` (testado contra Postgres real); os server functions (`scripts.functions.ts` público, `admin-scripts.functions.ts` admin) são wrappers finos. Slug puro em `src/domain/scripts.ts`. Duas rotas públicas (`/scripts` grid, `/scripts/$slug` detalhe) via loader SSR; uma rota admin (`admin.scripts.tsx`) via React Query. Imagem reusa o `uploadImgbbAssetFn` já existente.

**Tech Stack:** TanStack Start (createServerFn, createFileRoute, loaders), Drizzle ORM + Postgres, React 19, TanStack Query, sonner (toast), Zod, Tailwind, Vitest (Postgres real via `DATABASE_URL_TEST`).

## Global Constraints

- Marca: laranja `#FF6A00` / preto `#050505`. Nunca azul/verde.
- Migration: arquivo `.sql` em `migrations/` + entrada em `migrations/meta/_journal.json`. O campo `"when"` no journal DEVE ser `Date.now()` real do momento (não copiar incremento fixo — `when` menor que o último `created_at` aplicado em prod faz o migrator ignorar silenciosamente). Aplicação em prod é manual (`DATABASE_URL=... npx tsx src/db/migrate.ts`); Vercel não roda migrations.
- Lógica de dados mora em `src/services/*` e é testada contra Postgres real (`ensureMigrated()` + `truncateAll()` de `@/test/db`); server functions são wrappers finos.
- Server fn admin: `.middleware([adminMiddleware])` + `adminAudit(db, {...})`. `adminMiddleware` injeta `context = { adminUserId, ip, userAgent }`.
- `npx tsc --noEmit` ao final de cada task; `pnpm run build` quando tocar frontend. Não piorar o baseline de erros pré-existentes.
- Nunca expor nome de provedor de pagamento. Não é relevante aqui, mas mantém a regra.

---

### Task 1: Slug util (`src/domain/scripts.ts`)

**Files:**
- Create: `src/domain/scripts.ts`
- Test: `src/domain/scripts.test.ts`

**Interfaces:**
- Produces: `slugify(title: string): string` — kebab-case sem acento, `[a-z0-9-]`, sem hífen nas pontas, máx 60 chars, fallback `'script'` se vazio.

- [ ] **Step 1: Write the failing test**

```ts
// src/domain/scripts.test.ts
import { describe, it, expect } from 'vitest';
import { slugify } from './scripts';

describe('slugify', () => {
  it('kebab-caseia e remove acento', () => {
    expect(slugify('Automação de Vendas!')).toBe('automacao-de-vendas');
  });
  it('colapsa separadores e apara hífens das pontas', () => {
    expect(slugify('  --Bot   de   Cobrança-- ')).toBe('bot-de-cobranca');
  });
  it('limita a 60 chars', () => {
    expect(slugify('a'.repeat(100)).length).toBe(60);
  });
  it('fallback quando vazio/sem alfanumérico', () => {
    expect(slugify('!!! ###')).toBe('script');
    expect(slugify('')).toBe('script');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/domain/scripts.test.ts`
Expected: FAIL — `slugify` não existe.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/domain/scripts.ts
/** Gera slug kebab-case (sem acento) a partir de um título. Máx 60 chars; 'script' se vazio. */
export function slugify(title: string): string {
  const s = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return s || 'script';
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/domain/scripts.test.ts`
Expected: PASS (4 testes).

- [ ] **Step 5: Commit**

```bash
git add src/domain/scripts.ts src/domain/scripts.test.ts
git commit -m "feat(scripts): slugify util com testes"
```

---

### Task 2: Schema + migration da tabela `scripts`

**Files:**
- Create: `src/db/schema/scripts.ts`
- Modify: `src/db/schema/index.ts` (adicionar `export * from './scripts';`)
- Create: `migrations/0092_scripts.sql` (VERIFICAR o próximo índice: rodar `ls migrations/ | tail`; se já existir 0092, usar o próximo número livre e ajustar tag/idx)
- Modify: `migrations/meta/_journal.json`

**Interfaces:**
- Produces: `scripts` (Drizzle table) e `type Script = typeof scripts.$inferSelect`, importáveis via `@/db/schema`.

- [ ] **Step 1: Criar o schema Drizzle**

```ts
// src/db/schema/scripts.ts
import { pgTable, uuid, text, boolean, timestamp, index } from 'drizzle-orm/pg-core';

export const scripts = pgTable('scripts', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  shortDescription: text('short_description').notNull(),
  description: text('description').notNull(),
  imageUrl: text('image_url').notNull(),
  downloadUrl: text('download_url').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byActiveCreated: index('scripts_active_created_idx').on(t.active, t.createdAt),
}));

export type Script = typeof scripts.$inferSelect;
```

- [ ] **Step 2: Exportar no índice do schema**

Adicionar em `src/db/schema/index.ts` (junto das outras linhas `export * from './...';`):

```ts
export * from './scripts';
```

- [ ] **Step 3: Escrever a migration SQL**

```sql
-- migrations/0092_scripts.sql
CREATE TABLE "scripts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL,
  "title" text NOT NULL,
  "short_description" text NOT NULL,
  "description" text NOT NULL,
  "image_url" text NOT NULL,
  "download_url" text NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "scripts_slug_unique" UNIQUE("slug")
);
CREATE INDEX "scripts_active_created_idx" ON "scripts" ("active","created_at");
```

- [ ] **Step 4: Adicionar entrada no journal**

Em `migrations/meta/_journal.json`, adicionar ao array `entries` (depois da última). **O `when` deve ser o `Date.now()` real do momento** — obtenha rodando `node -e "console.log(Date.now())"` e cole o número:

```json
{
  "idx": 92,
  "version": "7",
  "when": <COLE_O_Date.now()_REAL_AQUI>,
  "tag": "0092_scripts",
  "breakpoints": true
}
```

- [ ] **Step 5: Aplicar a migration no banco de teste e checar tipos**

Run: `DATABASE_URL="$DATABASE_URL_TEST" npx tsx src/db/migrate.ts && npx tsc --noEmit`
Expected: migration aplica sem erro; `tsc` sem erros novos.
(Se `DATABASE_URL_TEST` não estiver no shell, carregue de `.env.test`.)

- [ ] **Step 6: Commit**

```bash
git add src/db/schema/scripts.ts src/db/schema/index.ts migrations/0092_scripts.sql migrations/meta/_journal.json
git commit -m "feat(scripts): tabela scripts + migration"
```

---

### Task 3: Service `src/services/scripts.ts` (CRUD + slug único)

**Files:**
- Create: `src/services/scripts.ts`
- Test: `src/services/scripts.test.ts`

**Interfaces:**
- Consumes: `slugify` de `@/domain/scripts`; `scripts`/`Script` de `@/db/schema`; `DB` de `@/db/client`.
- Produces:
  - `type ScriptInput = { title: string; shortDescription: string; description: string; imageUrl: string; downloadUrl: string; active?: boolean }`
  - `listAllScripts(db: DB): Promise<Script[]>` — todos, `createdAt` desc.
  - `listActiveScripts(db: DB): Promise<Script[]>` — só `active`, `createdAt` desc.
  - `getActiveScriptBySlug(db: DB, slug: string): Promise<Script | null>`
  - `createScript(db: DB, input: ScriptInput): Promise<Script>` — gera slug único.
  - `updateScript(db: DB, id: string, input: ScriptInput): Promise<Script | null>` — re-sluga (único, ignorando o próprio id), `updatedAt = now`.
  - `deleteScript(db: DB, id: string): Promise<boolean>`

- [ ] **Step 1: Write the failing test**

```ts
// src/services/scripts.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import {
  createScript, updateScript, deleteScript,
  listAllScripts, listActiveScripts, getActiveScriptBySlug,
} from './scripts';

const base = {
  title: 'Bot de Cobrança',
  shortDescription: 'Cobra clientes automático',
  description: 'Descrição completa do bot.',
  imageUrl: 'https://img/x.png',
  downloadUrl: 'https://drive/x.zip',
};

describe('services/scripts', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria com slug derivado do título', async () => {
    const s = await createScript(testDb, base);
    expect(s.slug).toBe('bot-de-cobranca');
    expect(s.active).toBe(true);
  });

  it('gera slug único quando o título repete', async () => {
    const a = await createScript(testDb, base);
    const b = await createScript(testDb, base);
    expect(a.slug).toBe('bot-de-cobranca');
    expect(b.slug).toBe('bot-de-cobranca-2');
  });

  it('listActiveScripts esconde inativos; listAllScripts mostra todos', async () => {
    await createScript(testDb, base);
    const inativo = await createScript(testDb, { ...base, title: 'Outro' });
    await updateScript(testDb, inativo.id, { ...base, title: 'Outro', active: false });
    expect((await listActiveScripts(testDb)).length).toBe(1);
    expect((await listAllScripts(testDb)).length).toBe(2);
  });

  it('getActiveScriptBySlug retorna null pra inativo/inexistente', async () => {
    const s = await createScript(testDb, base);
    await updateScript(testDb, s.id, { ...base, active: false });
    expect(await getActiveScriptBySlug(testDb, s.slug)).toBeNull();
    expect(await getActiveScriptBySlug(testDb, 'nao-existe')).toBeNull();
  });

  it('update re-sluga ao mudar título (sem colidir consigo mesmo)', async () => {
    const s = await createScript(testDb, base);
    const upd = await updateScript(testDb, s.id, { ...base, title: 'Novo Nome' });
    expect(upd?.slug).toBe('novo-nome');
  });

  it('delete remove', async () => {
    const s = await createScript(testDb, base);
    expect(await deleteScript(testDb, s.id)).toBe(true);
    expect(await listAllScripts(testDb)).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/services/scripts.test.ts`
Expected: FAIL — módulo `./scripts` não existe.

- [ ] **Step 3: Write minimal implementation**

```ts
// src/services/scripts.ts
import { eq, desc, and } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { scripts, type Script } from '@/db/schema';
import { slugify } from '@/domain/scripts';

export type ScriptInput = {
  title: string;
  shortDescription: string;
  description: string;
  imageUrl: string;
  downloadUrl: string;
  active?: boolean;
};

/** Gera um slug único a partir do título, sufixando -2, -3... em caso de colisão.
 *  excludeId permite reusar o próprio slug ao editar. */
async function uniqueSlug(db: DB, title: string, excludeId?: string): Promise<string> {
  const base = slugify(title);
  let candidate = base;
  let n = 1;
  // Loop pequeno: na prática raríssimo passar de 1-2 iterações.
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const rows = await db.select({ id: scripts.id }).from(scripts).where(eq(scripts.slug, candidate));
    const taken = rows.some((r) => r.id !== excludeId);
    if (!taken) return candidate;
    n += 1;
    candidate = `${base}-${n}`;
  }
}

export async function listAllScripts(db: DB): Promise<Script[]> {
  return db.select().from(scripts).orderBy(desc(scripts.createdAt));
}

export async function listActiveScripts(db: DB): Promise<Script[]> {
  return db.select().from(scripts).where(eq(scripts.active, true)).orderBy(desc(scripts.createdAt));
}

export async function getActiveScriptBySlug(db: DB, slug: string): Promise<Script | null> {
  const [row] = await db.select().from(scripts).where(and(eq(scripts.slug, slug), eq(scripts.active, true)));
  return row ?? null;
}

export async function createScript(db: DB, input: ScriptInput): Promise<Script> {
  const slug = await uniqueSlug(db, input.title);
  const [row] = await db.insert(scripts).values({
    slug,
    title: input.title,
    shortDescription: input.shortDescription,
    description: input.description,
    imageUrl: input.imageUrl,
    downloadUrl: input.downloadUrl,
    active: input.active ?? true,
  }).returning();
  return row;
}

export async function updateScript(db: DB, id: string, input: ScriptInput): Promise<Script | null> {
  const slug = await uniqueSlug(db, input.title, id);
  const [row] = await db.update(scripts).set({
    slug,
    title: input.title,
    shortDescription: input.shortDescription,
    description: input.description,
    imageUrl: input.imageUrl,
    downloadUrl: input.downloadUrl,
    active: input.active ?? true,
    updatedAt: new Date(),
  }).where(eq(scripts.id, id)).returning();
  return row ?? null;
}

export async function deleteScript(db: DB, id: string): Promise<boolean> {
  const rows = await db.delete(scripts).where(eq(scripts.id, id)).returning({ id: scripts.id });
  return rows.length > 0;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/services/scripts.test.ts`
Expected: PASS (6 testes).

- [ ] **Step 5: Checar tipos e commitar**

```bash
npx tsc --noEmit
git add src/services/scripts.ts src/services/scripts.test.ts
git commit -m "feat(scripts): service CRUD com slug único + testes"
```

---

### Task 4: Server functions (público + admin)

**Files:**
- Create: `src/lib/api/scripts.functions.ts` (público)
- Create: `src/lib/api/admin-scripts.functions.ts` (admin)

**Interfaces:**
- Consumes: service de `@/services/scripts`; `adminMiddleware` de `@/lib/api/admin.functions`; `adminAudit` de `@/services/admin/access`; `getDb` de `@/lib/server/db.server`.
- Produces (público):
  - `getPublicScriptsFn(): Promise<Script[]>`
  - `getScriptBySlugFn({ data: { slug } }): Promise<Script | null>`
- Produces (admin):
  - `listScriptsFn(): Promise<Script[]>`
  - `createScriptFn({ data: ScriptInput }): Promise<Script>`
  - `updateScriptFn({ data: { id } & ScriptInput }): Promise<Script | null>`
  - `deleteScriptFn({ data: { id } }): Promise<{ ok: true }>`

- [ ] **Step 1: Server fns públicas**

```ts
// src/lib/api/scripts.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const getPublicScriptsFn = createServerFn({ method: 'GET' }).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { listActiveScripts } = await import('@/services/scripts');
  return listActiveScripts(getDb());
});

export const getScriptBySlugFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({ slug: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getActiveScriptBySlug } = await import('@/services/scripts');
    return getActiveScriptBySlug(getDb(), data.slug);
  });
```

- [ ] **Step 2: Server fns admin (com validação, middleware e audit)**

```ts
// src/lib/api/admin-scripts.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const scriptInputSchema = z.object({
  title: z.string().min(1).max(140),
  shortDescription: z.string().min(1).max(200),
  description: z.string().min(1),
  imageUrl: z.string().url(),
  downloadUrl: z.string().url(),
  active: z.boolean().optional(),
});

export const listScriptsFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listAllScripts } = await import('@/services/scripts');
    return listAllScripts(getDb());
  });

export const createScriptFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(scriptInputSchema)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { createScript } = await import('@/services/scripts');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    const script = await createScript(db, data);
    await adminAudit(db, {
      actorUserId: context.adminUserId, action: 'admin.script.create',
      resource: script.id, ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return script;
  });

export const updateScriptFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(scriptInputSchema.extend({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { updateScript } = await import('@/services/scripts');
    const { adminAudit } = await import('@/services/admin/access');
    const { id, ...input } = data;
    const db = getDb();
    const script = await updateScript(db, id, input);
    await adminAudit(db, {
      actorUserId: context.adminUserId, action: 'admin.script.update',
      resource: id, ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return script;
  });

export const deleteScriptFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { deleteScript } = await import('@/services/scripts');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await deleteScript(db, data.id);
    await adminAudit(db, {
      actorUserId: context.adminUserId, action: 'admin.script.delete',
      resource: data.id, ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return { ok: true as const };
  });
```

- [ ] **Step 3: Checar tipos e commitar**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

```bash
git add src/lib/api/scripts.functions.ts src/lib/api/admin-scripts.functions.ts
git commit -m "feat(scripts): server fns público + admin (CRUD com audit)"
```

---

### Task 5: Rotas públicas `/scripts` e `/scripts/$slug`

**Files:**
- Create: `src/routes/scripts.index.tsx` (grid em `/scripts`)
- Create: `src/routes/scripts.$slug.tsx` (detalhe)

**Interfaces:**
- Consumes: `getPublicScriptsFn`, `getScriptBySlugFn` de `@/lib/api/scripts.functions`.

- [ ] **Step 1: Grid público (`/scripts`)**

```tsx
// src/routes/scripts.index.tsx
import { createFileRoute, Link } from '@tanstack/react-router';
import { getPublicScriptsFn } from '@/lib/api/scripts.functions';

export const Route = createFileRoute('/scripts/')({
  loader: () => getPublicScriptsFn(),
  component: ScriptsIndex,
});

function ScriptsIndex() {
  const scripts = Route.useLoaderData();
  return (
    <div className="min-h-screen bg-[#050505] text-white">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <header className="mb-12">
          <h1 className="text-4xl font-bold tracking-tight">
            Scripts <span className="text-[#FF6A00]">LaranjaPay</span>
          </h1>
          <p className="mt-3 text-white/60">Baixe os scripts e automações prontos da LaranjaPay.</p>
        </header>

        {scripts.length === 0 ? (
          <p className="text-white/50">Nenhum script disponível no momento.</p>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {scripts.map((s) => (
              <Link
                key={s.id}
                to="/scripts/$slug"
                params={{ slug: s.slug }}
                className="group overflow-hidden rounded-2xl border border-white/[0.08] bg-black/40 backdrop-blur-xl transition hover:border-[#FF6A00]/40"
              >
                <div className="aspect-video overflow-hidden bg-white/[0.03]">
                  <img src={s.imageUrl} alt={s.title} className="h-full w-full object-cover transition group-hover:scale-105" />
                </div>
                <div className="p-5">
                  <h2 className="text-lg font-semibold">{s.title}</h2>
                  <p className="mt-2 line-clamp-2 text-sm text-white/60">{s.shortDescription}</p>
                  <span className="mt-4 inline-block text-sm font-medium text-[#FF6A00]">Ver detalhes →</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Detalhe (`/scripts/$slug`) com notFound**

```tsx
// src/routes/scripts.$slug.tsx
import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { getScriptBySlugFn } from '@/lib/api/scripts.functions';

export const Route = createFileRoute('/scripts/$slug')({
  loader: async ({ params }) => {
    const script = await getScriptBySlugFn({ data: { slug: params.slug } });
    if (!script) throw notFound();
    return script;
  },
  component: ScriptDetail,
});

function ScriptDetail() {
  const s = Route.useLoaderData();
  return (
    <div className="min-h-screen bg-[#050505] text-white">
      <div className="mx-auto max-w-3xl px-6 py-16">
        <Link to="/scripts" className="text-sm text-white/50 hover:text-white">← Voltar</Link>
        <div className="mt-6 overflow-hidden rounded-3xl border border-white/[0.08] bg-black/40">
          <div className="aspect-video overflow-hidden bg-white/[0.03]">
            <img src={s.imageUrl} alt={s.title} className="h-full w-full object-cover" />
          </div>
          <div className="p-8">
            <h1 className="text-3xl font-bold tracking-tight">{s.title}</h1>
            <p className="mt-4 whitespace-pre-wrap leading-relaxed text-white/70">{s.description}</p>
            <a
              href={s.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#FF6A00] px-6 py-3 font-semibold text-black transition hover:brightness-110"
            >
              Baixar script
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Gerar a route tree, checar tipos e build**

Run: `npx tsc --noEmit && pnpm run build`
Expected: `routeTree.gen.ts` inclui `/scripts/` e `/scripts/$slug`; build sem erro novo.
(Se o dev server estiver rodando, a route tree é gerada automaticamente; senão o build a gera.)

- [ ] **Step 4: Commit**

```bash
git add src/routes/scripts.index.tsx src/routes/scripts.\$slug.tsx src/routeTree.gen.ts
git commit -m "feat(scripts): rotas públicas /scripts e /scripts/:slug"
```

---

### Task 6: Tela admin `admin.scripts.tsx` (lista + form + upload)

**Files:**
- Create: `src/routes/admin.scripts.tsx`

**Interfaces:**
- Consumes: `listScriptsFn`, `createScriptFn`, `updateScriptFn`, `deleteScriptFn` de `@/lib/api/admin-scripts.functions`; `uploadImgbbAssetFn` de `@/lib/api/link-asset.functions`; `toast` de `sonner`.

- [ ] **Step 1: Escrever a tela admin (lista + formulário)**

```tsx
// src/routes/admin.scripts.tsx
import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Trash2, Upload } from 'lucide-react';
import { listScriptsFn, createScriptFn, updateScriptFn, deleteScriptFn } from '@/lib/api/admin-scripts.functions';
import { uploadImgbbAssetFn } from '@/lib/api/link-asset.functions';

export const Route = createFileRoute('/admin/scripts')({ component: AdminScripts });

type FormState = {
  id: string | null;
  title: string;
  shortDescription: string;
  description: string;
  imageUrl: string;
  downloadUrl: string;
  active: boolean;
};

const EMPTY: FormState = {
  id: null, title: '', shortDescription: '', description: '', imageUrl: '', downloadUrl: '', active: true,
};

function AdminScripts() {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [uploading, setUploading] = useState(false);

  const { data: scripts = [] } = useQuery({ queryKey: ['admin-scripts'], queryFn: () => listScriptsFn() });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['admin-scripts'] });

  const saveMut = useMutation({
    mutationFn: async (f: FormState) => {
      const payload = {
        title: f.title, shortDescription: f.shortDescription, description: f.description,
        imageUrl: f.imageUrl, downloadUrl: f.downloadUrl, active: f.active,
      };
      return f.id
        ? updateScriptFn({ data: { id: f.id, ...payload } })
        : createScriptFn({ data: payload });
    },
    onSuccess: () => { toast.success('Script salvo'); setForm(EMPTY); invalidate(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Erro ao salvar'),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => deleteScriptFn({ data: { id } }),
    onSuccess: () => { toast.success('Script excluído'); invalidate(); },
    onError: () => toast.error('Erro ao excluir'),
  });

  async function onPickImage(file: File) {
    setUploading(true);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
        r.onerror = () => reject(new Error('falha ao ler arquivo'));
        r.readAsDataURL(file);
      });
      const { url } = await uploadImgbbAssetFn({ data: { dataBase64 } });
      setForm((f) => ({ ...f, imageUrl: url }));
      toast.success('Imagem enviada');
    } catch {
      toast.error('Falha no upload da imagem');
    } finally {
      setUploading(false);
    }
  }

  const canSave = form.title && form.shortDescription && form.description && form.imageUrl && form.downloadUrl;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Scripts</h1>

      {/* Formulário */}
      <div className="mb-8 rounded-2xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        <h2 className="mb-4 text-sm font-mono uppercase tracking-[0.14em] text-white/40">
          {form.id ? 'Editar script' : 'Novo script'}
        </h2>
        <div className="grid gap-4">
          <input className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-white" placeholder="Título"
            value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-white" placeholder="Descrição curta (card)"
            value={form.shortDescription} maxLength={200} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} />
          <textarea className="min-h-[120px] rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-white" placeholder="Descrição completa"
            value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <input className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-white" placeholder="Link de download (URL)"
            value={form.downloadUrl} onChange={(e) => setForm({ ...form, downloadUrl: e.target.value })} />

          <div className="flex items-center gap-4">
            {form.imageUrl && <img src={form.imageUrl} alt="" className="h-16 w-16 rounded-lg object-cover" />}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-white/70 hover:bg-white/5">
              <Upload className="h-4 w-4" /> {uploading ? 'Enviando...' : 'Imagem'}
              <input type="file" accept="image/*" className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) onPickImage(f); }} />
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm text-white/70">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Ativo (aparece na landing)
          </label>

          <div className="flex gap-3">
            <button disabled={!canSave || saveMut.isPending}
              onClick={() => saveMut.mutate(form)}
              className="rounded-xl bg-[#FF6A00] px-5 py-2 font-semibold text-black disabled:opacity-40">
              {form.id ? 'Salvar' : 'Cadastrar'}
            </button>
            {form.id && <button onClick={() => setForm(EMPTY)} className="rounded-xl border border-white/10 px-5 py-2 text-white/70">Cancelar</button>}
          </div>
        </div>
      </div>

      {/* Lista */}
      <div className="grid gap-3">
        {scripts.map((s) => (
          <div key={s.id} className="flex items-center gap-4 rounded-xl border border-white/[0.08] bg-black/40 p-4">
            <img src={s.imageUrl} alt="" className="h-14 w-14 rounded-lg object-cover" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-medium">{s.title}</span>
                {!s.active && <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-white/50">inativo</span>}
              </div>
              <p className="truncate text-sm text-white/50">{s.shortDescription}</p>
            </div>
            <button className="text-sm text-white/60 hover:text-white"
              onClick={() => setForm({
                id: s.id, title: s.title, shortDescription: s.shortDescription, description: s.description,
                imageUrl: s.imageUrl, downloadUrl: s.downloadUrl, active: s.active,
              })}>
              Editar
            </button>
            <button className="text-red-400 hover:text-red-300"
              onClick={() => { if (confirm('Excluir este script?')) delMut.mutate(s.id); }}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Checar tipos, build e commit**

Run: `npx tsc --noEmit && pnpm run build`
Expected: sem erro novo; `/admin/scripts` na route tree.

```bash
git add src/routes/admin.scripts.tsx src/routeTree.gen.ts
git commit -m "feat(scripts): tela admin de CRUD de scripts"
```

---

### Task 7: Links de navegação (admin + app + landing)

**Files:**
- Modify: `src/components/admin/AdminShell.tsx` (adicionar item de nav)
- Modify: `src/painel/components/PainelShell.tsx` (adicionar NavItem)
- Modify: `src/landing/sections/Navbar.tsx` (adicionar link "Scripts")

**Interfaces:**
- Consumes: nada novo — só referencia a rota `/scripts` e `/admin/scripts`.

- [ ] **Step 1: Item no menu admin**

Em `src/components/admin/AdminShell.tsx`, no array de nav (perto de `{ to: '/admin/vendedores-destaque', ... }`), adicionar — importar `Download` de `lucide-react` no topo se ainda não estiver:

```tsx
{ to: '/admin/scripts', label: 'Scripts', icon: Download, enabled: true },
```

- [ ] **Step 2: Item no menu lateral do app**

Em `src/painel/components/PainelShell.tsx`, adicionar ao array de navegação (perto de `{ label: 'Link de pagamento', ... }`) — importar `Download` de `lucide-react` no topo se necessário:

```tsx
{ label: 'Scripts', icon: Download, to: '/scripts' },
```

- [ ] **Step 3: Link na navbar da landing**

Abrir `src/landing/sections/Navbar.tsx`, localizar a lista de links de navegação existente e adicionar um link pra `/scripts` seguindo o MESMO componente/classe dos links vizinhos. Exemplo (adaptar ao markup real do arquivo — se os links usam `<a href>`, usar `<a href="/scripts">Scripts</a>`; se usam `<Link to>`, usar `<Link to="/scripts">Scripts</Link>`):

```tsx
<a href="/scripts" className="<MESMAS_CLASSES_DOS_LINKS_VIZINHOS>">Scripts</a>
```

Ler os links irmãos no arquivo antes de escrever, pra casar o padrão (classe e componente) exatamente.

- [ ] **Step 4: Checar tipos, build e commit**

Run: `npx tsc --noEmit && pnpm run build`
Expected: sem erro novo.

```bash
git add src/components/admin/AdminShell.tsx src/painel/components/PainelShell.tsx src/landing/sections/Navbar.tsx
git commit -m "feat(scripts): links de navegação (admin, app, landing)"
```

---

## Notas de deploy (pós-implementação)

- Rodar a migration `0092_scripts.sql` **manualmente contra o RDS de produção** antes/depois do deploy (Vercel não roda migrations): `DATABASE_URL="<prod>" npx tsx src/db/migrate.ts`. Sem isso, toda query em `scripts` dá 500.
- Garantir que a credencial `imgbb` `API_KEY` está configurada em prod (a mesma já usada pelo upload de imagem do checkout) — senão o upload de imagem no admin falha com `IMGBB_NOT_CONFIGURED`.
- Deploy pela CLI da raiz do projeto (`npx vercel deploy --prod --yes`), confirmando `pwd` + `git branch --show-current`.
