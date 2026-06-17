# Gestão de Taxas — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps usam checkbox.

**Goal:** Taxa global no banco (editável) + override por usuário (por direção); os 3 fluxos de dinheiro usam a taxa resolvida.

**Architecture:** Tabelas `fee_config` (singleton) + `user_fees` (override nullable por direção); `resolveFeeConfig(db,userId)` combina global+override com fallback `DEFAULT_FEE_CONFIG`; cobranca/envio/payment-link passam a resolver; admin edita via fns gated+auditadas.

**Tech Stack:** TanStack Start, Drizzle+Postgres, Vitest. Branch `frontend-tanstack-migration`.

**Spec:** `docs/superpowers/specs/2026-06-17-admin-taxas-design.md`

---

## Convenções
- `FeeConfig`/`FeeSchedule` de `@/domain/fee/fee-config` (`{ cashIn:{percentBps,fixedCents}, cashOut:{...} }`).
- Fallback nunca-zero: sem linha global → `DEFAULT_FEE_CONFIG` (mantém testes existentes verdes, pois `truncateAll` limpa `fee_config`).
- Server fn admin: `.middleware([adminMiddleware])` + `adminAudit`. Testes: `testDb`,`ensureMigrated`,`truncateAll`,`createUser`.

## File Structure
**Criar:** `src/db/schema/fees.ts`; `src/services/fee.ts`(+test); `src/lib/api/admin-taxas.functions.ts`; `src/routes/admin.taxas.tsx`.
**Modificar:** `src/db/schema/index.ts`; `src/services/cobranca.ts`; `src/services/envio.ts`; `src/services/payment-link.ts`; `src/components/admin/AdminShell.tsx`; `src/routes/admin.usuarios.$userId.tsx`; `migrations/`.

---

## Task 1: Schema fees + migration (com seed)

**Files:** Create `src/db/schema/fees.ts`; Modify `src/db/schema/index.ts`.

- [ ] **Step 1: Schema**

`src/db/schema/fees.ts`:
```ts
import { pgTable, text, integer, uuid, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

export const feeConfig = pgTable('fee_config', {
  id: text('id').primaryKey().default('global'),
  cashInPercentBps: integer('cash_in_percent_bps').notNull(),
  cashInFixedCents: integer('cash_in_fixed_cents').notNull(),
  cashOutPercentBps: integer('cash_out_percent_bps').notNull(),
  cashOutFixedCents: integer('cash_out_fixed_cents').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userFees = pgTable('user_fees', {
  userId: uuid('user_id').notNull().references(() => users.id).primaryKey(),
  cashInPercentBps: integer('cash_in_percent_bps'),
  cashInFixedCents: integer('cash_in_fixed_cents'),
  cashOutPercentBps: integer('cash_out_percent_bps'),
  cashOutFixedCents: integer('cash_out_fixed_cents'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type FeeConfigRow = typeof feeConfig.$inferSelect;
export type UserFeesRow = typeof userFees.$inferSelect;
```

- [ ] **Step 2: Export no índice** — em `src/db/schema/index.ts`: `export * from './fees';`

- [ ] **Step 3: Gerar migration + seed**

Run: `npx drizzle-kit generate`
Depois, EDITAR o SQL gerado adicionando o seed da global ao final:
```sql
INSERT INTO "fee_config" ("id","cash_in_percent_bps","cash_in_fixed_cents","cash_out_percent_bps","cash_out_fixed_cents")
VALUES ('global', 200, 50, 200, 50) ON CONFLICT ("id") DO NOTHING;
```

- [ ] **Step 4: Migration roda** — `npx vitest run src/test/db.smoke.test.ts` → PASS.

- [ ] **Step 5: Commit**
```bash
git add src/db/schema/fees.ts src/db/schema/index.ts migrations/
git commit -m "feat(admin): schema fee_config + user_fees (seed global)"
```

---

## Task 2: Service fee.ts (resolve + CRUD) — TDD

**Files:** Create `src/services/fee.ts` + `.test.ts`.

- [ ] **Step 1: Teste**

`src/services/fee.test.ts`:
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { setGlobalFeeConfig, getGlobalFeeConfig, setUserFees, clearUserFees, resolveFeeConfig } from './fee';
import { DEFAULT_FEE_CONFIG } from '@/domain/fee/fee-config';

describe('fee service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sem linha global → fallback DEFAULT', async () => {
    expect(await getGlobalFeeConfig(testDb)).toEqual(DEFAULT_FEE_CONFIG);
  });

  it('set/get global round-trip', async () => {
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 100, fixedCents: 0 }, cashOut: { percentBps: 300, fixedCents: 99 } });
    expect(await getGlobalFeeConfig(testDb)).toEqual({ cashIn: { percentBps: 100, fixedCents: 0 }, cashOut: { percentBps: 300, fixedCents: 99 } });
  });

  it('resolveFeeConfig sem override = global', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 150, fixedCents: 10 }, cashOut: { percentBps: 150, fixedCents: 10 } });
    expect(await resolveFeeConfig(testDb, user.id)).toEqual({ cashIn: { percentBps: 150, fixedCents: 10 }, cashOut: { percentBps: 150, fixedCents: 10 } });
  });

  it('override só cash-out: cash-in herda global', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 } });
    await setUserFees(testDb, user.id, { cashOutPercentBps: 0, cashOutFixedCents: 0 });
    expect(await resolveFeeConfig(testDb, user.id)).toEqual({ cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 0, fixedCents: 0 } });
  });

  it('clearUserFees volta pra global', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, { cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 } });
    await setUserFees(testDb, user.id, { cashInPercentBps: 0 });
    await clearUserFees(testDb, user.id);
    expect(await resolveFeeConfig(testDb, user.id)).toEqual({ cashIn: { percentBps: 200, fixedCents: 50 }, cashOut: { percentBps: 200, fixedCents: 50 } });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** → FAIL.

- [ ] **Step 3: Implementar `src/services/fee.ts`**

```ts
import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { feeConfig, userFees } from '@/db/schema';
import { DEFAULT_FEE_CONFIG, type FeeConfig } from '@/domain/fee/fee-config';
import { DomainError } from '@/lib/errors';

type AnyDb = DB | Parameters<Parameters<DB['transaction']>[0]>[0];

function validarSchedule(percentBps: number, fixedCents: number) {
  if (!Number.isInteger(percentBps) || percentBps < 0 || percentBps >= 10000) throw new DomainError('percentual inválido', 'INVALID_FEE');
  if (!Number.isInteger(fixedCents) || fixedCents < 0) throw new DomainError('taxa fixa inválida', 'INVALID_FEE');
}

export async function getGlobalFeeConfig(db: AnyDb): Promise<FeeConfig> {
  const [r] = await db.select().from(feeConfig).where(eq(feeConfig.id, 'global'));
  if (!r) return DEFAULT_FEE_CONFIG;
  return {
    cashIn: { percentBps: r.cashInPercentBps, fixedCents: r.cashInFixedCents },
    cashOut: { percentBps: r.cashOutPercentBps, fixedCents: r.cashOutFixedCents },
  };
}

export async function setGlobalFeeConfig(db: AnyDb, config: FeeConfig): Promise<void> {
  validarSchedule(config.cashIn.percentBps, config.cashIn.fixedCents);
  validarSchedule(config.cashOut.percentBps, config.cashOut.fixedCents);
  const values = {
    id: 'global',
    cashInPercentBps: config.cashIn.percentBps, cashInFixedCents: config.cashIn.fixedCents,
    cashOutPercentBps: config.cashOut.percentBps, cashOutFixedCents: config.cashOut.fixedCents,
    updatedAt: new Date(),
  };
  await db.insert(feeConfig).values(values).onConflictDoUpdate({ target: feeConfig.id, set: values });
}

export interface UserFeesPatch {
  cashInPercentBps?: number | null;
  cashInFixedCents?: number | null;
  cashOutPercentBps?: number | null;
  cashOutFixedCents?: number | null;
}

export async function getUserFees(db: AnyDb, userId: string): Promise<UserFeesPatch | null> {
  const [r] = await db.select().from(userFees).where(eq(userFees.userId, userId));
  if (!r) return null;
  return {
    cashInPercentBps: r.cashInPercentBps, cashInFixedCents: r.cashInFixedCents,
    cashOutPercentBps: r.cashOutPercentBps, cashOutFixedCents: r.cashOutFixedCents,
  };
}

export async function setUserFees(db: AnyDb, userId: string, patch: UserFeesPatch): Promise<void> {
  for (const [k, v] of Object.entries(patch)) {
    if (v != null && (!Number.isInteger(v) || v < 0 || (k.includes('Percent') && v >= 10000))) {
      throw new DomainError('valor de taxa inválido', 'INVALID_FEE');
    }
  }
  const values = { userId, ...patch, updatedAt: new Date() };
  await db.insert(userFees).values(values).onConflictDoUpdate({ target: userFees.userId, set: { ...patch, updatedAt: new Date() } });
}

export async function clearUserFees(db: AnyDb, userId: string): Promise<void> {
  await db.delete(userFees).where(eq(userFees.userId, userId));
}

export async function resolveFeeConfig(db: AnyDb, userId: string): Promise<FeeConfig> {
  const global = await getGlobalFeeConfig(db);
  const ov = await getUserFees(db, userId);
  if (!ov) return global;
  return {
    cashIn: {
      percentBps: ov.cashInPercentBps ?? global.cashIn.percentBps,
      fixedCents: ov.cashInFixedCents ?? global.cashIn.fixedCents,
    },
    cashOut: {
      percentBps: ov.cashOutPercentBps ?? global.cashOut.percentBps,
      fixedCents: ov.cashOutFixedCents ?? global.cashOut.fixedCents,
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar** → 5 PASS.

- [ ] **Step 5: Commit**
```bash
git add src/services/fee.ts src/services/fee.test.ts
git commit -m "feat(admin): service fee (resolveFeeConfig global+override)"
```

---

## Task 3: Wiring nos 3 fluxos

**Files:** Modify `src/services/cobranca.ts`, `src/services/envio.ts`, `src/services/payment-link.ts`.

- [ ] **Step 1: cobranca.ts**

Trocar a linha 31 (`cashInFace(input.valorCents, DEFAULT_FEE_CONFIG.cashIn)`) por:
```ts
  const { resolveFeeConfig } = await import('@/services/fee');
  const feeCfg = await resolveFeeConfig(db, input.userId);
  const { feeCents, netCreditCents } = cashInFace(input.valorCents, feeCfg.cashIn);
```
Remover o import agora não usado de `DEFAULT_FEE_CONFIG` se não for mais referenciado no arquivo (conferir).

- [ ] **Step 2: envio.ts**

Trocar a linha 46 por:
```ts
  const { resolveFeeConfig } = await import('@/services/fee');
  const feeCfg = await resolveFeeConfig(db, input.userId);
  const { feeCents, totalDebitCents } = cashOut(input.amountCents, feeCfg.cashOut);
```
Remover import não usado de `DEFAULT_FEE_CONFIG` se aplicável.

- [ ] **Step 3: payment-link.ts (dentro da transação, dono do link)**

Antes do bloco `cashInNet/cashInFace` (linha ~217), resolver pela conta do dono `l.userId` usando `tx`:
```ts
    const { resolveFeeConfig } = await import('@/services/fee');
    const feeCfg = await resolveFeeConfig(tx, l.userId);
```
E trocar:
```ts
    const result = args.modoLiquido
      ? cashInNet(base, feeCfg.cashIn)
      : cashInFace(base, feeCfg.cashIn);
```
(usar o nome de variável/condição que já existe ali — apenas trocar `DEFAULT_FEE_CONFIG.cashIn` por `feeCfg.cashIn`). Remover import não usado se aplicável.

- [ ] **Step 4: Rodar testes dos fluxos**

Run: `npx vitest run src/services/cobranca.test.ts src/services/envio.test.ts src/services/payment-link.test.ts src/services/payment-link-checkout.test.ts`
Expected: PASS. Como `truncateAll` limpa `fee_config`, `resolveFeeConfig` cai no `DEFAULT_FEE_CONFIG` (mesmos 200/50) → comportamento default inalterado. Se algum teste semear taxa custom, ajustar.

- [ ] **Step 5: Tipos**

Run: `npx tsc --noEmit 2>&1 | grep -E "cobranca|envio|payment-link" | grep "error TS"` → vazio.

- [ ] **Step 6: Commit**
```bash
git add src/services/cobranca.ts src/services/envio.ts src/services/payment-link.ts
git commit -m "feat(admin): fluxos usam resolveFeeConfig (taxa do banco)"
```

---

## Task 4: Server fns admin-taxas

**Files:** Create `src/lib/api/admin-taxas.functions.ts`.

- [ ] **Step 1: Implementar**

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

const schedule = z.object({ percentBps: z.number().int().min(0).max(9999), fixedCents: z.number().int().min(0) });
const config = z.object({ cashIn: schedule, cashOut: schedule });

async function audit(context: { adminUserId: string; ip: string; userAgent: string }, action: string, resource: string) {
  const { getDb } = await import('@/lib/server/db.server');
  const { adminAudit } = await import('@/services/admin/access');
  await adminAudit(getDb(), { actorUserId: context.adminUserId, action, resource, ip: context.ip, userAgent: context.userAgent, result: 'success' });
}

export const getTaxasFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { getGlobalFeeConfig } = await import('@/services/fee');
  return { global: await getGlobalFeeConfig(getDb()) };
});

export const setTaxaGlobalFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware]).inputValidator(config)
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setGlobalFeeConfig } = await import('@/services/fee');
    await setGlobalFeeConfig(getDb(), data);
    await audit(context, 'admin.fees.global', 'global');
    return { ok: true as const };
  });

const patch = z.object({
  cashInPercentBps: z.number().int().min(0).max(9999).nullable().optional(),
  cashInFixedCents: z.number().int().min(0).nullable().optional(),
  cashOutPercentBps: z.number().int().min(0).max(9999).nullable().optional(),
  cashOutFixedCents: z.number().int().min(0).nullable().optional(),
});

export const getUserFeesFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).inputValidator(z.object({ userId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { getUserFees } = await import('@/services/fee');
    return getUserFees(getDb(), data.userId);
  });

export const setUserFeesFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware]).inputValidator(z.object({ userId: z.string().uuid() }).and(patch))
  .handler(async ({ context, data }) => {
    const { userId, ...rest } = data;
    const { getDb } = await import('@/lib/server/db.server');
    const { setUserFees } = await import('@/services/fee');
    await setUserFees(getDb(), userId, rest);
    await audit(context, 'admin.fees.user', userId);
    return { ok: true as const };
  });

export const clearUserFeesFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware]).inputValidator(z.object({ userId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { clearUserFees } = await import('@/services/fee');
    await clearUserFees(getDb(), data.userId);
    await audit(context, 'admin.fees.user.clear', data.userId);
    return { ok: true as const };
  });
```

- [ ] **Step 2: Tipos** — `npx tsc --noEmit 2>&1 | grep "admin-taxas" | grep "error TS"` → vazio.

- [ ] **Step 3: Commit**
```bash
git add src/lib/api/admin-taxas.functions.ts
git commit -m "feat(admin): server fns de taxas (global + por usuario)"
```

---

## Task 5: UI — /admin/taxas + nav + seção no detalhe do usuário

**Files:** Create `src/routes/admin.taxas.tsx`; Modify `src/components/admin/AdminShell.tsx`, `src/routes/admin.usuarios.$userId.tsx`.

- [ ] **Step 1: Habilitar nav "Taxas"**

Em `src/components/admin/AdminShell.tsx`, trocar a linha de Taxas para:
`{ to: '/admin/taxas', label: 'Taxas', icon: Percent, enabled: true },`

- [ ] **Step 2: Rota /admin/taxas**

`src/routes/admin.taxas.tsx`:
```tsx
import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getTaxasFn, setTaxaGlobalFn } from '@/lib/api/admin-taxas.functions';

export const Route = createFileRoute('/admin/taxas')({
  head: () => ({ meta: [{ title: 'Admin — Taxas' }] }),
  component: Taxas,
});

function Campo({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block text-sm">{label}
      <input value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
    </label>
  );
}

function Taxas() {
  const { data } = useQuery({ queryKey: ['admin-taxas'], queryFn: () => getTaxasFn() });
  const [ciP, setCiP] = useState(''); const [ciF, setCiF] = useState('');
  const [coP, setCoP] = useState(''); const [coF, setCoF] = useState('');

  useEffect(() => {
    if (!data) return;
    setCiP(String(data.global.cashIn.percentBps / 100)); setCiF(String(data.global.cashIn.fixedCents / 100));
    setCoP(String(data.global.cashOut.percentBps / 100)); setCoF(String(data.global.cashOut.fixedCents / 100));
  }, [data]);

  const salvar = useMutation({
    mutationFn: () => setTaxaGlobalFn({ data: {
      cashIn: { percentBps: Math.round(parseFloat(ciP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(ciF.replace(',', '.')) * 100) },
      cashOut: { percentBps: Math.round(parseFloat(coP.replace(',', '.')) * 100), fixedCents: Math.round(parseFloat(coF.replace(',', '.')) * 100) },
    } }),
    onSuccess: () => toast.success('Taxas atualizadas'),
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Falha'),
  });

  return (
    <div className="max-w-lg space-y-5">
      <h1 className="text-xl font-bold text-foreground">Taxas globais</h1>
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-sm font-semibold text-foreground">Recebimento (cash-in)</p>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Percentual (%)" value={ciP} onChange={setCiP} />
          <Campo label="Fixo (R$)" value={ciF} onChange={setCiF} />
        </div>
        <p className="text-sm font-semibold text-foreground">Envio (cash-out)</p>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Percentual (%)" value={coP} onChange={setCoP} />
          <Campo label="Fixo (R$)" value={coF} onChange={setCoF} />
        </div>
        <button onClick={() => salvar.mutate()} disabled={salvar.isPending} className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {salvar.isPending ? 'Salvando...' : 'Salvar taxas'}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">Override por usuário fica na tela de cada usuário.</p>
    </div>
  );
}
```

- [ ] **Step 3: Seção de override no detalhe do usuário**

Em `src/routes/admin.usuarios.$userId.tsx`, adicionar (após os botões de export) um bloco simples que lê `getUserFeesFn` e permite definir/limpar. Imports:
```tsx
import { getUserFeesFn, setUserFeesFn, clearUserFeesFn } from '@/lib/api/admin-taxas.functions';
```
Dentro do componente:
```tsx
  const { data: uf } = useQuery({ queryKey: ['admin-userfees', userId], queryFn: () => getUserFeesFn({ data: { userId } }) });
  const salvarFee = useMutation({
    mutationFn: (p: { cashOutPercentBps?: number | null; cashOutFixedCents?: number | null }) => setUserFeesFn({ data: { userId, ...p } }),
    onSuccess: () => { toast.success('Taxa do usuário atualizada'); qc.invalidateQueries({ queryKey: ['admin-userfees', userId] }); },
  });
  const limparFee = useMutation({
    mutationFn: () => clearUserFeesFn({ data: { userId } }),
    onSuccess: () => { toast.success('Override removido'); qc.invalidateQueries({ queryKey: ['admin-userfees', userId] }); },
  });
```
E no JSX, um card:
```tsx
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="mb-2 text-sm font-semibold text-foreground">Taxa especial (override)</p>
        <p className="mb-3 text-xs text-muted-foreground">{uf ? 'Override ativo (campos nulos herdam a global).' : 'Sem override — usa a taxa global.'}</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => { const v = prompt('Cash-out % (vazio = herdar):', ''); const f = prompt('Cash-out fixo R$ (vazio = herdar):', ''); salvarFee.mutate({ cashOutPercentBps: v ? Math.round(parseFloat(v.replace(',', '.')) * 100) : null, cashOutFixedCents: f ? Math.round(parseFloat(f.replace(',', '.')) * 100) : null }); }} className="rounded-xl border border-border px-4 py-2 text-sm">Definir cash-out</button>
          {uf && <button onClick={() => limparFee.mutate()} className="rounded-xl border border-destructive px-4 py-2 text-sm text-destructive">Remover override</button>}
        </div>
      </div>
```
(O `qc` (`useQueryClient`) já existe no componente de detalhe.)

- [ ] **Step 4: Build + tipos**

Run: `npx vite build 2>&1 | grep -iE "error during|✓ built" | tail -3` → `✓ built` (rota `/admin/taxas` registrada).
Run: `npx tsc --noEmit 2>&1 | grep -E "admin.taxas|admin.usuarios" | grep "error TS"` → vazio.

- [ ] **Step 5: Commit**
```bash
git add src/routes/admin.taxas.tsx src/components/admin/AdminShell.tsx 'src/routes/admin.usuarios.$userId.tsx' src/routeTree.gen.ts
git commit -m "feat(admin): UI de taxas (global + override por usuario)"
```

---

## Task 6: Verificação final

- [ ] **Step 1:** `npx vitest run` → tudo verde.
- [ ] **Step 2:** `npx tsc --noEmit 2>&1 | grep "error TS" | grep -v "vite.config"` → vazio.
- [ ] **Step 3:** `npx vite build 2>&1 | tail -5` → `✓ built`.

---

## Cobertura do spec
- §2 tabelas → Task 1. §3 resolveFeeConfig+CRUD → Task 2. §4 wiring → Task 3. §5 server fns → Task 4; UI → Task 5. §6 segurança (gate+audit+validação) → Tasks 2,4. §7 testes → Tasks 2,3.
- Migração de produção `fee_config`/`user_fees`: aplicar via `npm run db:migrate` no deploy.

## Pendências (futuro)
- Histórico/versionamento de taxas. Taxa por faixa de valor. UI de override mais rica (form em vez de prompt).
