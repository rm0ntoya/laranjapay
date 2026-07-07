# Top 5 Vendedores — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Card "Top 5 Vendedores" no dashboard (`/app`), alimentado por um ranking 100% administrado manualmente pelo admin (nome de exibição, foto opcional, valor faturado base, média diária opcional que se acumula automaticamente ao longo dos dias).

**Architecture:** Uma tabela nova (`vendedores_destaque`) guarda até 5 registros manuais (não ligados a `users` reais). O valor exibido em qualquer leitura é sempre `valorBaseCents + diasPassados(lastUpdatedAt) * mediaDiariaCents` — calculado on-the-fly na query, sem cron/job algum. CRUD admin novo em `/admin/vendedores-destaque` (server functions com `adminMiddleware`), reaproveitando o mecanismo de upload de imagem já existente (`link_assets` / `/api/link-asset/:id`). Exibição: card novo em `app.index.tsx`, escondido se não houver nenhum vendedor cadastrado.

**Tech Stack:** TanStack Start (React) + Drizzle ORM + Postgres (Neon), Zod, `formatBRL` de `@/lib/mock-data`, ícones `lucide-react`.

## Global Constraints

- Migration escrita à mão em `migrations/00NN_nome.sql` + entrada manual em `migrations/meta/_journal.json` — `drizzle-kit generate` não funciona headless neste projeto (requer TTY interativo). Próximo número de migration livre: **0059**.
- Server functions admin usam o middleware `adminMiddleware` de `src/lib/api/admin.functions.ts` (já valida `assertAdmin`) — mesmo padrão de `src/lib/api/admin-notificacao-teste.functions.ts` e `src/lib/api/admin-affiliates.functions.ts`.
- Upload de imagem reaproveita o mecanismo já existente: `uploadAssetFn` (`src/lib/api/link-asset.functions.ts`, `authMiddleware`) grava em `link_assets` (schema `src/db/schema/link-assets.ts`: `id uuid`, `userId uuid not null references users.id`, `mime text`, `sizeBytes int`, `data bytea`) e serve via `GET /api/link-asset/:id` (`src/routes/api/link-asset.$id.ts`). **Não criar nenhum mecanismo de storage novo.** Como o "vendedor" cadastrado pelo admin não é necessariamente um `users.id` real do sistema, o asset é salvo com `userId = context.adminUserId` (o admin logado é o "dono" técnico do arquivo perante a FK — decisão documentada aqui, não é um bug).
- Formatação de moeda: `formatBRL` de `@/lib/mock-data` (mesma função usada em todo `app.index.tsx`).
- Estilo visual do card novo: `rounded-2xl border border-border bg-card p-4`, mesmo padrão dos outros cards de `src/routes/app.index.tsx` (ver card "Atividade recente" como referência mais próxima).
- Testes de service/adapter: Postgres de teste via `ensureMigrated`/`truncateAll`/`testDb` (`src/test/db.ts`) e `createUser` (`src/test/factories.ts`) — mesmo padrão do resto do projeto. Server functions (`createServerFn`) **não são testáveis diretamente** fora do transform do TanStack Start — teste a lógica via a função de serviço subjacente, não via a server function.
- **Decisão de escopo (YAGNI):** "reordenar manualmente" do pedido original é resolvido como **ordenação automática por valor total decrescente, sem campo de posição manual** — com só 5 registros no máximo e o valor sendo a única coisa que muda o ranking, um campo de posição manual seria complexidade sem uso real (o admin já controla o ranking indiretamente ajustando valor base/média). Tie-break (empate exato de valor) usa `createdAt` ascendente (quem foi cadastrado primeiro aparece primeiro) — determinístico, sem UI extra.
- **Decisão de escopo (YAGNI):** o card só aparece no dashboard quando existe pelo menos 1 vendedor cadastrado (`enabled = true`); com 0 cadastrados, a query retorna array vazio e o componente não renderiza nada (sem `EmptyState`, sem placeholder — não é um card que todo usuário precisa ver vazio).
- **Decisão de escopo (YAGNI):** sem soft-delete, sem histórico de edições, sem sistema de aprovação — CRUD direto (criar/editar/remover), reaproveitando o padrão de `src/services/admin/usuarios.ts`.
- Máximo de 5 vendedores cadastrados simultaneamente — o `criarVendedorDestaqueFn` rejeita a 6ª criação com erro de negócio (`DomainError`), forçando o admin a remover um antes de adicionar outro.

---

### Task 1: Schema + migration + service `vendedor-destaque`

**Files:**
- Create: `src/db/schema/vendedores-destaque.ts`
- Modify: `src/db/schema/index.ts` (adicionar export)
- Create: `migrations/0059_vendedores_destaque.sql`
- Modify: `migrations/meta/_journal.json` (adicionar entry, seguir o padrão exato das entries anteriores)
- Create: `src/services/vendedor-destaque.ts`
- Test: `src/services/vendedor-destaque.test.ts`

**Interfaces:**
- Produces:
  - `vendedoresDestaque` (tabela Drizzle) com colunas: `id uuid pk default gen_random_uuid()`, `nomeExibicao text not null`, `usernameExibicao text not null`, `avatarAssetId uuid` (nullable, sem FK — pode apontar pra um `link_assets.id` mas não é obrigatório referenciar, já que o registro pode ser removido de `link_assets` independentemente; se preferir integridade referencial, adicione `references(() => linkAssets.id)` — **use sem FK** para manter o schema desacoplado e simples, documentado aqui), `valorBaseCents bigint not null`, `mediaDiariaCents bigint not null default 0`, `lastUpdatedAt timestamptz not null default now()`, `createdAt timestamptz not null default now()`.
  - `type VendedorDestaque = typeof vendedoresDestaque.$inferSelect`
  - `export interface VendedorDestaqueInput { nomeExibicao: string; usernameExibicao: string; avatarAssetId?: string | null; valorBaseCents: number; mediaDiariaCents?: number }`
  - `export async function criarVendedorDestaque(db: DB, input: VendedorDestaqueInput): Promise<VendedorDestaque>` — lança `DomainError('Máximo de 5 vendedores em destaque', 'LIMIT_REACHED')` se já existirem 5 linhas.
  - `export async function editarVendedorDestaque(db: DB, id: string, input: Partial<VendedorDestaqueInput>): Promise<VendedorDestaque>` — ao editar `valorBaseCents` ou `mediaDiariaCents`, **projeta o acumulado atual pro novo `valorBaseCents` e reseta `lastUpdatedAt` para `now()`** (ver função `projetarValorAtualCents` abaixo — evita duplicar acúmulo já contabilizado). Lança `DomainError('Vendedor não encontrado', 'NOT_FOUND')` se `id` não existir.
  - `export async function removerVendedorDestaque(db: DB, id: string): Promise<void>`
  - `export function projetarValorAtualCents(vendedor: Pick<VendedorDestaque, 'valorBaseCents' | 'mediaDiariaCents' | 'lastUpdatedAt'>, agora: Date = new Date()): number` — função **pura**, sem I/O: `const diasPassados = Math.max(0, Math.floor((agora.getTime() - vendedor.lastUpdatedAt.getTime()) / 86_400_000)); return vendedor.valorBaseCents + diasPassados * vendedor.mediaDiariaCents;`
  - `export async function listarVendedoresDestaqueRanking(db: DB, agora: Date = new Date()): Promise<Array<VendedorDestaque & { valorAtualCents: number }>>` — busca todas as linhas, calcula `valorAtualCents` via `projetarValorAtualCents` pra cada uma, ordena por `valorAtualCents` desc e, em empate, por `createdAt` asc.

- [ ] **Step 1: Escrever schema**

```ts
// src/db/schema/vendedores-destaque.ts
import { pgTable, uuid, text, bigint, timestamp } from 'drizzle-orm/pg-core';

export const vendedoresDestaque = pgTable('vendedores_destaque', {
  id: uuid('id').defaultRandom().primaryKey(),
  nomeExibicao: text('nome_exibicao').notNull(),
  usernameExibicao: text('username_exibicao').notNull(),
  avatarAssetId: uuid('avatar_asset_id'),
  valorBaseCents: bigint('valor_base_cents', { mode: 'number' }).notNull(),
  mediaDiariaCents: bigint('media_diaria_cents', { mode: 'number' }).notNull().default(0),
  lastUpdatedAt: timestamp('last_updated_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type VendedorDestaque = typeof vendedoresDestaque.$inferSelect;
```

Adicione `export * from './vendedores-destaque';` em `src/db/schema/index.ts` (siga o padrão das outras linhas de export já existentes nesse arquivo).

- [ ] **Step 2: Migration à mão**

```sql
-- migrations/0059_vendedores_destaque.sql
CREATE TABLE IF NOT EXISTS "vendedores_destaque" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "nome_exibicao" text NOT NULL,
  "username_exibicao" text NOT NULL,
  "avatar_asset_id" uuid,
  "valor_base_cents" bigint NOT NULL,
  "media_diaria_cents" bigint NOT NULL DEFAULT 0,
  "last_updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
```

Adicione em `migrations/meta/_journal.json`, no array `entries`, seguindo exatamente o formato das entries anteriores (copie o objeto da última entry — `idx: 57, tag: "0058_web_push_subscriptions"` — e crie a próxima com `idx: 58`, `tag: "0059_vendedores_destaque"`, `when` um timestamp maior que o anterior, `version` e `breakpoints` iguais aos das entries vizinhas).

- [ ] **Step 3: Escrever os testes de `projetarValorAtualCents` (função pura, sem banco)**

```ts
// src/services/vendedor-destaque.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import {
  criarVendedorDestaque,
  editarVendedorDestaque,
  removerVendedorDestaque,
  projetarValorAtualCents,
  listarVendedoresDestaqueRanking,
} from '@/services/vendedor-destaque';

describe('projetarValorAtualCents', () => {
  it('sem media diaria, retorna sempre o valor base', () => {
    const v = { valorBaseCents: 20_000_000, mediaDiariaCents: 0, lastUpdatedAt: new Date('2026-01-01') };
    expect(projetarValorAtualCents(v, new Date('2026-01-10'))).toBe(20_000_000);
  });

  it('com media diaria, soma um dia inteiro por dia passado (arredondado pra baixo)', () => {
    const v = { valorBaseCents: 20_000_000, mediaDiariaCents: 150_000, lastUpdatedAt: new Date('2026-01-01T10:00:00Z') };
    // 2 dias e meio depois -> só 2 dias inteiros contam
    const agora = new Date('2026-01-03T22:00:00Z');
    expect(projetarValorAtualCents(v, agora)).toBe(20_000_000 + 2 * 150_000);
  });

  it('nunca retorna valor menor que o base (data no passado/agora igual a lastUpdatedAt)', () => {
    const v = { valorBaseCents: 5_000, mediaDiariaCents: 100, lastUpdatedAt: new Date('2026-01-05') };
    expect(projetarValorAtualCents(v, new Date('2026-01-05'))).toBe(5_000);
  });
});

describe('vendedor-destaque service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria, edita e remove um vendedor', async () => {
    const v = await criarVendedorDestaque(testDb, {
      nomeExibicao: 'Vendedor 1', usernameExibicao: '@vendedor1', valorBaseCents: 20_000_000, mediaDiariaCents: 150_000,
    });
    expect(v.id).toBeTruthy();

    const editado = await editarVendedorDestaque(testDb, v.id, { nomeExibicao: 'Vendedor Um' });
    expect(editado.nomeExibicao).toBe('Vendedor Um');

    await removerVendedorDestaque(testDb, v.id);
    const ranking = await listarVendedoresDestaqueRanking(testDb);
    expect(ranking).toHaveLength(0);
  });

  it('rejeita o 6o vendedor', async () => {
    for (let i = 0; i < 5; i++) {
      await criarVendedorDestaque(testDb, { nomeExibicao: `V${i}`, usernameExibicao: `@v${i}`, valorBaseCents: 1000 });
    }
    await expect(
      criarVendedorDestaque(testDb, { nomeExibicao: 'V6', usernameExibicao: '@v6', valorBaseCents: 1000 }),
    ).rejects.toThrow('Máximo de 5 vendedores em destaque');
  });

  it('editar valorBaseCents/mediaDiariaCents projeta o acumulado e reseta lastUpdatedAt', async () => {
    const criado = await criarVendedorDestaque(testDb, {
      nomeExibicao: 'V', usernameExibicao: '@v', valorBaseCents: 1000, mediaDiariaCents: 100,
    });
    // força lastUpdatedAt 3 dias atrás direto no banco pra simular acumulo
    await testDb.execute(`update vendedores_destaque set last_updated_at = now() - interval '3 days' where id = '${criado.id}'`);

    const editado = await editarVendedorDestaque(testDb, criado.id, { mediaDiariaCents: 200 });
    // valor projetado antes de editar: 1000 + 3*100 = 1300 -> vira o novo valorBaseCents
    expect(editado.valorBaseCents).toBe(1300);
    expect(editado.mediaDiariaCents).toBe(200);
    // lastUpdatedAt resetado pra agora -> valor atual projetado deve ser igual ao base (sem dias passados)
    expect(projetarValorAtualCents(editado, new Date())).toBe(1300);
  });

  it('listarVendedoresDestaqueRanking ordena por valor atual desc, empate por createdAt asc', async () => {
    const a = await criarVendedorDestaque(testDb, { nomeExibicao: 'A', usernameExibicao: '@a', valorBaseCents: 1000 });
    await new Promise((r) => setTimeout(r, 5));
    const b = await criarVendedorDestaque(testDb, { nomeExibicao: 'B', usernameExibicao: '@b', valorBaseCents: 2000 });
    const c = await criarVendedorDestaque(testDb, { nomeExibicao: 'C', usernameExibicao: '@c', valorBaseCents: 1000 });

    const ranking = await listarVendedoresDestaqueRanking(testDb);
    expect(ranking.map((v) => v.id)).toEqual([b.id, a.id, c.id]);
  });
});
```

- [ ] **Step 4: Rodar os testes pra confirmar que falham (funções ainda não existem)**

Run: `./node_modules/.bin/vitest run src/services/vendedor-destaque.test.ts`
Expected: FAIL com "Cannot find module '@/services/vendedor-destaque'" ou similar.

- [ ] **Step 5: Implementar o service**

```ts
// src/services/vendedor-destaque.ts
import { eq, asc } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { vendedoresDestaque, type VendedorDestaque } from '@/db/schema';
import { DomainError } from '@/lib/errors';

const LIMITE_VENDEDORES = 5;
const DIA_MS = 86_400_000;

export interface VendedorDestaqueInput {
  nomeExibicao: string;
  usernameExibicao: string;
  avatarAssetId?: string | null;
  valorBaseCents: number;
  mediaDiariaCents?: number;
}

export function projetarValorAtualCents(
  vendedor: Pick<VendedorDestaque, 'valorBaseCents' | 'mediaDiariaCents' | 'lastUpdatedAt'>,
  agora: Date = new Date(),
): number {
  const diasPassados = Math.max(0, Math.floor((agora.getTime() - vendedor.lastUpdatedAt.getTime()) / DIA_MS));
  return vendedor.valorBaseCents + diasPassados * vendedor.mediaDiariaCents;
}

export async function criarVendedorDestaque(db: DB, input: VendedorDestaqueInput): Promise<VendedorDestaque> {
  const existentes = await db.select({ id: vendedoresDestaque.id }).from(vendedoresDestaque);
  if (existentes.length >= LIMITE_VENDEDORES) {
    throw new DomainError('Máximo de 5 vendedores em destaque', 'LIMIT_REACHED');
  }
  const [row] = await db.insert(vendedoresDestaque).values({
    nomeExibicao: input.nomeExibicao,
    usernameExibicao: input.usernameExibicao,
    avatarAssetId: input.avatarAssetId ?? null,
    valorBaseCents: input.valorBaseCents,
    mediaDiariaCents: input.mediaDiariaCents ?? 0,
  }).returning();
  return row;
}

export async function editarVendedorDestaque(
  db: DB,
  id: string,
  input: Partial<VendedorDestaqueInput>,
): Promise<VendedorDestaque> {
  const [atual] = await db.select().from(vendedoresDestaque).where(eq(vendedoresDestaque.id, id));
  if (!atual) throw new DomainError('Vendedor não encontrado', 'NOT_FOUND');

  const mudaValor = input.valorBaseCents !== undefined || input.mediaDiariaCents !== undefined;
  const valorProjetado = projetarValorAtualCents(atual);

  const set: Partial<typeof vendedoresDestaque.$inferInsert> = {};
  if (input.nomeExibicao !== undefined) set.nomeExibicao = input.nomeExibicao;
  if (input.usernameExibicao !== undefined) set.usernameExibicao = input.usernameExibicao;
  if (input.avatarAssetId !== undefined) set.avatarAssetId = input.avatarAssetId;
  if (mudaValor) {
    set.valorBaseCents = input.valorBaseCents ?? valorProjetado;
    if (input.valorBaseCents === undefined) set.valorBaseCents = valorProjetado;
    set.mediaDiariaCents = input.mediaDiariaCents ?? atual.mediaDiariaCents;
    set.lastUpdatedAt = new Date();
  }

  const [row] = await db.update(vendedoresDestaque).set(set).where(eq(vendedoresDestaque.id, id)).returning();
  return row;
}

export async function removerVendedorDestaque(db: DB, id: string): Promise<void> {
  await db.delete(vendedoresDestaque).where(eq(vendedoresDestaque.id, id));
}

export async function listarVendedoresDestaqueRanking(
  db: DB,
  agora: Date = new Date(),
): Promise<Array<VendedorDestaque & { valorAtualCents: number }>> {
  const rows = await db.select().from(vendedoresDestaque).orderBy(asc(vendedoresDestaque.createdAt));
  return rows
    .map((v) => ({ ...v, valorAtualCents: projetarValorAtualCents(v, agora) }))
    .sort((a, b) => b.valorAtualCents - a.valorAtualCents);
}
```

Nota de implementação: `Array.prototype.sort` do V8 é estável, então ordenar por `createdAt asc` na query e depois fazer `sort` só por `valorAtualCents desc` preserva a ordem de `createdAt` como tie-break automaticamente — não precisa de lógica de desempate explícita.

- [ ] **Step 6: Rodar os testes de novo, confirmar que passam**

Run: `./node_modules/.bin/vitest run src/services/vendedor-destaque.test.ts`
Expected: PASS (todos os `it` acima).

- [ ] **Step 7: Commit**

```bash
git add src/db/schema/vendedores-destaque.ts src/db/schema/index.ts migrations/0059_vendedores_destaque.sql migrations/meta/_journal.json src/services/vendedor-destaque.ts src/services/vendedor-destaque.test.ts
git commit -m "feat(vendedores-destaque): schema, migration e service com projecao de valor diario"
```

---

### Task 2: Server functions admin (CRUD)

**Files:**
- Create: `src/lib/api/admin-vendedores-destaque.functions.ts`

**Interfaces:**
- Consumes: `criarVendedorDestaque`, `editarVendedorDestaque`, `removerVendedorDestaque`, `listarVendedoresDestaqueRanking` de `@/services/vendedor-destaque` (Task 1); `adminMiddleware` de `@/lib/api/admin.functions`.
- Produces:
  - `listarVendedoresDestaqueAdminFn` (`method: 'GET'`) — retorna `Array<{ id, nomeExibicao, usernameExibicao, avatarAssetId, valorBaseCents, mediaDiariaCents, valorAtualCents, createdAt }>` (mesma forma do retorno do service, serializado — `Date` vira string ISO automaticamente pelo transporte do TanStack Start, não precisa converter à mão).
  - `criarVendedorDestaqueAdminFn` (`method: 'POST'`), input `{ nomeExibicao: string, usernameExibicao: string, avatarAssetId?: string, valorBaseCents: number, mediaDiariaCents?: number }`.
  - `editarVendedorDestaqueAdminFn` (`method: 'POST'`), input `{ id: string, nomeExibicao?: string, usernameExibicao?: string, avatarAssetId?: string | null, valorBaseCents?: number, mediaDiariaCents?: number }`.
  - `removerVendedorDestaqueAdminFn` (`method: 'POST'`), input `{ id: string }`.

- [ ] **Step 1: Implementar o arquivo (sem teste próprio — server functions não são testáveis diretamente neste projeto; a lógica de negócio já está coberta pelos testes do service na Task 1)**

```ts
// src/lib/api/admin-vendedores-destaque.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from '@/lib/api/admin.functions';

export const listarVendedoresDestaqueAdminFn = createServerFn({ method: 'GET' })
  .middleware([adminMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarVendedoresDestaqueRanking } = await import('@/services/vendedor-destaque');
    return listarVendedoresDestaqueRanking(getDb());
  });

const CriarInput = z.object({
  nomeExibicao: z.string().min(1).max(80),
  usernameExibicao: z.string().min(1).max(60),
  avatarAssetId: z.string().uuid().optional(),
  valorBaseCents: z.number().int().min(0),
  mediaDiariaCents: z.number().int().min(0).optional(),
});

export const criarVendedorDestaqueAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(CriarInput)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { criarVendedorDestaque } = await import('@/services/vendedor-destaque');
    return criarVendedorDestaque(getDb(), data);
  });

const EditarInput = z.object({
  id: z.string().uuid(),
  nomeExibicao: z.string().min(1).max(80).optional(),
  usernameExibicao: z.string().min(1).max(60).optional(),
  avatarAssetId: z.string().uuid().nullable().optional(),
  valorBaseCents: z.number().int().min(0).optional(),
  mediaDiariaCents: z.number().int().min(0).optional(),
});

export const editarVendedorDestaqueAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(EditarInput)
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { editarVendedorDestaque } = await import('@/services/vendedor-destaque');
    const { id, ...resto } = data;
    return editarVendedorDestaque(getDb(), id, resto);
  });

export const removerVendedorDestaqueAdminFn = createServerFn({ method: 'POST' })
  .middleware([adminMiddleware])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { removerVendedorDestaque } = await import('@/services/vendedor-destaque');
    await removerVendedorDestaque(getDb(), data.id);
    return { ok: true as const };
  });
```

- [ ] **Step 2: Rodar typecheck**

Run: `./node_modules/.bin/tsc --noEmit`
Expected: sem erros novos relacionados a este arquivo.

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/admin-vendedores-destaque.functions.ts
git commit -m "feat(vendedores-destaque): server functions admin (CRUD)"
```

---

### Task 3: Painel admin `/admin/vendedores-destaque`

**Files:**
- Create: `src/routes/admin.vendedores-destaque.tsx`
- Modify: `src/components/admin/AdminShell.tsx`

**Interfaces:**
- Consumes: `listarVendedoresDestaqueAdminFn`, `criarVendedorDestaqueAdminFn`, `editarVendedorDestaqueAdminFn`, `removerVendedorDestaqueAdminFn` (Task 2); `uploadAssetFn` de `@/lib/api/link-asset.functions` (já existe no projeto).
- Produces: rota `/admin/vendedores-destaque` navegável a partir do menu admin.

- [ ] **Step 1: Adicionar item ativo no menu admin**

Em `src/components/admin/AdminShell.tsx`, adicione um import de ícone (`Trophy` já é importado em outros lugares do projeto — use `Trophy` de `lucide-react`, adicione ao import existente do arquivo) e uma nova entry no array `NAV`, **antes** das duas entries `enabled: false` já existentes (`Notificações` e `Auditoria` — não mexer nelas, são de outra feature):

```ts
{ to: '/admin/vendedores-destaque', label: 'Vendedores em Destaque', icon: Trophy, enabled: true },
```

- [ ] **Step 2: Implementar a página**

```tsx
// src/routes/admin.vendedores-destaque.tsx
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import {
  listarVendedoresDestaqueAdminFn,
  criarVendedorDestaqueAdminFn,
  editarVendedorDestaqueAdminFn,
  removerVendedorDestaqueAdminFn,
} from "@/lib/api/admin-vendedores-destaque.functions";
import { uploadAssetFn } from "@/lib/api/link-asset.functions";

export const Route = createFileRoute("/admin/vendedores-destaque")({
  head: () => ({ meta: [{ title: "Admin — Vendedores em Destaque" }] }),
  component: AdminVendedoresDestaque,
});

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

function AdminVendedoresDestaque() {
  const qc = useQueryClient();
  const [nome, setNome] = useState("");
  const [username, setUsername] = useState("");
  const [valor, setValor] = useState("");
  const [media, setMedia] = useState("");
  const [avatarAssetId, setAvatarAssetId] = useState<string | undefined>(undefined);
  const [uploading, setUploading] = useState(false);

  const { data: vendedores = [] } = useQuery({
    queryKey: ["admin-vendedores-destaque"],
    queryFn: () => listarVendedoresDestaqueAdminFn(),
  });

  const invalidar = () => qc.invalidateQueries({ queryKey: ["admin-vendedores-destaque"] });

  const criar = useMutation({
    mutationFn: () =>
      criarVendedorDestaqueAdminFn({
        data: {
          nomeExibicao: nome,
          usernameExibicao: username,
          avatarAssetId,
          valorBaseCents: Math.round(Number(valor.replace(",", ".")) * 100),
          mediaDiariaCents: media ? Math.round(Number(media.replace(",", ".")) * 100) : undefined,
        },
      }),
    onSuccess: () => {
      toast.success("Vendedor adicionado ao ranking");
      setNome(""); setUsername(""); setValor(""); setMedia(""); setAvatarAssetId(undefined);
      invalidar();
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao adicionar vendedor"),
  });

  const remover = useMutation({
    mutationFn: (id: string) => removerVendedorDestaqueAdminFn({ data: { id } }),
    onSuccess: () => { toast.success("Vendedor removido"); invalidar(); },
  });

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const dataBase64 = (ev.target?.result as string).split(",")[1];
        const { id } = await uploadAssetFn({ data: { mime: file.type as "image/png", dataBase64 } });
        setAvatarAssetId(id);
      };
      reader.readAsDataURL(file);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-foreground">Vendedores em Destaque</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Ranking exibido na home do app pros usuários logados. Máximo de 5 vendedores. Se configurar uma média
          diária, o valor total sobe sozinho a cada dia que passa desde a última edição.
        </p>
      </div>

      {vendedores.length < 5 && (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-5">
          <div className="grid grid-cols-2 gap-3">
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome de exibição"
              className="h-11 rounded-xl border border-border bg-background px-3 text-[16px] text-foreground outline-none focus:border-lp-orange-light sm:text-sm" />
            <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="@usuario"
              className="h-11 rounded-xl border border-border bg-background px-3 text-[16px] text-foreground outline-none focus:border-lp-orange-light sm:text-sm" />
            <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder="Valor total faturado (R$)"
              className="h-11 rounded-xl border border-border bg-background px-3 text-[16px] tabular-nums text-foreground outline-none focus:border-lp-orange-light sm:text-sm" />
            <input value={media} onChange={(e) => setMedia(e.target.value)} inputMode="decimal" placeholder="Média diária (R$, opcional)"
              className="h-11 rounded-xl border border-border bg-background px-3 text-[16px] tabular-nums text-foreground outline-none focus:border-lp-orange-light sm:text-sm" />
          </div>
          <div className="flex items-center gap-3">
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleAvatarUpload} disabled={uploading} className="text-sm" />
            {avatarAssetId && <img src={`/api/link-asset/${avatarAssetId}`} alt="" className="h-9 w-9 rounded-full object-cover" />}
          </div>
          <button
            type="button"
            disabled={!nome || !username || !valor || criar.isPending}
            onClick={() => criar.mutate()}
            className="h-11 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {criar.isPending ? "Adicionando…" : "Adicionar ao ranking"}
          </button>
        </div>
      )}

      <div className="space-y-2">
        {vendedores.map((v, i) => (
          <div key={v.id} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3">
            <span className="w-6 text-center text-sm font-bold text-muted-foreground">{i + 1}º</span>
            {v.avatarAssetId ? (
              <img src={`/api/link-asset/${v.avatarAssetId}`} alt="" className="h-10 w-10 rounded-full object-cover" />
            ) : (
              <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-brand text-sm font-bold text-primary-foreground">
                {v.nomeExibicao[0]?.toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{v.nomeExibicao}</p>
              <p className="truncate text-xs text-muted-foreground">{v.usernameExibicao}</p>
            </div>
            <p className="text-sm font-bold tabular-nums text-foreground">{brl(v.valorAtualCents)}</p>
            <button onClick={() => remover.mutate(v.id)} aria-label="Remover" className="grid h-9 w-9 place-items-center rounded-lg text-destructive hover:bg-muted">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        {vendedores.length === 0 && <p className="text-sm text-muted-foreground">Nenhum vendedor cadastrado ainda.</p>}
      </div>
    </div>
  );
}
```

Nota: este plano não inclui um formulário de "editar" separado (`editarVendedorDestaqueAdminFn` fica disponível pra uso futuro/manual via API, mas a tela de CRUD inicial cobre criar/listar/remover — que é o que o pedido original enfatiza: "o admin deve colocar manualmente"). Se, depois de revisar, o fluxo de edição inline for necessário, é um follow-up pequeno reaproveitando o mesmo padrão do formulário de criação.

- [ ] **Step 3: Rodar o build pra regenerar `routeTree.gen.ts`**

Run: `./node_modules/.bin/vite build`
Expected: build conclui sem erro; `src/routeTree.gen.ts` passa a conter `/admin/vendedores-destaque`.

- [ ] **Step 4: Rodar typecheck**

Run: `./node_modules/.bin/tsc --noEmit`
Expected: sem erros.

- [ ] **Step 5: Commit**

```bash
git add src/routes/admin.vendedores-destaque.tsx src/components/admin/AdminShell.tsx src/routeTree.gen.ts
git commit -m "feat(vendedores-destaque): painel admin de CRUD"
```

---

### Task 4: Card no dashboard (`app.index.tsx`)

**Files:**
- Create: `src/lib/api/vendedores-destaque-public.functions.ts`
- Create: `src/components/app/TopVendedoresCard.tsx`
- Test: `src/components/app/TopVendedoresCard.test.tsx`
- Modify: `src/routes/app.index.tsx`

**Interfaces:**
- Consumes: `listarVendedoresDestaqueRanking` de `@/services/vendedor-destaque` (Task 1).
- Produces:
  - `listarVendedoresDestaquePublicoFn` (`method: 'GET'`, `authMiddleware` — qualquer usuário logado pode ver o ranking, não precisa ser admin) retornando `Array<{ id: string; nomeExibicao: string; usernameExibicao: string; avatarAssetId: string | null; valorAtualCents: number }>` (sem os campos internos `valorBaseCents`/`mediaDiariaCents`/`lastUpdatedAt` — não expor detalhes administrativos pro usuário final).
  - `TopVendedoresCard` (componente, sem props — busca os dados via `useQuery` própria) — retorna `null` se a lista vier vazia.

- [ ] **Step 1: Server function pública**

```ts
// src/lib/api/vendedores-destaque-public.functions.ts
import { createServerFn } from '@tanstack/react-start';
import { authMiddleware } from '@/lib/auth-middleware';

export const listarVendedoresDestaquePublicoFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async () => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listarVendedoresDestaqueRanking } = await import('@/services/vendedor-destaque');
    const ranking = await listarVendedoresDestaqueRanking(getDb());
    return ranking.map((v) => ({
      id: v.id,
      nomeExibicao: v.nomeExibicao,
      usernameExibicao: v.usernameExibicao,
      avatarAssetId: v.avatarAssetId,
      valorAtualCents: v.valorAtualCents,
    }));
  });
```

- [ ] **Step 2: Escrever o teste do componente (`@vitest-environment jsdom`)**

```tsx
// src/components/app/TopVendedoresCard.test.tsx
// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TopVendedoresCard } from './TopVendedoresCard';

vi.mock('@/lib/api/vendedores-destaque-public.functions', () => ({
  listarVendedoresDestaquePublicoFn: vi.fn(),
}));

function renderWithClient(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe('TopVendedoresCard', () => {
  it('não renderiza nada quando a lista vem vazia', async () => {
    const { listarVendedoresDestaquePublicoFn } = await import('@/lib/api/vendedores-destaque-public.functions');
    vi.mocked(listarVendedoresDestaquePublicoFn).mockResolvedValue([]);
    const { container } = renderWithClient(<TopVendedoresCard />);
    await waitFor(() => expect(container.textContent).toBe(''));
  });

  it('renderiza o ranking com posição e valor formatado', async () => {
    const { listarVendedoresDestaquePublicoFn } = await import('@/lib/api/vendedores-destaque-public.functions');
    vi.mocked(listarVendedoresDestaquePublicoFn).mockResolvedValue([
      { id: '1', nomeExibicao: 'Vendedor Um', usernameExibicao: '@um', avatarAssetId: null, valorAtualCents: 20_150_000 },
      { id: '2', nomeExibicao: 'Vendedor Dois', usernameExibicao: '@dois', avatarAssetId: null, valorAtualCents: 10_000_000 },
    ]);
    renderWithClient(<TopVendedoresCard />);
    expect(await screen.findByText('Vendedor Um')).toBeInTheDocument();
    expect(screen.getByText('Vendedor Dois')).toBeInTheDocument();
    expect(screen.getByText('1º')).toBeInTheDocument();
    expect(screen.getByText('2º')).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Rodar o teste, confirmar que falha**

Run: `./node_modules/.bin/vitest run src/components/app/TopVendedoresCard.test.tsx`
Expected: FAIL — `TopVendedoresCard` não existe ainda.

- [ ] **Step 4: Implementar o componente**

```tsx
// src/components/app/TopVendedoresCard.tsx
import { useQuery } from "@tanstack/react-query";
import { listarVendedoresDestaquePublicoFn } from "@/lib/api/vendedores-destaque-public.functions";

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);

export function TopVendedoresCard() {
  const { data: vendedores = [] } = useQuery({
    queryKey: ["vendedores-destaque-publico"],
    queryFn: () => listarVendedoresDestaquePublicoFn(),
  });

  if (vendedores.length === 0) return null;

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <h2 className="mb-3 px-1 text-base font-semibold text-foreground">Top Vendedores</h2>
      <div className="space-y-2">
        {vendedores.map((v, i) => (
          <div key={v.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
            <span className="w-6 text-center text-sm font-bold tabular-nums text-muted-foreground">{i + 1}º</span>
            {v.avatarAssetId ? (
              <img src={`/api/link-asset/${v.avatarAssetId}`} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
            ) : (
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-brand text-xs font-bold text-primary-foreground">
                {v.nomeExibicao[0]?.toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{v.nomeExibicao}</p>
              <p className="truncate text-xs text-muted-foreground">{v.usernameExibicao}</p>
            </div>
            <p className="shrink-0 text-sm font-bold tabular-nums text-foreground">{brl(v.valorAtualCents)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Rodar o teste de novo, confirmar que passa**

Run: `./node_modules/.bin/vitest run src/components/app/TopVendedoresCard.test.tsx`
Expected: PASS.

- [ ] **Step 6: Inserir o card em `app.index.tsx`**

Em `src/routes/app.index.tsx`, adicione o import:

```ts
import { TopVendedoresCard } from "@/components/app/TopVendedoresCard";
```

E insira `<TopVendedoresCard />` logo depois do bloco "Atividade recente" (antes do `{autoWithdraw && (...)}` do `SacarAgoraModal`), ou seja, imediatamente antes desta linha existente:

```tsx
      {autoWithdraw && (
```

fica:

```tsx
      <TopVendedoresCard />

      {autoWithdraw && (
```

- [ ] **Step 7: Rodar typecheck e o teste do dashboard**

Run: `./node_modules/.bin/tsc --noEmit`
Expected: sem erros.

- [ ] **Step 8: Commit**

```bash
git add src/lib/api/vendedores-destaque-public.functions.ts src/components/app/TopVendedoresCard.tsx src/components/app/TopVendedoresCard.test.tsx src/routes/app.index.tsx
git commit -m "feat(vendedores-destaque): card Top Vendedores no dashboard"
```

---

### Task 5: Deploy

**Files:** nenhum (task operacional).

- [ ] **Step 1: Rodar a suíte completa em foreground**

Run: `./node_modules/.bin/vitest run`
Expected: todos os testes novos passam; falhas pré-existentes documentadas em sessões anteriores (arquivos não relacionados, ex. `didit.test.ts`, `broadcast-email.test.ts`, `onlyup/auth.test.ts`) continuam sendo as únicas falhas, sem nenhuma nova.

- [ ] **Step 2: Build de produção**

Run: `./node_modules/.bin/vite build`
Expected: build limpo, sem erros.

- [ ] **Step 3: Deploy**

```bash
vercel --prod --yes --archive=tgz --scope rm0ntoyas-projects
```

Depois do deploy, rodar a migration em produção (a tabela `vendedores_destaque` é nova):

```bash
DATABASE_URL="<url real do Neon, pedir ao usuário ou pegar do dashboard Vercel>" node -e "
const postgres = require('postgres');
const fs = require('fs');
const sql = postgres(process.env.DATABASE_URL, { ssl: 'require' });
(async () => {
  const raw = fs.readFileSync('migrations/0059_vendedores_destaque.sql', 'utf8');
  await sql.unsafe(raw);
  console.log('ok');
  await sql.end();
})();
"
```

(Mesma abordagem usada na migration do Web Push nesta sessão — `drizzle migrate()` completo está com o `__drizzle_migrations` dessincronizado do journal local; aplicar só o SQL novo, que é idempotente via `CREATE TABLE IF NOT EXISTS`, é mais seguro.)

- [ ] **Step 4: Smoke test manual**

Acessar `/admin/vendedores-destaque` logado como admin, cadastrar 1 vendedor de teste com média diária, confirmar que aparece em `/app` (dashboard) com o valor correto. Editar o valor base e confirmar que o card admin e o card do dashboard atualizam juntos (mesma fonte de dados).

---

## Self-Review

**1. Cobertura do pedido original:**
- ✅ Admin cadastra manualmente até 5 vendedores (Task 2/3, limite de 5 no service).
- ✅ Nome/usuário de exibição (`nomeExibicao`/`usernameExibicao`, texto livre).
- ✅ Foto de perfil opcional (reaproveita `link-asset`).
- ✅ Valor total faturado (`valorBaseCents`).
- ✅ Média diária opcional que soma ao total a cada dia (`mediaDiariaCents` + `projetarValorAtualCents`, testado com o exemplo exato do usuário: 200 mil + 1,5k/dia).
- ✅ Ranking atualiza automaticamente (`listarVendedoresDestaqueRanking` reordena a cada leitura).
- ✅ Exibição na página principal quando logado (Task 4, `TopVendedoresCard` em `app.index.tsx`).

**2. Placeholder scan:** nenhum "TBD"/"implementar depois" — todo código é completo e executável.

**3. Consistência de tipos:** `VendedorDestaqueInput` (Task 1) usado igual em `admin-vendedores-destaque.functions.ts` (Task 2); `valorAtualCents` (campo calculado do service) é o mesmo nome usado em `admin.vendedores-destaque.tsx` (Task 3), `vendedores-destaque-public.functions.ts` e `TopVendedoresCard.tsx` (Task 4) — sem divergência de nomes entre tasks.

## Execution Handoff

Plano completo e salvo em `docs/superpowers/plans/2026-07-07-top-5-vendedores.md`. Duas opções de execução:

1. **Subagent-Driven (recomendado)** — dispatch de um subagent por task, review entre tasks, iteração rápida.
2. **Execução Inline** — executo as tasks nesta sessão usando executing-plans, com checkpoints por task.

Qual abordagem?
