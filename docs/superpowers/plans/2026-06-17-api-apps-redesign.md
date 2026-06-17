# API Apps Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Renomear scope IDs para formato semântico (pix.receive, pix.send, etc.), adicionar campos `use_case` e `description` na tabela `api_apps`, e redesenhar o CreateAppDialog e AppDetailPage com categorias, descrições e dropdown de caso de uso.

**Architecture:** DB migration manual (SQL + drizzle schema update), atualizar validação no service, atualizar scope checks nas rotas API v2, redesenhar componentes UI sem alterar a lógica de autenticação OAuth existente.

**Tech Stack:** TanStack Start, React, TypeScript, Drizzle ORM (Postgres/Neon), shadcn/ui, Tailwind, Zod, Vitest

---

## Scope Mapping (old → new)

| Old | New |
|-----|-----|
| `cashin` | `pix.receive` |
| `cashout` | `pix.send` |
| `balance` | `balance.read` |
| `transactions` | `transactions.read` |
| `profile` | `profile.read` |

## Scope Categories (UI)

```
RECEBIMENTOS E PAGAMENTOS
  pix.receive — Receber pagamentos (entradas) — Recebe entradas PIX na conta.
  pix.send    — Enviar pagamentos (saídas)   — Envia saídas PIX (cashout).

CONSULTAS
  balance.read       — Consultar saldo       — Lê saldo disponível da conta.
  transactions.read  — Listar transações     — Lista histórico de transações.
  profile.read       — Ver perfil            — Acessa dados públicos do usuário.
```

## Use Case Options

Checkout | E-commerce | Fintech | iGaming | Infoproduto | Marketplace | SaaS | Outro

---

## Task 1: Escrever e rodar migração SQL

**Files:**
- Create: `migrations/0012_api_apps_redesign.sql`

- [ ] **Step 1: Criar o arquivo de migração**

```sql
-- migrations/0012_api_apps_redesign.sql
ALTER TABLE "api_apps" ADD COLUMN IF NOT EXISTS "use_case" text;
ALTER TABLE "api_apps" ADD COLUMN IF NOT EXISTS "description" text;

-- Renomear scope values existentes
UPDATE "api_apps"
SET scopes = (
  SELECT array_agg(
    CASE elem
      WHEN 'cashin'       THEN 'pix.receive'
      WHEN 'cashout'      THEN 'pix.send'
      WHEN 'balance'      THEN 'balance.read'
      WHEN 'transactions' THEN 'transactions.read'
      WHEN 'profile'      THEN 'profile.read'
      ELSE elem
    END
  )
  FROM unnest(scopes) AS elem
);
```

- [ ] **Step 2: Rodar a migração em produção**

```bash
DATABASE_URL="<url do neon>" npm run db:migrate
```

Saída esperada: `migrated` (sem erros).

- [ ] **Step 3: Verificar no Neon**

Abrir Neon Console → SQL Editor e rodar:
```sql
SELECT id, name, scopes, use_case, description FROM api_apps LIMIT 5;
```
Confirmar que `scopes` tem `pix.receive` etc. e as novas colunas existem.

- [ ] **Step 4: Commit**

```bash
git add migrations/0012_api_apps_redesign.sql
git commit -m "feat: migrate api_apps scope ids and add use_case/description columns"
```

---

## Task 2: Atualizar schema Drizzle

**Files:**
- Modify: `src/db/schema/api-apps.ts`

- [ ] **Step 1: Editar o schema**

No arquivo `src/db/schema/api-apps.ts`, adicionar `useCase` e `description` à tabela `apiApps`:

```ts
import { pgTable, uuid, text, boolean, timestamp, index } from 'drizzle-orm/pg-core';
import { users } from './users';

export const USE_CASES = ['checkout', 'ecommerce', 'fintech', 'igaming', 'infoproduto', 'marketplace', 'saas', 'outro'] as const;
export type UseCase = typeof USE_CASES[number];

export const apiApps = pgTable('api_apps', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  name: text('name').notNull(),
  description: text('description'),
  useCase: text('use_case').$type<UseCase>(),
  clientId: text('client_id').notNull().unique(),
  secretHash: text('secret_hash').notNull(),
  signingKeyHash: text('signing_key_hash').notNull(),
  scopes: text('scopes').array().notNull().default([]),
  webhookUrl: text('webhook_url'),
  ipWhitelist: text('ip_whitelist').array().notNull().default([]),
  active: boolean('active').notNull().default(true),
  failedAuthAttempts: text('failed_auth_attempts').notNull().default('0'),
  authBlockedUntil: timestamp('auth_blocked_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('api_apps_user_idx').on(t.userId),
}));

export const apiTokens = pgTable('api_tokens', {
  id: uuid('id').defaultRandom().primaryKey(),
  appId: uuid('app_id').notNull().references(() => apiApps.id),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byApp: index('api_tokens_app_idx').on(t.appId, t.expiresAt),
}));

export const apiNonces = pgTable('api_nonces', {
  nonce: text('nonce').primaryKey(),
  appId: uuid('app_id').notNull().references(() => apiApps.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byCreated: index('api_nonces_created_idx').on(t.createdAt),
}));

export type ApiApp = typeof apiApps.$inferSelect;
export type ApiToken = typeof apiTokens.$inferSelect;
```

- [ ] **Step 2: Verificar tipos**

```bash
npx tsc --noEmit
```

Saída esperada: sem erros.

- [ ] **Step 3: Commit**

```bash
git add src/db/schema/api-apps.ts
git commit -m "feat: add useCase and description to apiApps drizzle schema"
```

---

## Task 3: Atualizar service api-apps.ts

**Files:**
- Modify: `src/services/api-apps.ts`

- [ ] **Step 1: Atualizar VALID_SCOPES e CreateAppInput**

Editar `src/services/api-apps.ts`. Encontrar a linha:
```ts
const VALID_SCOPES = new Set(['cashin', 'cashout', 'balance', 'transactions', 'profile']);
```
Substituir por:
```ts
const VALID_SCOPES = new Set(['pix.receive', 'pix.send', 'balance.read', 'transactions.read', 'profile.read']);
```

- [ ] **Step 2: Adicionar useCase e description ao CreateAppInput**

Encontrar a interface:
```ts
export interface CreateAppInput {
  userId: string;
  name: string;
  scopes: string[];
  webhookUrl?: string;
  ipWhitelist?: string[];
}
```
Substituir por:
```ts
export interface CreateAppInput {
  userId: string;
  name: string;
  description?: string;
  useCase?: string;
  scopes: string[];
  webhookUrl?: string;
  ipWhitelist?: string[];
}
```

- [ ] **Step 3: Passar useCase e description no INSERT**

No `createApp`, encontrar `db.insert(apiApps).values({` e adicionar os novos campos após `name: input.name.trim()`:
```ts
description: input.description?.trim() || null,
useCase: input.useCase || null,
```

- [ ] **Step 4: Verificar tipos**

```bash
npx tsc --noEmit
```

- [ ] **Step 5: Commit**

```bash
git add src/services/api-apps.ts
git commit -m "feat: update api-apps service for new scope IDs and useCase/description fields"
```

---

## Task 4: Atualizar apps.functions.ts

**Files:**
- Modify: `src/lib/api/apps.functions.ts`

- [ ] **Step 1: Atualizar enum de scopes e adicionar campos**

Substituir o arquivo inteiro `src/lib/api/apps.functions.ts` por:

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

const scopeEnum = z.enum(['pix.receive', 'pix.send', 'balance.read', 'transactions.read', 'profile.read']);
const useCaseEnum = z.enum(['checkout', 'ecommerce', 'fintech', 'igaming', 'infoproduto', 'marketplace', 'saas', 'outro']).optional();

export const createAppFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    name: z.string().min(1).max(80),
    description: z.string().max(200).optional(),
    useCase: useCaseEnum,
    scopes: z.array(scopeEnum),
    webhookUrl: z.string().url().optional(),
    ipWhitelist: z.array(z.string()).optional(),
  }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { createApp } = await import('@/services/api-apps');
    return createApp(getDb(), { userId: context.userId, ...data });
  });

export const listAppsFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { listApps } = await import('@/services/api-apps');
    return listApps(getDb(), context.userId);
  });

export const updateAppFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    appId: z.string().uuid(),
    name: z.string().min(1).max(80).optional(),
    description: z.string().max(200).nullable().optional(),
    useCase: z.enum(['checkout', 'ecommerce', 'fintech', 'igaming', 'infoproduto', 'marketplace', 'saas', 'outro']).nullable().optional(),
    webhookUrl: z.string().url().nullable().optional(),
    ipWhitelist: z.array(z.string()).optional(),
    scopes: z.array(scopeEnum).optional(),
  }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { updateApp } = await import('@/services/api-apps');
    const { appId, ...patch } = data;
    return updateApp(getDb(), appId, context.userId, patch);
  });

export const toggleAppFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ appId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { toggleApp } = await import('@/services/api-apps');
    return toggleApp(getDb(), data.appId, context.userId);
  });

export const rollCredentialsFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ appId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { rollCredentials } = await import('@/services/api-apps');
    return rollCredentials(getDb(), data.appId, context.userId);
  });
```

- [ ] **Step 2: Verificar tipos**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/apps.functions.ts
git commit -m "feat: update apps server functions for new scope IDs and useCase/description"
```

---

## Task 5: Atualizar scope checks nas rotas API v2

**Files:**
- Modify: `src/routes/api/v2/balance.ts`
- Modify: `src/routes/api/v2/profile.ts`
- Modify: `src/routes/api/v2/transactions/cashin.ts`
- Modify: `src/routes/api/v2/transactions/cashout.ts`
- Modify: `src/routes/api/v2/account/transactions/list.ts`

- [ ] **Step 1: Atualizar balance.ts**

Encontrar:
```ts
if (!requireScope(authed.app, 'balance')) return apiError('FORBIDDEN', 'Scope balance necessário.', 403);
```
Substituir por:
```ts
if (!requireScope(authed.app, 'balance.read')) return apiError('FORBIDDEN', 'Scope balance.read necessário.', 403);
```

- [ ] **Step 2: Atualizar profile.ts**

Encontrar:
```ts
if (!requireScope(authed.app, 'profile')) return apiError('FORBIDDEN', 'Scope profile necessário.', 403);
```
Substituir por:
```ts
if (!requireScope(authed.app, 'profile.read')) return apiError('FORBIDDEN', 'Scope profile.read necessário.', 403);
```

- [ ] **Step 3: Atualizar transactions/cashin.ts**

Encontrar:
```ts
if (!requireScope(authed.app, 'cashin')) return apiError('FORBIDDEN', 'Scope cashin necessário.', 403);
```
Substituir por:
```ts
if (!requireScope(authed.app, 'pix.receive')) return apiError('FORBIDDEN', 'Scope pix.receive necessário.', 403);
```

- [ ] **Step 4: Atualizar transactions/cashout.ts**

Encontrar:
```ts
if (!requireScope(authed.app, 'cashout')) return apiError('FORBIDDEN', 'Scope cashout necessário.', 403);
```
Substituir por:
```ts
if (!requireScope(authed.app, 'pix.send')) return apiError('FORBIDDEN', 'Scope pix.send necessário.', 403);
```

- [ ] **Step 5: Atualizar account/transactions/list.ts**

Encontrar:
```ts
if (!requireScope(authed.app, 'transactions')) return apiError('FORBIDDEN', 'Scope transactions necessário.', 403);
```
Substituir por:
```ts
if (!requireScope(authed.app, 'transactions.read')) return apiError('FORBIDDEN', 'Scope transactions.read necessário.', 403);
```

- [ ] **Step 6: Verificar tipos**

```bash
npx tsc --noEmit
```

- [ ] **Step 7: Commit**

```bash
git add src/routes/api/v2/balance.ts src/routes/api/v2/profile.ts src/routes/api/v2/transactions/cashin.ts src/routes/api/v2/transactions/cashout.ts src/routes/api/v2/account/transactions/list.ts
git commit -m "feat: update API v2 scope checks to new scope IDs"
```

---

## Task 6: Redesenhar CreateAppDialog

**Files:**
- Modify: `src/components/api-apps/CreateAppDialog.tsx`

- [ ] **Step 1: Substituir o componente inteiro**

```tsx
import { useState } from 'react';
import { Check } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { createAppFn } from '@/lib/api/apps.functions';
import { cn } from '@/lib/utils';

const USE_CASES = [
  { id: 'checkout', label: 'Checkout' },
  { id: 'ecommerce', label: 'E-commerce' },
  { id: 'fintech', label: 'Fintech' },
  { id: 'igaming', label: 'iGaming' },
  { id: 'infoproduto', label: 'Infoproduto' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'saas', label: 'SaaS' },
  { id: 'outro', label: 'Outro' },
] as const;

const SCOPE_CATEGORIES = [
  {
    label: 'RECEBIMENTOS E PAGAMENTOS',
    scopes: [
      { id: 'pix.receive', label: 'Receber pagamentos (entradas)', description: 'Recebe entradas PIX na conta.', code: 'pix.receive' },
      { id: 'pix.send', label: 'Enviar pagamentos (saídas)', description: 'Envia saídas PIX (cashout).', code: 'pix.send' },
    ],
  },
  {
    label: 'CONSULTAS',
    scopes: [
      { id: 'balance.read', label: 'Consultar saldo', description: 'Lê saldo disponível da conta.', code: 'balance.read' },
      { id: 'transactions.read', label: 'Listar transações', description: 'Lista histórico de transações.', code: 'transactions.read' },
      { id: 'profile.read', label: 'Ver perfil', description: 'Acessa dados públicos do usuário.', code: 'profile.read' },
    ],
  },
] as const;

type ScopeId = 'pix.receive' | 'pix.send' | 'balance.read' | 'transactions.read' | 'profile.read';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (result: { app: unknown; clientSecret: string; signingKey: string }) => void;
}

export function CreateAppDialog({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [useCase, setUseCase] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [scopes, setScopes] = useState<ScopeId[]>(['pix.receive', 'balance.read']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = SCOPE_CATEGORIES.flatMap(c => c.scopes).length;

  const toggleScope = (s: ScopeId) =>
    setScopes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const reset = () => {
    setName(''); setDescription(''); setUseCase(''); setWebhookUrl('');
    setScopes(['pix.receive', 'balance.read']); setError(null);
  };

  const handleClose = () => { reset(); onClose(); };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Nome é obrigatório.'); return; }
    setLoading(true);
    setError(null);
    try {
      const result = await createAppFn({
        data: {
          name,
          description: description || undefined,
          useCase: useCase as typeof USE_CASES[number]['id'] || undefined,
          scopes,
          webhookUrl: webhookUrl || undefined,
        },
      });
      onCreated(result as { app: unknown; clientSecret: string; signingKey: string });
      reset();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar aplicativo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Novo aplicativo</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-5">

          {/* Nome */}
          <div>
            <label className="mb-1.5 block text-sm font-medium">Nome do aplicativo</label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="Minha Loja" />
          </div>

          {/* Descrição */}
          <div>
            <label className="mb-1.5 block text-sm font-medium">
              Descrição <span className="text-foreground/40 font-normal">(opcional)</span>
            </label>
            <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Descreva o uso deste app" />
          </div>

          {/* Caso de uso */}
          <div>
            <label className="mb-1.5 block text-sm font-medium">Caso de uso</label>
            <select
              value={useCase}
              onChange={e => setUseCase(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
            >
              <option value="">Selecionar...</option>
              {USE_CASES.map(u => (
                <option key={u.id} value={u.id}>{u.label}</option>
              ))}
            </select>
          </div>

          {/* URL do sistema */}
          <div>
            <label className="mb-1.5 block text-sm font-medium">
              URL do sistema <span className="text-foreground/40 font-normal">(opcional)</span>
            </label>
            <Input
              value={webhookUrl}
              onChange={e => setWebhookUrl(e.target.value)}
              placeholder="https://meusite.com/webhook"
              type="url"
            />
            <p className="mt-1 text-xs text-foreground/40">Receba notificações de eventos via webhook.</p>
          </div>

          {/* Permissões */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-sm font-medium">Permissões iniciais</label>
              <span className="text-xs text-foreground/40">{scopes.length} de {total} selecionadas</span>
            </div>
            <div className="space-y-4">
              {SCOPE_CATEGORIES.map(cat => (
                <div key={cat.label}>
                  <p className="mb-2 text-[10px] font-semibold tracking-widest text-foreground/40 uppercase">{cat.label}</p>
                  <div className="rounded-xl border border-border overflow-hidden divide-y divide-border">
                    {cat.scopes.map(scope => {
                      const checked = scopes.includes(scope.id);
                      return (
                        <label
                          key={scope.id}
                          className={cn(
                            'flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors',
                            checked ? 'bg-lp-orange/5' : 'hover:bg-muted/40',
                          )}
                        >
                          <div className={cn(
                            'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors',
                            checked ? 'border-lp-orange bg-lp-orange' : 'border-border bg-transparent',
                          )}>
                            {checked && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                          </div>
                          <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggleScope(scope.id)} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium text-foreground">{scope.label}</span>
                              <code className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-mono text-foreground/60">{scope.code}</code>
                            </div>
                            <p className="mt-0.5 text-xs text-foreground/50">{scope.description}</p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          <div className="flex gap-2 justify-end pt-1">
            <Button type="button" variant="ghost" onClick={handleClose}>Cancelar</Button>
            <Button type="submit" disabled={loading || scopes.length === 0}>
              {loading ? 'Criando...' : 'Criar aplicativo'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: Verificar tipos**

```bash
npx tsc --noEmit
```

- [ ] **Step 3: Commit**

```bash
git add src/components/api-apps/CreateAppDialog.tsx
git commit -m "feat: redesign CreateAppDialog with use case, categories and scope descriptions"
```

---

## Task 7: Redesenhar AppDetailPage

**Files:**
- Modify: `src/components/api-apps/AppDetailPage.tsx`

- [ ] **Step 1: Substituir o componente inteiro**

```tsx
import { useState } from 'react';
import { RotateCcw, Power, Save, Plus, X, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { updateAppFn, toggleAppFn, rollCredentialsFn } from '@/lib/api/apps.functions';
import { CredentialsRevealDialog } from './CredentialsRevealDialog';
import { cn } from '@/lib/utils';
import type { ApiApp } from '@/db/schema';

const USE_CASES = [
  { id: 'checkout', label: 'Checkout' },
  { id: 'ecommerce', label: 'E-commerce' },
  { id: 'fintech', label: 'Fintech' },
  { id: 'igaming', label: 'iGaming' },
  { id: 'infoproduto', label: 'Infoproduto' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'saas', label: 'SaaS' },
  { id: 'outro', label: 'Outro' },
] as const;

const SCOPE_CATEGORIES = [
  {
    label: 'RECEBIMENTOS E PAGAMENTOS',
    scopes: [
      { id: 'pix.receive', label: 'Receber pagamentos (entradas)', description: 'Recebe entradas PIX na conta.', code: 'pix.receive' },
      { id: 'pix.send', label: 'Enviar pagamentos (saídas)', description: 'Envia saídas PIX (cashout).', code: 'pix.send' },
    ],
  },
  {
    label: 'CONSULTAS',
    scopes: [
      { id: 'balance.read', label: 'Consultar saldo', description: 'Lê saldo disponível da conta.', code: 'balance.read' },
      { id: 'transactions.read', label: 'Listar transações', description: 'Lista histórico de transações.', code: 'transactions.read' },
      { id: 'profile.read', label: 'Ver perfil', description: 'Acessa dados públicos do usuário.', code: 'profile.read' },
    ],
  },
] as const;

type ScopeId = 'pix.receive' | 'pix.send' | 'balance.read' | 'transactions.read' | 'profile.read';

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between py-3 border-b border-border last:border-0 gap-4">
      <span className="text-sm text-foreground/50 shrink-0">{label}</span>
      <span className="text-sm text-foreground text-right break-all">{value}</span>
    </div>
  );
}

export function AppDetailPage({ app: initialApp }: { app: ApiApp }) {
  const [app, setApp] = useState(initialApp);
  const [name, setName] = useState(app.name);
  const [description, setDescription] = useState(app.description ?? '');
  const [useCase, setUseCase] = useState(app.useCase ?? '');
  const [webhookUrl, setWebhookUrl] = useState(app.webhookUrl ?? '');
  const [scopes, setScopes] = useState<ScopeId[]>(app.scopes as ScopeId[]);
  const [ipInput, setIpInput] = useState('');
  const [ipWhitelist, setIpWhitelist] = useState(app.ipWhitelist);
  const [saving, setSaving] = useState(false);
  const [credentials, setCredentials] = useState<{ clientSecret: string; signingKey: string } | null>(null);

  const toggleScope = (s: ScopeId) =>
    setScopes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const addIp = () => {
    const ip = ipInput.trim();
    if (ip && !ipWhitelist.includes(ip)) {
      setIpWhitelist(prev => [...prev, ip]);
      setIpInput('');
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const updated = await updateAppFn({
        data: {
          appId: app.id,
          name,
          description: description || null,
          useCase: (useCase as typeof USE_CASES[number]['id']) || null,
          webhookUrl: webhookUrl || null,
          scopes,
          ipWhitelist,
        },
      });
      setApp(updated as ApiApp);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async () => {
    const updated = await toggleAppFn({ data: { appId: app.id } });
    setApp(updated as ApiApp);
  };

  const roll = async () => {
    if (!confirm('Rolar as credenciais vai invalidar o client_secret e signing_key atuais. Continuar?')) return;
    const result = await rollCredentialsFn({ data: { appId: app.id } }) as { app: ApiApp; clientSecret: string; signingKey: string };
    setApp(result.app);
    setCredentials({ clientSecret: result.clientSecret, signingKey: result.signingKey });
  };

  const useCaseLabel = USE_CASES.find(u => u.id === app.useCase)?.label ?? app.useCase ?? '—';
  const total = SCOPE_CATEGORIES.flatMap(c => c.scopes).length;

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{app.name}</h1>
          <span className={cn(
            'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium mt-1',
            app.active ? 'bg-green-500/10 text-green-600' : 'bg-muted text-foreground/50',
          )}>
            {app.active ? 'Ativo' : 'Inativo'}
          </span>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={toggle} className="gap-1.5">
            <Power className="h-3.5 w-3.5" />
            {app.active ? 'Desativar' : 'Reativar'}
          </Button>
          <Button variant="outline" size="sm" onClick={roll} className="gap-1.5">
            <RotateCcw className="h-3.5 w-3.5" /> Rolar credenciais
          </Button>
        </div>
      </div>

      {/* Detalhes somente leitura */}
      <div className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-sm font-semibold mb-1">Detalhes</h2>
        <DetailRow label="App ID (Client ID)" value={<code className="font-mono text-xs">{app.clientId}</code>} />
        <DetailRow label="Caso de uso" value={useCaseLabel} />
        <DetailRow label="Criado em" value={new Date(app.createdAt).toLocaleString('pt-BR')} />
      </div>

      {/* Edição */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <h2 className="text-sm font-semibold">Configurações</h2>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Nome</label>
          <Input value={name} onChange={e => setName(e.target.value)} />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">
            Descrição <span className="text-foreground/40 font-normal">(opcional)</span>
          </label>
          <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Descreva o uso deste app" />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">Caso de uso</label>
          <select
            value={useCase}
            onChange={e => setUseCase(e.target.value)}
            className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
          >
            <option value="">Selecionar...</option>
            {USE_CASES.map(u => <option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium">
            URL do sistema <span className="text-foreground/40 font-normal">(opcional)</span>
          </label>
          <Input value={webhookUrl} onChange={e => setWebhookUrl(e.target.value)} placeholder="https://meusite.com/webhook" type="url" />
        </div>

        {/* Permissões */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <label className="text-sm font-medium">Permissões</label>
            <span className="text-xs text-foreground/40">{scopes.length} de {total} selecionadas</span>
          </div>
          <div className="space-y-4">
            {SCOPE_CATEGORIES.map(cat => (
              <div key={cat.label}>
                <p className="mb-2 text-[10px] font-semibold tracking-widest text-foreground/40 uppercase">{cat.label}</p>
                <div className="rounded-xl border border-border overflow-hidden divide-y divide-border">
                  {cat.scopes.map(scope => {
                    const checked = scopes.includes(scope.id);
                    return (
                      <label
                        key={scope.id}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors',
                          checked ? 'bg-lp-orange/5' : 'hover:bg-muted/40',
                        )}
                      >
                        <div className={cn(
                          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors',
                          checked ? 'border-lp-orange bg-lp-orange' : 'border-border bg-transparent',
                        )}>
                          {checked && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
                        </div>
                        <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggleScope(scope.id)} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-medium text-foreground">{scope.label}</span>
                            <code className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-mono text-foreground/60">{scope.code}</code>
                          </div>
                          <p className="mt-0.5 text-xs text-foreground/50">{scope.description}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* IP Whitelist */}
        <div>
          <label className="mb-1.5 block text-sm font-medium">
            IP Whitelist <span className="text-foreground/40 font-normal">(cashout)</span>
          </label>
          <div className="flex gap-2 mb-2">
            <Input
              value={ipInput}
              onChange={e => setIpInput(e.target.value)}
              placeholder="192.168.1.1"
              onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addIp())}
            />
            <Button type="button" variant="outline" size="sm" onClick={addIp}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          {ipWhitelist.length === 0 ? (
            <p className="text-xs text-foreground/40">Vazio = qualquer IP permitido</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {ipWhitelist.map(ip => (
                <span key={ip} className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-mono">
                  {ip}
                  <button onClick={() => setIpWhitelist(prev => prev.filter(x => x !== ip))}>
                    <X className="h-3 w-3 text-foreground/40 hover:text-destructive" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <Button onClick={save} disabled={saving} className="gap-1.5 w-full">
          <Save className="h-4 w-4" /> {saving ? 'Salvando...' : 'Salvar alterações'}
        </Button>
      </div>

      {credentials && (
        <CredentialsRevealDialog
          open
          clientId={app.clientId}
          clientSecret={credentials.clientSecret}
          signingKey={credentials.signingKey}
          onClose={() => setCredentials(null)}
        />
      )}
    </div>
  );
}
```

- [ ] **Step 2: Verificar também se updateApp no service aceita os novos campos**

Abrir `src/services/api-apps.ts` e confirmar que a função `updateApp` passa `useCase` e `description` para o `db.update()`. Se não passar, adicionar:
```ts
if (patch.useCase !== undefined) updates.useCase = patch.useCase;
if (patch.description !== undefined) updates.description = patch.description;
```

- [ ] **Step 3: Verificar tipos**

```bash
npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add src/components/api-apps/AppDetailPage.tsx
git commit -m "feat: redesign AppDetailPage with scope categories, use case and detail grid"
```

---

## Task 8: Deploy e validação

- [ ] **Step 1: Build local**

```bash
npm run build
```

Saída esperada: sem erros TypeScript nem de compilação.

- [ ] **Step 2: Deploy para produção**

```bash
vercel --prod
```

Saída esperada: `READY`.

- [ ] **Step 3: Validar em produção**

1. Acessar `/app/api` → clicar "Novo aplicativo"
2. Verificar: campos Descrição, Caso de uso, URL do sistema, permissões com categorias/badges
3. Criar um app → verificar credenciais aparecem corretamente
4. Abrir o app criado → verificar detail grid com caso de uso, data de criação

- [ ] **Step 4: Commit final**

```bash
git add -A
git commit -m "feat: complete API apps redesign — new scope IDs, use case, categories UI"
```
