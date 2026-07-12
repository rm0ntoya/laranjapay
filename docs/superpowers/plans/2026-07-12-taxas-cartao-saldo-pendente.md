# Taxas de Cartão por Parcela + Saldo Pendente + Juros Repassados — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cobrar taxa de cartão por faixa de parcela (custo Asaas + margem), segurar o saldo de cartão como "Saldo Pendente" por N dias após a liquidação, e permitir o vendedor definir "sem juros até Nx" (repassando juros ao comprador acima do limite).

**Architecture:** Duas tabelas de config (`card_settings` global + `card_fee_tiers` 4 faixas), consumidas por `resolveCardFee` no checkout de cartão. O crédito de saldo migra do webhook `RECEIVED` (imediato) para um cron de liberação que roda após um hold; "Saldo Pendente" é calculado por consulta das cobranças recebidas-não-liberadas. `feeMode` do cartão passa a ser decidido por parcela (`<= limite` absorve, `>` repassa) via campo `max_installments_no_interest` no link.

**Tech Stack:** TanStack Start (server fns + rotas de cron), Drizzle/Postgres (Neon), Vitest, Asaas API.

## Global Constraints

- **Working dir:** `/Users/r.montoya/projetos/ultrapay/.claude/worktrees/carteira-asaas` (branch `worktree-carteira-asaas`). NUNCA commitar `a.js`, `b.js`, `c.js`.
- **PCI:** número do cartão e CVV nunca são persistidos, logados nem retornados. Este plano não toca no manuseio do cartão em si.
- **Migrations:** drizzle-kit generate está quebrado neste repo — escrever SQL à mão em `migrations/`, padrão `IF NOT EXISTS` / `DO $$ ... EXCEPTION WHEN duplicate_object`. Registrar cada uma em `migrations/meta/_journal.json` (última idx é 75; próximas 76, 77; `when` = anterior + 100000; `version: "7"`, `breakpoints: true`). NÃO usar `ALTER TYPE ... ADD VALUE` (evitado por design — usamos colunas, não novos valores de enum).
- **Testes:** `npx --no-install vitest run <arquivo>` com postgres local (`DATABASE_URL_TEST` em `.env.test`). `fileParallelism: false` já configurado. Baseline de falhas pré-existentes a IGNORAR: `src/lib/payments/onlyup/auth.test.ts` (1 falha `res.text is not a function`), `src/lib/payments/instance.test.ts` (3 falhas `db.select is not a function`), `src/lib/payments/asaas/webhook-handler.test.ts` (1 falha `transação inexistente em TRANSFER_DONE`, deadlock/FK de concorrência). Deadlocks intermitentes de `TRUNCATE` em suites rodadas juntas NÃO são regressão — rode a suite isolada pra confirmar.
- **Typecheck:** `npx tsc --noEmit -p .` deve ficar limpo ao fim de cada task.
- **Commits:** português, Conventional Commits, trailer `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.
- **Custos Asaas seed (bps + cents):** à vista 299bps+49; 2-6x 349bps+49; 7-12x 399bps+49; 13-21x 429bps+49. Margem default 0. `hold_days` default 2. `min_amount_cents` default 500.
- **FeeSchedule** (de `@/domain/fee/fee-config`): `{ percentBps: number; fixedCents: number }`. `fee(baseCents, s)` = `ceil(base*bps/10000)+fixed`. `cashInFace(v, s)` = comprador paga v, recebe v−fee. `cashInNet(net, s)` = comprador paga face tal que face−fee=net.

---

## File Structure

- `src/db/schema/card-fees.ts` (novo) — tabelas `cardSettings`, `cardFeeTiers`.
- `src/db/schema/index.ts` (modificar) — exportar o novo schema.
- `src/db/schema/card-cobrancas.ts` (modificar) — colunas `availableAt`, `releasedAt`.
- `src/db/schema/payment-links.ts` (modificar) — coluna `maxInstallmentsNoInterest`.
- `migrations/0076_card_fee_config.sql` + `migrations/0077_card_hold_and_no_interest.sql` (novos).
- `src/services/card-fee.ts` (novo) — `getCardSettings`, `getCardFeeTiers`, `setCardFeeConfig`, `resolveCardFee`.
- `src/services/card-fee.test.ts` (novo).
- `src/services/card-balance-release.ts` (novo) — `liberarSaldoCartaoVencido`, `getSaldoPendenteCartao`.
- `src/services/card-balance-release.test.ts` (novo).
- `src/services/card-checkout.ts` (modificar) — fee por tier + feeMode dinâmico no create; RECEIVED sem crédito imediato.
- `src/lib/api/admin-card-fee.functions.ts` (novo) — get/set config (admin).
- `src/lib/api/payment-link.functions.ts` (modificar) — zod `maxInstallmentsNoInterest`; `previewCardInstallmentsFn`.
- `src/services/payment-link.ts` (modificar) — `maxInstallmentsNoInterest` no CriarLinkArgs/insert/update/CheckoutView; `previewCardInstallments`.
- `src/routes/admin.taxas-cartao.tsx` (novo).
- `src/components/app/LinkEditor.tsx` (modificar) — campo "sem juros até Nx".
- `src/routes/pay.$slug.tsx` (modificar) — select de parcelas com preview real.
- `src/routes/api/cron/card-balance-release.ts` (novo).
- `vercel.json` (modificar) — registrar o cron.
- `src/services/dashboard.ts`, `src/routes/api/v2/balance.ts`, `src/services/admin/usuarios.ts` (modificar) — fonte do "pendente".

---

## GRUPO A — Config de taxa de cartão

### Task A1: Schema + migration das tabelas de config de cartão

**Files:**
- Create: `src/db/schema/card-fees.ts`
- Modify: `src/db/schema/index.ts`
- Create: `migrations/0076_card_fee_config.sql`
- Modify: `migrations/meta/_journal.json`

**Interfaces:**
- Produces: `cardSettings` (1 linha `id='global'`), `cardFeeTiers` (4 linhas). Types `CardSettingsRow`, `CardFeeTierRow`.

- [ ] **Step 1: Criar `src/db/schema/card-fees.ts`**

```typescript
import { pgTable, text, integer, timestamp } from 'drizzle-orm/pg-core';

/** Config global de cartão (1 linha, id='global'). Margem é aplicada sobre o custo de cada
 *  faixa para gerar o valor cobrado do vendedor. hold_days = dias que o saldo fica pendente
 *  após o RECEIVED da Asaas antes de virar saldo disponível. */
export const cardSettings = pgTable('card_settings', {
  id: text('id').primaryKey().default('global'),
  marginPercentBps: integer('margin_percent_bps').notNull().default(0),
  marginFixedCents: integer('margin_fixed_cents').notNull().default(0),
  holdDays: integer('hold_days').notNull().default(2),
  minAmountCents: integer('min_amount_cents').notNull().default(500),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Faixas de parcela. cost_* = nosso custo na Asaas; charged_* = cobrado do vendedor
 *  (cost + margem, recalculado ao salvar). Lookup por installmentCount em [min,max]. */
export const cardFeeTiers = pgTable('card_fee_tiers', {
  id: text('id').primaryKey(), // 'a_vista' | 'p2_6' | 'p7_12' | 'p13_21'
  minInstallments: integer('min_installments').notNull(),
  maxInstallments: integer('max_installments').notNull(),
  costPercentBps: integer('cost_percent_bps').notNull(),
  costFixedCents: integer('cost_fixed_cents').notNull(),
  chargedPercentBps: integer('charged_percent_bps').notNull(),
  chargedFixedCents: integer('charged_fixed_cents').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type CardSettingsRow = typeof cardSettings.$inferSelect;
export type CardFeeTierRow = typeof cardFeeTiers.$inferSelect;
```

- [ ] **Step 2: Exportar em `src/db/schema/index.ts`** — adicionar a linha (após o export de `card-cobrancas`):

```typescript
export * from './card-fees';
```

- [ ] **Step 3: Criar `migrations/0076_card_fee_config.sql`**

```sql
CREATE TABLE IF NOT EXISTS card_settings (
  id text PRIMARY KEY DEFAULT 'global',
  margin_percent_bps integer NOT NULL DEFAULT 0,
  margin_fixed_cents integer NOT NULL DEFAULT 0,
  hold_days integer NOT NULL DEFAULT 2,
  min_amount_cents integer NOT NULL DEFAULT 500,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO card_settings (id) VALUES ('global') ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS card_fee_tiers (
  id text PRIMARY KEY,
  min_installments integer NOT NULL,
  max_installments integer NOT NULL,
  cost_percent_bps integer NOT NULL,
  cost_fixed_cents integer NOT NULL,
  charged_percent_bps integer NOT NULL,
  charged_fixed_cents integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Seed com os custos reais da Asaas; charged = cost (margem 0 default), admin ajusta.
INSERT INTO card_fee_tiers (id, min_installments, max_installments, cost_percent_bps, cost_fixed_cents, charged_percent_bps, charged_fixed_cents) VALUES
  ('a_vista', 1, 1, 299, 49, 299, 49),
  ('p2_6',    2, 6, 349, 49, 349, 49),
  ('p7_12',   7, 12, 399, 49, 399, 49),
  ('p13_21',  13, 21, 429, 49, 429, 49)
ON CONFLICT (id) DO NOTHING;
```

- [ ] **Step 4: Registrar no journal** — em `migrations/meta/_journal.json`, append no array `entries`:

```json
{ "idx": 76, "version": "7", "when": 1783807400000, "tag": "0076_card_fee_config", "breakpoints": true }
```

- [ ] **Step 5: Rodar migration nos testes + typecheck**

Run: `npx tsc --noEmit -p .`
Expected: `TypeScript: No errors found` (o novo schema compila).

Run: `npx --no-install vitest run src/services/card-checkout.test.ts`
Expected: PASS (a suite aplica migrations via `ensureMigrated`; 0076 roda sem erro).

- [ ] **Step 6: Commit**

```bash
git add src/db/schema/card-fees.ts src/db/schema/index.ts migrations/0076_card_fee_config.sql migrations/meta/_journal.json
git commit -m "feat(card): schema card_settings + card_fee_tiers com custos Asaas seedados"
```

---

### Task A2: Serviço `card-fee.ts` (get/set/resolve) + testes

**Files:**
- Create: `src/services/card-fee.ts`
- Create: `src/services/card-fee.test.ts`

**Interfaces:**
- Consumes: `cardSettings`, `cardFeeTiers` (Task A1); `AnyDb` de `@/services/ledger`; `FeeSchedule` de `@/domain/fee/fee-config`.
- Produces:
  - `getCardSettings(db): Promise<{ marginPercentBps: number; marginFixedCents: number; holdDays: number; minAmountCents: number }>`
  - `getCardFeeTiers(db): Promise<CardFeeTierRow[]>`
  - `setCardFeeConfig(db, args: SetCardFeeArgs): Promise<void>` onde `SetCardFeeArgs = { tiers: { id: string; costPercentBps: number; costFixedCents: number }[]; marginPercentBps: number; marginFixedCents: number; holdDays: number; minAmountCents: number }`
  - `resolveCardFee(db, installmentCount: number): Promise<{ charged: FeeSchedule; cost: FeeSchedule }>`

- [ ] **Step 1: Escrever os testes primeiro — `src/services/card-fee.test.ts`**

```typescript
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { getCardSettings, getCardFeeTiers, setCardFeeConfig, resolveCardFee } from './card-fee';

describe('card-fee', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('getCardSettings retorna defaults do seed (margem 0, hold 2, min 500)', async () => {
    const s = await getCardSettings(testDb);
    expect(s).toEqual({ marginPercentBps: 0, marginFixedCents: 0, holdDays: 2, minAmountCents: 500 });
  });

  it('getCardFeeTiers retorna as 4 faixas seedadas com custos Asaas', async () => {
    const tiers = await getCardFeeTiers(testDb);
    expect(tiers).toHaveLength(4);
    const aVista = tiers.find(t => t.id === 'a_vista')!;
    expect(aVista.costPercentBps).toBe(299);
    expect(aVista.costFixedCents).toBe(49);
  });

  it('resolveCardFee escolhe a faixa por installmentCount', async () => {
    expect((await resolveCardFee(testDb, 1)).charged).toEqual({ percentBps: 299, fixedCents: 49 });
    expect((await resolveCardFee(testDb, 6)).charged).toEqual({ percentBps: 349, fixedCents: 49 });
    expect((await resolveCardFee(testDb, 7)).charged).toEqual({ percentBps: 399, fixedCents: 49 });
    expect((await resolveCardFee(testDb, 12)).charged).toEqual({ percentBps: 399, fixedCents: 49 });
    expect((await resolveCardFee(testDb, 1)).cost).toEqual({ percentBps: 299, fixedCents: 49 });
  });

  it('resolveCardFee faz fallback pra faixa à vista se installmentCount não cair em nenhuma', async () => {
    // 99x não existe faixa — fallback à vista (não deixa a cobrança sem taxa)
    expect((await resolveCardFee(testDb, 99)).charged).toEqual({ percentBps: 299, fixedCents: 49 });
  });

  it('setCardFeeConfig recalcula charged = cost + margem e persiste settings', async () => {
    await setCardFeeConfig(testDb, {
      tiers: [
        { id: 'a_vista', costPercentBps: 299, costFixedCents: 49 },
        { id: 'p2_6', costPercentBps: 349, costFixedCents: 49 },
        { id: 'p7_12', costPercentBps: 399, costFixedCents: 49 },
        { id: 'p13_21', costPercentBps: 429, costFixedCents: 49 },
      ],
      marginPercentBps: 150, marginFixedCents: 20, holdDays: 3, minAmountCents: 1000,
    });
    const aVista = await resolveCardFee(testDb, 1);
    expect(aVista.charged).toEqual({ percentBps: 299 + 150, fixedCents: 49 + 20 });
    expect(aVista.cost).toEqual({ percentBps: 299, fixedCents: 49 });
    expect(await getCardSettings(testDb)).toEqual({ marginPercentBps: 150, marginFixedCents: 20, holdDays: 3, minAmountCents: 1000 });
  });
});
```

- [ ] **Step 2: Rodar — deve falhar (módulo não existe)**

Run: `npx --no-install vitest run src/services/card-fee.test.ts`
Expected: FAIL (`Cannot find module './card-fee'`).

- [ ] **Step 3: Implementar `src/services/card-fee.ts`**

```typescript
import { eq, and, lte, gte } from 'drizzle-orm';
import type { AnyDb } from '@/services/ledger';
import type { FeeSchedule } from '@/domain/fee/fee-config';
import { cardSettings, cardFeeTiers, type CardFeeTierRow } from '@/db/schema';

const DEFAULT_SETTINGS = { marginPercentBps: 0, marginFixedCents: 0, holdDays: 2, minAmountCents: 500 };

export async function getCardSettings(db: AnyDb) {
  const [r] = await db.select().from(cardSettings).where(eq(cardSettings.id, 'global'));
  if (!r) return DEFAULT_SETTINGS;
  return {
    marginPercentBps: r.marginPercentBps,
    marginFixedCents: r.marginFixedCents,
    holdDays: r.holdDays,
    minAmountCents: r.minAmountCents,
  };
}

export async function getCardFeeTiers(db: AnyDb): Promise<CardFeeTierRow[]> {
  return db.select().from(cardFeeTiers).orderBy(cardFeeTiers.minInstallments);
}

export interface SetCardFeeArgs {
  tiers: { id: string; costPercentBps: number; costFixedCents: number }[];
  marginPercentBps: number;
  marginFixedCents: number;
  holdDays: number;
  minAmountCents: number;
}

export async function setCardFeeConfig(db: AnyDb, args: SetCardFeeArgs): Promise<void> {
  for (const t of args.tiers) {
    await db.update(cardFeeTiers).set({
      costPercentBps: t.costPercentBps,
      costFixedCents: t.costFixedCents,
      chargedPercentBps: t.costPercentBps + args.marginPercentBps,
      chargedFixedCents: t.costFixedCents + args.marginFixedCents,
      updatedAt: new Date(),
    }).where(eq(cardFeeTiers.id, t.id));
  }
  await db.insert(cardSettings)
    .values({
      id: 'global',
      marginPercentBps: args.marginPercentBps,
      marginFixedCents: args.marginFixedCents,
      holdDays: args.holdDays,
      minAmountCents: args.minAmountCents,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: cardSettings.id,
      set: {
        marginPercentBps: args.marginPercentBps,
        marginFixedCents: args.marginFixedCents,
        holdDays: args.holdDays,
        minAmountCents: args.minAmountCents,
        updatedAt: new Date(),
      },
    });
}

/** Faixa cujo [min,max] contém installmentCount; fallback à faixa à vista (nunca deixa a
 *  cobrança sem taxa). charged = cobrado do vendedor; cost = nosso custo (custoGateway). */
export async function resolveCardFee(db: AnyDb, installmentCount: number): Promise<{ charged: FeeSchedule; cost: FeeSchedule }> {
  const [tier] = await db.select().from(cardFeeTiers).where(and(
    lte(cardFeeTiers.minInstallments, installmentCount),
    gte(cardFeeTiers.maxInstallments, installmentCount),
  ));
  const chosen = tier ?? (await db.select().from(cardFeeTiers).where(eq(cardFeeTiers.id, 'a_vista')))[0];
  return {
    charged: { percentBps: chosen.chargedPercentBps, fixedCents: chosen.chargedFixedCents },
    cost: { percentBps: chosen.costPercentBps, fixedCents: chosen.costFixedCents },
  };
}
```

- [ ] **Step 4: Rodar os testes — devem passar**

Run: `npx --no-install vitest run src/services/card-fee.test.ts`
Expected: PASS (5 tests). `npx tsc --noEmit -p .` limpo.

- [ ] **Step 5: Commit**

```bash
git add src/services/card-fee.ts src/services/card-fee.test.ts
git commit -m "feat(card): serviço card-fee (resolve por faixa, set recalcula charged=cost+margem)"
```

---

### Task A3: Admin server fns + rota `/admin/taxas-cartao`

**Files:**
- Create: `src/lib/api/admin-card-fee.functions.ts`
- Create: `src/routes/admin.taxas-cartao.tsx`
- Modify: `src/components/admin/AdminShell.tsx` (adicionar link no nav)

**Interfaces:**
- Consumes: `getCardFeeTiers`, `getCardSettings`, `setCardFeeConfig` (Task A2); `adminMiddleware` de `./admin.functions`; `adminAudit` de `@/services/admin/access`.
- Produces: `getCardFeeConfigFn` (GET), `setCardFeeConfigFn` (POST).

- [ ] **Step 1: Criar `src/lib/api/admin-card-fee.functions.ts`**

```typescript
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { adminMiddleware } from './admin.functions';

export const getCardFeeConfigFn = createServerFn({ method: 'GET' }).middleware([adminMiddleware]).handler(async () => {
  const { getDb } = await import('@/lib/server/db.server');
  const { getCardFeeTiers, getCardSettings } = await import('@/services/card-fee');
  const db = getDb();
  const [tiers, settings] = await Promise.all([getCardFeeTiers(db), getCardSettings(db)]);
  return {
    tiers: tiers.map(t => ({
      id: t.id, minInstallments: t.minInstallments, maxInstallments: t.maxInstallments,
      costPercentBps: t.costPercentBps, costFixedCents: t.costFixedCents,
      chargedPercentBps: t.chargedPercentBps, chargedFixedCents: t.chargedFixedCents,
    })),
    ...settings,
  };
});

const tierSchema = z.object({
  id: z.enum(['a_vista', 'p2_6', 'p7_12', 'p13_21']),
  costPercentBps: z.number().int().min(0).max(10000),
  costFixedCents: z.number().int().min(0),
});

export const setCardFeeConfigFn = createServerFn({ method: 'POST' }).middleware([adminMiddleware])
  .inputValidator(z.object({
    tiers: z.array(tierSchema).length(4),
    marginPercentBps: z.number().int().min(0).max(10000),
    marginFixedCents: z.number().int().min(0),
    holdDays: z.number().int().min(0).max(90),
    minAmountCents: z.number().int().min(0),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { setCardFeeConfig } = await import('@/services/card-fee');
    const { adminAudit } = await import('@/services/admin/access');
    const db = getDb();
    await setCardFeeConfig(db, data);
    await adminAudit(db, {
      actorUserId: context.adminUserId, action: 'admin.card_fee.update',
      resource: 'global', ip: context.ip, userAgent: context.userAgent, result: 'success',
    });
    return { ok: true as const };
  });
```

- [ ] **Step 2: Criar `src/routes/admin.taxas-cartao.tsx`** (padrão de `src/routes/admin.taxas-whatsapp.tsx` — ler antes)

```tsx
import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getCardFeeConfigFn, setCardFeeConfigFn } from '@/lib/api/admin-card-fee.functions';

export const Route = createFileRoute('/admin/taxas-cartao')({
  head: () => ({ meta: [{ title: 'Admin — Taxas Cartão' }] }),
  component: TaxasCartao,
});

const TIER_LABEL: Record<string, string> = {
  a_vista: 'À vista (1x)', p2_6: '2 a 6x', p7_12: '7 a 12x', p13_21: '13 a 21x',
};

function parseNum(v: string): number { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) ? n : 0; }

function TaxasCartao() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['admin-card-fee'], queryFn: () => getCardFeeConfigFn() });

  const [costs, setCosts] = useState<Record<string, { p: string; f: string }>>({});
  const [marginP, setMarginP] = useState(''); const [marginF, setMarginF] = useState('');
  const [holdDays, setHoldDays] = useState(''); const [minAmount, setMinAmount] = useState('');

  useEffect(() => {
    if (!data) return;
    const c: Record<string, { p: string; f: string }> = {};
    for (const t of data.tiers) c[t.id] = { p: String(t.costPercentBps / 100), f: String(t.costFixedCents / 100) };
    setCosts(c);
    setMarginP(String(data.marginPercentBps / 100)); setMarginF(String(data.marginFixedCents / 100));
    setHoldDays(String(data.holdDays)); setMinAmount(String(data.minAmountCents / 100));
  }, [data]);

  const salvar = useMutation({
    mutationFn: () => setCardFeeConfigFn({ data: {
      tiers: (data?.tiers ?? []).map(t => ({
        id: t.id as 'a_vista' | 'p2_6' | 'p7_12' | 'p13_21',
        costPercentBps: Math.round(parseNum(costs[t.id]?.p ?? '0') * 100),
        costFixedCents: Math.round(parseNum(costs[t.id]?.f ?? '0') * 100),
      })),
      marginPercentBps: Math.round(parseNum(marginP) * 100),
      marginFixedCents: Math.round(parseNum(marginF) * 100),
      holdDays: Math.round(parseNum(holdDays)),
      minAmountCents: Math.round(parseNum(minAmount) * 100),
    } }),
    onSuccess: () => { toast.success('Taxas de cartão atualizadas.'); qc.invalidateQueries({ queryKey: ['admin-card-fee'] }); },
    onError: (e) => toast.error((e as { message?: string })?.message ?? 'Não foi possível salvar.'),
  });

  if (isLoading || !data) return <p className="text-sm text-muted-foreground">Carregando…</p>;

  const inputCls = 'mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm';

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-xl font-bold text-foreground">Taxas de Cartão</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Custo por faixa de parcela (Asaas). O valor cobrado do vendedor é o custo + a margem global.
        </p>
      </div>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-base font-semibold text-foreground">Custo por faixa (Asaas)</p>
        {data.tiers.map((t) => {
          const p = parseNum(costs[t.id]?.p ?? '0'), f = parseNum(costs[t.id]?.f ?? '0');
          const cobradoP = p + parseNum(marginP), cobradoF = f + parseNum(marginF);
          return (
            <div key={t.id} className="grid grid-cols-[1fr_1fr_1fr] items-end gap-3">
              <label className="block text-sm">{TIER_LABEL[t.id]} — custo %
                <input value={costs[t.id]?.p ?? ''} onChange={(e) => setCosts(c => ({ ...c, [t.id]: { ...c[t.id], p: e.target.value } }))} inputMode="decimal" className={inputCls} />
              </label>
              <label className="block text-sm">custo fixo R$
                <input value={costs[t.id]?.f ?? ''} onChange={(e) => setCosts(c => ({ ...c, [t.id]: { ...c[t.id], f: e.target.value } }))} inputMode="decimal" className={inputCls} />
              </label>
              <p className="text-xs text-muted-foreground pb-2">cobrado: {cobradoP.toFixed(2)}% + R$ {cobradoF.toFixed(2)}</p>
            </div>
          );
        })}
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <p className="text-base font-semibold text-foreground">Margem e liquidação</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Margem % (soma no custo)<input value={marginP} onChange={(e) => setMarginP(e.target.value)} inputMode="decimal" className={inputCls} /></label>
          <label className="block text-sm">Margem fixa R$<input value={marginF} onChange={(e) => setMarginF(e.target.value)} inputMode="decimal" className={inputCls} /></label>
          <label className="block text-sm">Dias de saldo pendente<input value={holdDays} onChange={(e) => setHoldDays(e.target.value)} inputMode="numeric" className={inputCls} /></label>
          <label className="block text-sm">Valor mínimo R$<input value={minAmount} onChange={(e) => setMinAmount(e.target.value)} inputMode="decimal" className={inputCls} /></label>
        </div>
      </section>

      <button onClick={() => salvar.mutate()} disabled={salvar.isPending}
        className="rounded-xl bg-gradient-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
        {salvar.isPending ? 'Salvando…' : 'Salvar taxas de cartão'}
      </button>
    </div>
  );
}
```

- [ ] **Step 3: Adicionar link no nav do admin `src/components/admin/AdminShell.tsx`** — no array de nav (junto do item `taxas-whatsapp`), adicionar:

```tsx
  { to: '/admin/taxas-cartao', label: 'Taxas Cartão', icon: CreditCard, enabled: true },
```

(garantir `CreditCard` importado de `lucide-react` no topo do arquivo.)

- [ ] **Step 4: Verificar** — `npx tsc --noEmit -p .` limpo. (Rota nova de admin é gerada no `routeTree.gen.ts` no build; não há teste unitário de rota admin — o padrão do repo é sem teste pra essas telas.)

Run: `npx tsc --noEmit -p .`
Expected: `TypeScript: No errors found`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/api/admin-card-fee.functions.ts src/routes/admin.taxas-cartao.tsx src/components/admin/AdminShell.tsx
git commit -m "feat(card): admin de taxas de cartão por faixa + margem/hold/mínimo"
```

---

## GRUPO B — Fee por tier + juros repassados no checkout

### Task B1: Campo `maxInstallmentsNoInterest` no link (schema + migration + service + zod)

**Files:**
- Modify: `src/db/schema/payment-links.ts`
- Create: `migrations/0077_card_hold_and_no_interest.sql`
- Modify: `migrations/meta/_journal.json`
- Modify: `src/services/payment-link.ts`
- Modify: `src/lib/api/payment-link.functions.ts`
- Test: `src/services/payment-link.test.ts` (adicionar casos)

**Interfaces:**
- Consumes: `CriarLinkArgs`/`AtualizarLinkArgs`/`CheckoutView` existentes.
- Produces: `paymentLinks.maxInstallmentsNoInterest` (int, default 1); campo no `CheckoutView`; validação `maxInstallmentsNoInterest <= maxInstallments`.

> **Nota:** esta migration 0077 também adiciona as colunas de hold do Grupo C (`available_at`, `released_at` em `card_cobrancas`) — juntamos num arquivo só pra não fragmentar. O uso dessas colunas é implementado no Grupo C.

- [ ] **Step 1: Adicionar coluna ao schema `src/db/schema/payment-links.ts`** — após `maxInstallments`:

```typescript
  maxInstallmentsNoInterest: integer('max_installments_no_interest').notNull().default(1),
```

(garantir `integer` importado no topo do arquivo — já é usado por `maxInstallments`.)

- [ ] **Step 2: Adicionar colunas de hold ao `src/db/schema/card-cobrancas.ts`** — após `receivedAt`:

```typescript
  availableAt: timestamp('available_at', { withTimezone: true }),
  releasedAt: timestamp('released_at', { withTimezone: true }),
```

- [ ] **Step 3: Criar `migrations/0077_card_hold_and_no_interest.sql`**

```sql
ALTER TABLE payment_links ADD COLUMN IF NOT EXISTS max_installments_no_interest integer NOT NULL DEFAULT 1;
ALTER TABLE card_cobrancas ADD COLUMN IF NOT EXISTS available_at timestamptz;
ALTER TABLE card_cobrancas ADD COLUMN IF NOT EXISTS released_at timestamptz;
CREATE INDEX IF NOT EXISTS card_cobrancas_release_idx ON card_cobrancas (status, released_at, available_at);
```

- [ ] **Step 4: Registrar no journal** — append:

```json
{ "idx": 77, "version": "7", "when": 1783807500000, "tag": "0077_card_hold_and_no_interest", "breakpoints": true }
```

- [ ] **Step 5: Adicionar aos args/insert/update/view em `src/services/payment-link.ts`**

Em `CriarLinkArgs` (após `maxInstallments?: number;`):
```typescript
  maxInstallmentsNoInterest?: number;
```
Em `validateMaxInstallments`, substituir a função por (valida também o no-interest ≤ máximo):
```typescript
function validateMaxInstallments(maxInstallments?: number, maxNoInterest?: number): void {
  if (maxInstallments !== undefined) {
    if (!Number.isInteger(maxInstallments) || maxInstallments < 1 || maxInstallments > 12) {
      throw new DomainError("parcelamento inválido", "INVALID_INSTALLMENTS");
    }
  }
  if (maxNoInterest !== undefined) {
    const teto = maxInstallments ?? 12;
    if (!Number.isInteger(maxNoInterest) || maxNoInterest < 1 || maxNoInterest > teto) {
      throw new DomainError("parcelas sem juros inválidas", "INVALID_NO_INTEREST");
    }
  }
}
```
Atualizar as 2 chamadas: em `criarLink` → `validateMaxInstallments(args.maxInstallments, args.maxInstallmentsNoInterest);`; em `atualizarLink` → `validateMaxInstallments(merged.maxInstallments, merged.maxInstallmentsNoInterest);` (usar `merged`, pois no update o máximo pode vir do existente).
No insert de `criarLink` (após `maxInstallments: args.maxInstallments ?? 1,`):
```typescript
          maxInstallmentsNoInterest: args.maxInstallmentsNoInterest ?? 1,
```
No update de `atualizarLink` (após a linha de `maxInstallments`):
```typescript
      maxInstallmentsNoInterest: args.maxInstallmentsNoInterest === undefined ? existing.maxInstallmentsNoInterest : args.maxInstallmentsNoInterest,
```
No `CheckoutView` interface (após `maxInstallments: number;`):
```typescript
  maxInstallmentsNoInterest: number;
```
No retorno de `getCheckoutView` (após `maxInstallments: l.maxInstallments,`):
```typescript
    maxInstallmentsNoInterest: l.maxInstallmentsNoInterest,
```

- [ ] **Step 6: Adicionar ao zod dos fns `src/lib/api/payment-link.functions.ts`** — `acceptsCard` e `maxInstallments` JÁ EXISTEM no `baseLinkInput` (confirmado: linhas ~38-39). Adicionar SÓ a linha nova, logo após `maxInstallments`:

```typescript
  maxInstallmentsNoInterest: z.number().int().min(1).max(12).optional(),
```

- [ ] **Step 7: Adicionar teste em `src/services/payment-link.test.ts`**

```typescript
  it('criarLink persiste maxInstallmentsNoInterest e rejeita > maxInstallments', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await criarLink(testDb, {
      userId: user.id, title: 'Cartão', priceMode: 'fixed', amountCents: 10000,
      wallet: 'asaas', acceptsCard: true, maxInstallments: 6, maxInstallmentsNoInterest: 3,
    });
    expect(link.maxInstallmentsNoInterest).toBe(3);

    await expect(criarLink(testDb, {
      userId: user.id, title: 'Cartão', priceMode: 'fixed', amountCents: 10000,
      wallet: 'asaas', acceptsCard: true, maxInstallments: 6, maxInstallmentsNoInterest: 9,
    })).rejects.toMatchObject({ code: 'INVALID_NO_INTEREST' });
  });
```

- [ ] **Step 8: Rodar**

Run: `npx --no-install vitest run src/services/payment-link.test.ts`
Expected: PASS (inclui o novo caso). `npx tsc --noEmit -p .` limpo.

- [ ] **Step 9: Commit**

```bash
git add src/db/schema/payment-links.ts src/db/schema/card-cobrancas.ts migrations/0077_card_hold_and_no_interest.sql migrations/meta/_journal.json src/services/payment-link.ts src/lib/api/payment-link.functions.ts src/services/payment-link.test.ts
git commit -m "feat(card): campo sem-juros-até-Nx no link + colunas de hold em card_cobrancas"
```

---

### Task B2: Fee por tier + feeMode dinâmico em `criarCardCheckout`

**Files:**
- Modify: `src/services/card-checkout.ts` (bloco de pricing dentro de `criarCardCheckout`)
- Test: `src/services/card-checkout.test.ts` (adicionar casos)

**Interfaces:**
- Consumes: `resolveCardFee`, `getCardSettings` (Task A2); `cashInFace`, `cashInNet`, `fee` (já importados no arquivo).
- Produces: comportamento — taxa cobrada vem do tier; `feeMode` = `installments <= link.maxInstallmentsNoInterest ? 'absorb' : 'pass'`; valida `base >= minAmountCents` pós-cupom.

- [ ] **Step 1: Escrever os testes primeiro — adicionar em `src/services/card-checkout.test.ts`** (usar os fakes/helpers já existentes no arquivo — `createCardLink`, `fakeCardClient`, `fakeCustomersClient`, `setWalletSettings`; ler o arquivo antes pra reusar)

```typescript
  it('à vista (<= limite sem juros) ABSORVE: comprador paga face, vendedor recebe face - taxa', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id); // fixed 10000, maxInstallments 12
    await testDb.update(paymentLinks).set({ maxInstallmentsNoInterest: 1 }).where(eq(paymentLinks.id, link.id));

    const res = await criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
      slug: link.slug, payerName: 'C', payerEmail: 'c@t.com', payerCpf: '11144477735',
      postalCode: '01310100', addressNumber: '1', phone: '11999998888', installmentCount: 1,
      remoteIp: '203.0.113.1', card: { holderName: 'C', number: '4111111111111111', expiryMonth: '12', expiryYear: '2099', ccv: '123' },
    });
    expect(res.ok).toBe(true); if (!res.ok) return;
    // à vista: cost 299bps+49 => fee(10000)=ceil(10000*299/10000)+49 = 299+49 = 348
    expect(res.valorExibicaoCents).toBe(10000); // comprador paga face
    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, res.cardCobrancaId));
    expect(cob.taxaCents).toBe(348);
    expect(cob.liquidoCents).toBe(10000 - 348); // vendedor absorve
  });

  it('9x (> limite sem juros) REPASSA: comprador paga face + taxa, vendedor recebe face cheio', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    await testDb.update(paymentLinks).set({ maxInstallmentsNoInterest: 6 }).where(eq(paymentLinks.id, link.id));

    const res = await criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
      slug: link.slug, payerName: 'C', payerEmail: 'c@t.com', payerCpf: '11144477735',
      postalCode: '01310100', addressNumber: '1', phone: '11999998888', installmentCount: 9,
      remoteIp: '203.0.113.1', card: { holderName: 'C', number: '4111111111111111', expiryMonth: '12', expiryYear: '2099', ccv: '123' },
    });
    expect(res.ok).toBe(true); if (!res.ok) return;
    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, res.cardCobrancaId));
    // 7-12x: 399bps+49. cashInNet(10000, {399,49}) => vendedor recebe >= 10000
    expect(cob.liquidoCents).toBeGreaterThanOrEqual(10000);
    expect(cob.valorCents).toBeGreaterThan(10000); // comprador paga a mais
  });

  it('rejeita base abaixo do mínimo pós-cupom', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    // cupom que zera quase tudo → base < 500. (assume helper de cupom; se não houver, ajustar min via setCardFeeConfig e usar amount baixo em link 'open')
    // Alternativa determinística: min alto via config.
    const { setCardFeeConfig } = await import('@/services/card-fee');
    await setCardFeeConfig(testDb, { tiers: [
      { id: 'a_vista', costPercentBps: 299, costFixedCents: 49 }, { id: 'p2_6', costPercentBps: 349, costFixedCents: 49 },
      { id: 'p7_12', costPercentBps: 399, costFixedCents: 49 }, { id: 'p13_21', costPercentBps: 429, costFixedCents: 49 },
    ], marginPercentBps: 0, marginFixedCents: 0, holdDays: 2, minAmountCents: 20000 });

    await expect(criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
      slug: link.slug, payerName: 'C', payerEmail: 'c@t.com', payerCpf: '11144477735',
      postalCode: '01310100', addressNumber: '1', phone: '11999998888', installmentCount: 1,
      remoteIp: '203.0.113.1', card: { holderName: 'C', number: '4111111111111111', expiryMonth: '12', expiryYear: '2099', ccv: '123' },
    })).rejects.toMatchObject({ code: 'AMOUNT_BELOW_MIN' });
  });
```

(Garantir imports no topo do teste: `paymentLinks`, `cardCobrancas` de `@/db/schema`; `eq` de `drizzle-orm`.)

- [ ] **Step 2: Rodar — os novos casos falham**

Run: `npx --no-install vitest run src/services/card-checkout.test.ts`
Expected: FAIL nos 3 casos novos (taxa ainda vem do `resolveFeeConfig` fixo; sem checagem de mínimo).

- [ ] **Step 3: Substituir o bloco de pricing em `criarCardCheckout`** — trocar o trecho atual:

```typescript
    const { resolveFeeConfig } = await import('@/services/fee');
    const feeCfg = await resolveFeeConfig(tx, l.userId, 'asaas');
    const result =
      l.feeMode === 'pass' ? cashInNet(base, feeCfg.cashIn) : cashInFace(base, feeCfg.cashIn);
    const custoGatewayCents = fee(result.payerPaysCents, feeCfg.supplierCashIn);
```

por:

```typescript
    const { resolveCardFee, getCardSettings } = await import('@/services/card-fee');
    const { minAmountCents } = await getCardSettings(tx);
    if (base < minAmountCents) {
      throw new DomainError('valor abaixo do mínimo permitido', 'AMOUNT_BELOW_MIN');
    }
    const { charged, cost } = await resolveCardFee(tx, args.installmentCount);
    // feeMode por parcela: até o limite sem juros o vendedor absorve; acima, repassa ao comprador.
    const effectiveFeeMode = args.installmentCount <= l.maxInstallmentsNoInterest ? 'absorb' : 'pass';
    const result = effectiveFeeMode === 'pass' ? cashInNet(base, charged) : cashInFace(base, charged);
    const custoGatewayCents = fee(result.payerPaysCents, cost);
```

- [ ] **Step 4: Rodar — devem passar**

Run: `npx --no-install vitest run src/services/card-checkout.test.ts`
Expected: PASS (casos antigos + 3 novos). `npx tsc --noEmit -p .` limpo.

- [ ] **Step 5: Commit**

```bash
git add src/services/card-checkout.ts src/services/card-checkout.test.ts
git commit -m "feat(card): taxa por faixa de parcela + juros repassados acima do limite sem juros"
```

---

### Task B3: Preview de parcelas + campo no editor + select no checkout

**Files:**
- Modify: `src/services/payment-link.ts` (função `previewCardInstallments`)
- Modify: `src/lib/api/payment-link.functions.ts` (`previewCardInstallmentsFn`)
- Modify: `src/components/app/LinkEditor.tsx` (campo "sem juros até Nx")
- Modify: `src/routes/pay.$slug.tsx` (`CardCheckoutForm` consome o preview)
- Test: `src/services/payment-link.test.ts` (caso de preview)

**Interfaces:**
- Consumes: `resolveCardFee` (A2); `resolveCheckoutPricing` (existente); `cashInFace`/`cashInNet` (existentes).
- Produces: `previewCardInstallments(db, { slug, amountCents?, couponCode? }): Promise<{ installments: number; buyerTotalCents: number; perInstallmentCents: number; noInterest: boolean }[]>`; `previewCardInstallmentsFn` (server fn pública).

- [ ] **Step 1: Escrever o teste — em `src/services/payment-link.test.ts`**

```typescript
  it('previewCardInstallments: até o limite noInterest=true (buyer paga face); acima paga a mais', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await criarLink(testDb, {
      userId: user.id, title: 'Cartão', priceMode: 'fixed', amountCents: 10000,
      wallet: 'asaas', acceptsCard: true, maxInstallments: 12, maxInstallmentsNoInterest: 3,
    });
    const { previewCardInstallments } = await import('@/services/payment-link');
    const rows = await previewCardInstallments(testDb, { slug: link.slug });
    expect(rows).toHaveLength(12);
    const p1 = rows.find(r => r.installments === 1)!;
    expect(p1.noInterest).toBe(true);
    expect(p1.buyerTotalCents).toBe(10000); // absorve → comprador paga face
    const p9 = rows.find(r => r.installments === 9)!;
    expect(p9.noInterest).toBe(false);
    expect(p9.buyerTotalCents).toBeGreaterThan(10000); // repassa → comprador paga a mais
    expect(p9.perInstallmentCents).toBe(Math.round(p9.buyerTotalCents / 9));
  });
```

- [ ] **Step 2: Rodar — falha (função não existe)**

Run: `npx --no-install vitest run src/services/payment-link.test.ts -t previewCardInstallments`
Expected: FAIL.

- [ ] **Step 3: Implementar `previewCardInstallments` em `src/services/payment-link.ts`** (após `resolveCheckoutPricing`)

```typescript
export async function previewCardInstallments(
  db: DB,
  args: { slug: string; amountCents?: number; couponCode?: string },
): Promise<{ installments: number; buyerTotalCents: number; perInstallmentCents: number; noInterest: boolean }[]> {
  const { link: l } = await resolveCheckoutBySlug(db, args.slug);
  const { baseCents: base } = await resolveCheckoutPricing(db, l, { amountCents: args.amountCents, couponCode: args.couponCode });
  const { resolveCardFee } = await import('@/services/card-fee');
  const { cashInFace, cashInNet } = await import('@/domain/fee/fee-engine');

  const rows: { installments: number; buyerTotalCents: number; perInstallmentCents: number; noInterest: boolean }[] = [];
  for (let n = 1; n <= l.maxInstallments; n++) {
    const { charged } = await resolveCardFee(db, n);
    const noInterest = n <= l.maxInstallmentsNoInterest;
    const buyerTotalCents = noInterest ? cashInFace(base, charged).payerPaysCents : cashInNet(base, charged).payerPaysCents;
    rows.push({ installments: n, buyerTotalCents, perInstallmentCents: Math.round(buyerTotalCents / n), noInterest });
  }
  return rows;
}
```

(Verificar que `resolveCheckoutBySlug` está acessível no módulo — é usado por `getCheckoutView`; se for privado do arquivo, ok, mesma file.)

- [ ] **Step 4: Adicionar server fn `previewCardInstallmentsFn` em `src/lib/api/payment-link.functions.ts`** (junto dos outros fns públicos de checkout, sem auth)

```typescript
export const previewCardInstallmentsFn = createServerFn({ method: 'GET' })
  .inputValidator(z.object({
    slug: z.string().min(1).max(64),
    amountCents: z.number().int().positive().optional(),
    couponCode: z.string().max(40).optional(),
  }))
  .handler(async ({ data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { previewCardInstallments } = await import('@/services/payment-link');
    return previewCardInstallments(getDb(), data);
  });
```

- [ ] **Step 5: Rodar o teste + typecheck**

Run: `npx --no-install vitest run src/services/payment-link.test.ts -t previewCardInstallments`
Expected: PASS. `npx tsc --noEmit -p .` limpo.

- [ ] **Step 6: Commit (backend do preview)**

```bash
git add src/services/payment-link.ts src/lib/api/payment-link.functions.ts src/services/payment-link.test.ts
git commit -m "feat(card): preview de parcelas (valor por parcela conforme sem-juros/repasse)"
```

- [ ] **Step 7: Campo "sem juros até Nx" no `src/components/app/LinkEditor.tsx`** — ler o bloco `acceptsCard && (...)` (por volta da linha 435). Adicionar estado e o select. Junto de `const [maxInstallments, setMaxInstallments] = useState(...)`:

```tsx
  const [maxInstallmentsNoInterest, setMaxInstallmentsNoInterest] = useState(initial.maxInstallmentsNoInterest ?? 1);
```

Na interface `LinkEditorInitial` (topo do arquivo, onde estão `acceptsCard?`/`maxInstallments?`):
```tsx
  maxInstallmentsNoInterest?: number;
```

No payload de submit (onde monta o objeto com `maxInstallments`):
```tsx
    maxInstallmentsNoInterest: acceptsCard ? Math.min(maxInstallmentsNoInterest, maxInstallments) : 1,
```

Dentro do bloco `{acceptsCard && (...)}`, após o select de "Parcelamento máximo":
```tsx
    <div className="mt-3">
      <p className="text-sm font-medium">Sem juros até</p>
      <select
        value={maxInstallmentsNoInterest}
        onChange={(e) => setMaxInstallmentsNoInterest(Number(e.target.value))}
        className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
      >
        {Array.from({ length: maxInstallments }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>{n}x sem juros{n < maxInstallments ? ` (acima de ${n}x, juros pro comprador)` : ' (todas sem juros)'}</option>
        ))}
      </select>
    </div>
```

- [ ] **Step 8: `CardCheckoutForm` consome o preview em `src/routes/pay.$slug.tsx`** — no componente `CardCheckoutForm`, adicionar um `useQuery` do preview e trocar o `<select>` de parcelas. Importar o fn no topo:

```tsx
import { getCheckoutFn, criarCheckoutCobrancaFn, getCheckoutStatusFn, criarCheckoutCartaoFn, previewCardInstallmentsFn } from "@/lib/api/payment-link.functions";
```

Dentro de `CardCheckoutForm` (usa `slug`, `amountCents`, `couponCode`, `maxInstallments` que já são props):
```tsx
  const { data: parcelas } = useQuery({
    queryKey: ["card-installments", slug, amountCents, couponCode],
    queryFn: () => previewCardInstallmentsFn({ data: { slug, amountCents, couponCode: couponCode || undefined } }),
    enabled: maxInstallments > 1 && amountCents != null,
  });
```

Substituir o bloco atual do select de parcelamento por:
```tsx
      {maxInst > 1 && parcelas && parcelas.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <label style={lbl}>Parcelamento</label>
          <select value={installments} onChange={(e) => setInstallments(Number(e.target.value))} style={{ ...inputStyle, appearance: "none" }}>
            {parcelas.map((p) => (
              <option key={p.installments} value={p.installments}>
                {p.installments}× de {brl(p.perInstallmentCents / 100)} {p.noInterest ? "sem juros" : `(total ${brl(p.buyerTotalCents / 100)})`}
              </option>
            ))}
          </select>
        </div>
      )}
```

- [ ] **Step 9: Verificar build** — `npx tsc --noEmit -p .` limpo; `vercel deploy` (preview) READY.

Run: `npx tsc --noEmit -p .`
Expected: `TypeScript: No errors found`.

- [ ] **Step 10: Commit**

```bash
git add src/components/app/LinkEditor.tsx src/routes/pay.$slug.tsx
git commit -m "feat(card): campo sem-juros no editor + select de parcelas com valor real no checkout"
```

---

## GRUPO C — Saldo Pendente (hold + liberação)

### Task C1: RECEIVED não credita mais na hora — só marca hold

**Files:**
- Modify: `src/services/card-checkout.ts` (bloco `if (ev.event === 'RECEIVED')` em `processCardWebhook`)
- Test: `src/services/card-checkout.test.ts` (adicionar casos)

**Interfaces:**
- Consumes: `getCardSettings` (A2); colunas `availableAt`/`releasedAt` (B1).
- Produces: no RECEIVED, `status='received'`, `receivedAt=now()`, `availableAt=now()+holdDays*dia`; NÃO chama `creditCashIn`. Saldo disponível não muda no RECEIVED.

- [ ] **Step 1: Escrever os testes — em `src/services/card-checkout.test.ts`** (usar `processCardWebhook`, já importado no teste)

```typescript
  it('RECEIVED marca available_at e NÃO credita saldo disponível (fica pendente)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const res = await criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
      slug: link.slug, payerName: 'C', payerEmail: 'c@t.com', payerCpf: '11144477735',
      postalCode: '01310100', addressNumber: '1', phone: '11999998888', installmentCount: 1,
      remoteIp: '203.0.113.1', card: { holderName: 'C', number: '4111111111111111', expiryMonth: '12', expiryYear: '2099', ccv: '123' },
    });
    if (!res.ok) throw new Error('setup');

    await processCardWebhook(testDb, { providerEventId: 'evt-recv-1', cardCobrancaId: res.cardCobrancaId, event: 'RECEIVED' });

    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, res.cardCobrancaId));
    expect(cob.status).toBe('received');
    expect(cob.availableAt).not.toBeNull();
    expect(cob.releasedAt).toBeNull();

    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoDisponivelCents).toBe(0); // ainda pendente, não creditado
    expect(conta.saldoAsaasCents).toBe(0);
  });

  it('refund ANTES de liberar não mexe em saldo (nada foi creditado)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const link = await createCardLink(user.id);
    const res = await criarCardCheckout(testDb, fakeCardClient(), fakeCustomersClient(), {
      slug: link.slug, payerName: 'C', payerEmail: 'c@t.com', payerCpf: '11144477735',
      postalCode: '01310100', addressNumber: '1', phone: '11999998888', installmentCount: 1,
      remoteIp: '203.0.113.1', card: { holderName: 'C', number: '4111111111111111', expiryMonth: '12', expiryYear: '2099', ccv: '123' },
    });
    if (!res.ok) throw new Error('setup');
    await processCardWebhook(testDb, { providerEventId: 'evt-recv-2', cardCobrancaId: res.cardCobrancaId, event: 'RECEIVED' });
    await processCardWebhook(testDb, { providerEventId: 'evt-ref-2', cardCobrancaId: res.cardCobrancaId, event: 'REFUNDED' });

    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoDisponivelCents).toBe(0); // sem crédito, logo sem reversão
    const [cob] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, res.cardCobrancaId));
    expect(cob.status).toBe('refunded');
  });
```

(Imports no topo do teste: `contas` de `@/db/schema`.)

- [ ] **Step 2: Rodar — o primeiro caso falha (hoje credita no RECEIVED)**

Run: `npx --no-install vitest run src/services/card-checkout.test.ts -t "RECEIVED marca"`
Expected: FAIL (saldoDisponivel != 0 porque credita imediatamente).

- [ ] **Step 3: Substituir o bloco RECEIVED em `processCardWebhook`** — trocar:

```typescript
    if (ev.event === 'RECEIVED') {
      // RECEIVED tardio pós-estorno/chargeback (ou cobrança recusada) NÃO credita.
      if (cob.status !== 'pending' && cob.status !== 'confirmed' && cob.status !== 'received') {
        return { processed: true };
      }
      if (cob.status === 'pending') await confirmCardCobranca(tx, cob.id); // pulou o CONFIRMED
      await creditCashIn(tx, {
        userId: cob.userId,
        idempotencyKey: `cardcob:${cob.id}`,
        valorBaseCents: cob.valorCents,
        taxaCents: cob.taxaCents,
        custoGatewayCents: cob.custoGatewayCents,
        provider: 'asaas',
        contraparte: cob.payerName,
        providerRef: cob.asaasPaymentId ?? ev.providerEventId,
      });
      if (cob.status !== 'received') {
        await tx
          .update(cardCobrancas)
          .set({ status: 'received', receivedAt: new Date() })
          .where(eq(cardCobrancas.id, cob.id));
      }
      return { processed: true, creditedUserId: cob.userId };
    }
```

por:

```typescript
    if (ev.event === 'RECEIVED') {
      // RECEIVED tardio pós-estorno/chargeback (ou cobrança recusada) NÃO segura hold.
      if (cob.status !== 'pending' && cob.status !== 'confirmed' && cob.status !== 'received') {
        return { processed: true };
      }
      if (cob.status === 'pending') await confirmCardCobranca(tx, cob.id); // pulou o CONFIRMED
      // NÃO credita saldo aqui — o valor entra em "Saldo Pendente" e é liberado pelo cron
      // card-balance-release após hold_days (evita pagar o vendedor antes do prazo). Idempotente:
      // só marca available_at se ainda não estava 'received'.
      if (cob.status !== 'received') {
        const { getCardSettings } = await import('@/services/card-fee');
        const { holdDays } = await getCardSettings(tx);
        const availableAt = new Date(Date.now() + holdDays * 24 * 60 * 60 * 1000);
        await tx
          .update(cardCobrancas)
          .set({ status: 'received', receivedAt: new Date(), availableAt })
          .where(eq(cardCobrancas.id, cob.id));
      }
      return { processed: true, creditedUserId: cob.userId };
    }
```

- [ ] **Step 4: Rodar — devem passar**

Run: `npx --no-install vitest run src/services/card-checkout.test.ts`
Expected: PASS (todos, incluindo os 2 novos e os antigos de refund/chargeback). `npx tsc --noEmit -p .` limpo.

- [ ] **Step 5: Commit**

```bash
git add src/services/card-checkout.ts src/services/card-checkout.test.ts
git commit -m "feat(card): RECEIVED segura saldo em hold (available_at) em vez de creditar na hora"
```

---

### Task C2: Serviço de liberação + saldo pendente + cron

**Files:**
- Create: `src/services/card-balance-release.ts`
- Create: `src/services/card-balance-release.test.ts`
- Create: `src/routes/api/cron/card-balance-release.ts`
- Modify: `vercel.json`

**Interfaces:**
- Consumes: `cardCobrancas` (colunas de hold); `creditCashIn` de `@/services/ledger`.
- Produces:
  - `liberarSaldoCartaoVencido(db, now?: Date): Promise<{ liberadas: number }>`
  - `getSaldoPendenteCartao(db, userId: string): Promise<number>` (soma `liquido_cents` de received-não-liberados)

- [ ] **Step 1: Escrever os testes — `src/services/card-balance-release.test.ts`**

```typescript
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { cardCobrancas, contas } from '@/db/schema';
import { liberarSaldoCartaoVencido, getSaldoPendenteCartao } from './card-balance-release';

async function criarCobrancaRecebida(userId: string, opts: { availableAt: Date; liquido?: number }) {
  const [cob] = await testDb.insert(cardCobrancas).values({
    userId, valorCents: 10000, taxaCents: 300, liquidoCents: opts.liquido ?? 9700, custoGatewayCents: 348,
    installmentCount: 1, status: 'received', payerName: 'C', payerCpfCnpj: '11144477735', payerEmail: 'c@t.com',
    asaasPaymentId: `pay_${Math.random().toString(36).slice(2)}`, receivedAt: new Date(), availableAt: opts.availableAt,
  }).returning();
  return cob;
}

describe('card-balance-release', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('libera cobrança com available_at <= now e credita o saldo', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() - 1000) });

    const r = await liberarSaldoCartaoVencido(testDb);
    expect(r.liberadas).toBe(1);

    const [updated] = await testDb.select().from(cardCobrancas).where(eq(cardCobrancas.id, cob.id));
    expect(updated.releasedAt).not.toBeNull();
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoDisponivelCents).toBe(9700);
    expect(conta.saldoAsaasCents).toBe(9700);
  });

  it('NÃO libera cobrança cujo available_at ainda é futuro', async () => {
    const { user } = await createUser({ saldo: 0 });
    await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() + 60_000) });
    const r = await liberarSaldoCartaoVencido(testDb);
    expect(r.liberadas).toBe(0);
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoDisponivelCents).toBe(0);
  });

  it('é idempotente: rodar 2x não credita 2x', async () => {
    const { user } = await createUser({ saldo: 0 });
    await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() - 1000) });
    await liberarSaldoCartaoVencido(testDb);
    const r2 = await liberarSaldoCartaoVencido(testDb);
    expect(r2.liberadas).toBe(0);
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoDisponivelCents).toBe(9700);
  });

  it('não libera cobrança que virou chargeback (status != received)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cob = await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() - 1000) });
    await testDb.update(cardCobrancas).set({ status: 'chargeback' }).where(eq(cardCobrancas.id, cob.id));
    const r = await liberarSaldoCartaoVencido(testDb);
    expect(r.liberadas).toBe(0);
    const [conta] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(conta.saldoDisponivelCents).toBe(0);
  });

  it('getSaldoPendenteCartao soma received-não-liberados', async () => {
    const { user } = await createUser({ saldo: 0 });
    await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() + 60_000), liquido: 5000 });
    await criarCobrancaRecebida(user.id, { availableAt: new Date(Date.now() + 60_000), liquido: 3000 });
    expect(await getSaldoPendenteCartao(testDb, user.id)).toBe(8000);
  });
});
```

- [ ] **Step 2: Rodar — falha (módulo não existe)**

Run: `npx --no-install vitest run src/services/card-balance-release.test.ts`
Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implementar `src/services/card-balance-release.ts`**

```typescript
import { eq, and, isNull, lte, sql } from 'drizzle-orm';
import type { DB } from '@/db/client';
import type { AnyDb } from '@/services/ledger';
import { cardCobrancas } from '@/db/schema';
import { creditCashIn } from '@/services/ledger';

/** Soma do líquido das cobranças de cartão recebidas mas ainda não liberadas (Saldo Pendente). */
export async function getSaldoPendenteCartao(db: AnyDb, userId: string): Promise<number> {
  const [r] = await db.select({ s: sql<number>`coalesce(sum(${cardCobrancas.liquidoCents}), 0)`.mapWith(Number) })
    .from(cardCobrancas)
    .where(and(
      eq(cardCobrancas.userId, userId),
      eq(cardCobrancas.status, 'received'),
      isNull(cardCobrancas.releasedAt),
    ));
  return r?.s ?? 0;
}

/** Libera as cobranças de cartão cujo hold venceu: claim atômico por linha (evita corrida
 *  com chargeback e dupla execução), depois credita via creditCashIn (idempotente por
 *  `cardcob:<id>`). Retorna quantas foram efetivamente liberadas. */
export async function liberarSaldoCartaoVencido(db: DB, now: Date = new Date()): Promise<{ liberadas: number }> {
  const candidatas = await db.select({ id: cardCobrancas.id })
    .from(cardCobrancas)
    .where(and(
      eq(cardCobrancas.status, 'received'),
      isNull(cardCobrancas.releasedAt),
      lte(cardCobrancas.availableAt, now),
    ));

  let liberadas = 0;
  for (const c of candidatas) {
    const done = await db.transaction(async (tx) => {
      // claim atômico: só uma execução ganha; se chargeback flipou o status, não claima.
      const claimed = await tx.update(cardCobrancas)
        .set({ releasedAt: new Date() })
        .where(and(
          eq(cardCobrancas.id, c.id),
          eq(cardCobrancas.status, 'received'),
          isNull(cardCobrancas.releasedAt),
        ))
        .returning();
      if (claimed.length === 0) return false;
      const cob = claimed[0];
      await creditCashIn(tx, {
        userId: cob.userId,
        idempotencyKey: `cardcob:${cob.id}`,
        valorBaseCents: cob.valorCents,
        taxaCents: cob.taxaCents,
        custoGatewayCents: cob.custoGatewayCents,
        provider: 'asaas',
        contraparte: cob.payerName,
        providerRef: cob.asaasPaymentId ?? `cardcob:${cob.id}`,
      });
      return true;
    });
    if (done) liberadas++;
  }
  return { liberadas };
}
```

- [ ] **Step 4: Rodar os testes — devem passar**

Run: `npx --no-install vitest run src/services/card-balance-release.test.ts`
Expected: PASS (5 tests). `npx tsc --noEmit -p .` limpo.

- [ ] **Step 5: Criar a rota de cron `src/routes/api/cron/card-balance-release.ts`** (copiar a verificação QStash de `src/routes/api/cron/liberar-comissoes.ts` — mesma função `verifyQStashSignature` verbatim)

```typescript
import { createFileRoute } from '@tanstack/react-router';
import type {} from '@tanstack/react-start';

async function verifyQStashSignature(request: Request): Promise<boolean> {
  const currentKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextKey = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!currentKey && !nextKey) {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret) return true;
    return request.headers.get('authorization') === `Bearer ${cronSecret}`;
  }
  const signature = request.headers.get('upstash-signature');
  if (!signature) return false;
  for (const key of [currentKey, nextKey].filter(Boolean) as string[]) {
    try {
      const [header, payload, sig] = signature.split('.');
      const data = `${header}.${payload}`;
      const encoder = new TextEncoder();
      const cryptoKey = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
      const sigBytes = Uint8Array.from(atob(sig.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      const valid = await crypto.subtle.verify('HMAC', cryptoKey, sigBytes, encoder.encode(data));
      if (valid) return true;
    } catch { /* try next key */ }
  }
  return false;
}

export const Route = createFileRoute('/api/cron/card-balance-release')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authorized = await verifyQStashSignature(request.clone());
        if (!authorized) return new Response('unauthorized', { status: 401 });
        const { getDb } = await import('@/lib/server/db.server');
        const { liberarSaldoCartaoVencido } = await import('@/services/card-balance-release');
        const result = await liberarSaldoCartaoVencido(getDb());
        return new Response(JSON.stringify(result), { status: 200, headers: { 'content-type': 'application/json' } });
      },
    },
  },
});
```

- [ ] **Step 6: Registrar o cron em `vercel.json`** — no array `crons`, adicionar (roda 1x/dia às 4h):

```json
    { "path": "/api/cron/card-balance-release", "schedule": "0 4 * * *" }
```

- [ ] **Step 7: Verificar** — `npx tsc --noEmit -p .` limpo. `vercel deploy` (preview) READY (rota de cron compila).

- [ ] **Step 8: Commit**

```bash
git add src/services/card-balance-release.ts src/services/card-balance-release.test.ts src/routes/api/cron/card-balance-release.ts vercel.json
git commit -m "feat(card): cron de liberação do saldo pendente (claim atômico, idempotente)"
```

---

### Task C3: Expor "Saldo Pendente" no dashboard, balance API e admin

**Files:**
- Modify: `src/services/dashboard.ts`
- Modify: `src/routes/api/v2/balance.ts`
- Modify: `src/services/admin/usuarios.ts`
- Test: `src/services/dashboard.test.ts` (se existir; senão criar caso mínimo no arquivo de teste do dashboard)

**Interfaces:**
- Consumes: `getSaldoPendenteCartao` (Task C2).
- Produces: `ResumoDashboard.saldoALiberarCents` passa a refletir o pendente de cartão (query), não a coluna sempre-zero.

- [ ] **Step 1: Trocar a fonte do pendente em `src/services/dashboard.ts`** — em `obterResumoDashboard`, após buscar `conta`, calcular o pendente e usar no retorno:

```typescript
  const { getSaldoPendenteCartao } = await import('@/services/card-balance-release');
  const saldoPendenteCartao = await getSaldoPendenteCartao(db, userId);
```

E no objeto de retorno, trocar `saldoALiberarCents: conta?.saldoALiberarCents ?? 0,` por:

```typescript
    saldoALiberarCents: saldoPendenteCartao,
```

- [ ] **Step 2: Trocar no balance API `src/routes/api/v2/balance.ts`** — após obter `conta`/`porCarteira`:

```typescript
        const { getSaldoPendenteCartao } = await import('@/services/card-balance-release');
        const pendingCents = await getSaldoPendenteCartao(db, userId);
```

E trocar `pending: (conta?.saldoALiberarCents ?? 0) / 100,` por `pending: pendingCents / 100,`.

- [ ] **Step 3: Trocar no admin `src/services/admin/usuarios.ts`** — onde monta `saldoALiberarCents` no detalhe do usuário, calcular via `getSaldoPendenteCartao`:

```typescript
  const { getSaldoPendenteCartao } = await import('@/services/card-balance-release');
  const saldoALiberarCents = await getSaldoPendenteCartao(db, userId);
```

(substituindo `const saldoALiberarCents = Number(c?.saldoALiberarCents ?? 0);`.)

- [ ] **Step 4: Teste do dashboard** — se `src/services/dashboard.test.ts` existir, adicionar; senão criar arquivo mínimo:

```typescript
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { cardCobrancas } from '@/db/schema';
import { obterResumoDashboard } from './dashboard';

describe('dashboard saldo pendente de cartão', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('saldoALiberarCents reflete cartão received-não-liberado', async () => {
    const { user } = await createUser({ saldo: 0 });
    await testDb.insert(cardCobrancas).values({
      userId: user.id, valorCents: 10000, taxaCents: 300, liquidoCents: 9700, custoGatewayCents: 348,
      installmentCount: 1, status: 'received', payerName: 'C', payerCpfCnpj: '11144477735',
      payerEmail: 'c@t.com', receivedAt: new Date(), availableAt: new Date(Date.now() + 60_000),
    });
    const r = await obterResumoDashboard(testDb, user.id);
    expect(r.saldoALiberarCents).toBe(9700);
  });
});
```

- [ ] **Step 5: Rodar**

Run: `npx --no-install vitest run src/services/dashboard.test.ts`
Expected: PASS. `npx tsc --noEmit -p .` limpo.

- [ ] **Step 6: Commit**

```bash
git add src/services/dashboard.ts src/routes/api/v2/balance.ts src/services/admin/usuarios.ts src/services/dashboard.test.ts
git commit -m "feat(card): Saldo Pendente (dashboard/balance/admin) via query de card_cobrancas"
```

---

## GRUPO D — Integração e deploy

### Task D: Verificação final, migração em prod e deploy

**Files:** nenhum novo (verificação/deploy).

- [ ] **Step 1: Typecheck limpo**

Run: `npx tsc --noEmit -p .`
Expected: `TypeScript: No errors found`.

- [ ] **Step 2: Suites novas/tocadas passam isoladas**

Run: `npx --no-install vitest run src/services/card-fee.test.ts src/services/card-balance-release.test.ts src/services/card-checkout.test.ts src/services/payment-link.test.ts src/services/dashboard.test.ts`
Expected: PASS (sem falhas novas; ignorar baseline conhecida das Global Constraints se aparecer em suites vizinhas).

- [ ] **Step 3: Suite completa (checar regressão)**

Run: `npx --no-install vitest run 2>&1 | tail -20`
Expected: só as falhas de baseline conhecidas (onlyup/auth, instance, asaas/webhook-handler TRANSFER_DONE, deadlocks intermitentes de TRUNCATE). Nenhuma falha nova nos arquivos tocados. Se um arquivo tocado falhar por deadlock, rodar isolado pra confirmar que passa.

- [ ] **Step 4: Preview deploy (build limpo)**

Run: `cd /Users/r.montoya/projetos/ultrapay/.claude/worktrees/carteira-asaas && vercel deploy 2>&1 | tail -5`
Expected: `readyState: READY` (build passa; sem vazamento de client bundle).

- [ ] **Step 5: Aplicar migrations em produção** (URL do Neon no histórico do shell — mesma usada nas migrations 0070-0075)

```bash
URL=$(grep -ao "postgresql://[^ \"]*neon[^ \"]*" ~/.zsh_history | tail -1)
psql "$URL" -f migrations/0076_card_fee_config.sql
psql "$URL" -f migrations/0077_card_hold_and_no_interest.sql
# registrar os hashes na drizzle.__drizzle_migrations (mesmo procedimento das migrations anteriores desta sessão)
```

Verificar:
```bash
psql "$URL" -c "SELECT id, cost_percent_bps, charged_percent_bps FROM card_fee_tiers ORDER BY min_installments;"
psql "$URL" -c "\d card_cobrancas" | grep -E "available_at|released_at"
psql "$URL" -c "\d payment_links" | grep max_installments_no_interest
```
Expected: 4 tiers seedados; colunas presentes.

- [ ] **Step 6: Deploy de produção + alias**

```bash
cd /Users/r.montoya/projetos/ultrapay/.claude/worktrees/carteira-asaas
pwd && git branch --show-current   # confirmar worktree-carteira-asaas ANTES do deploy
vercel --prod --yes 2>&1 | tail -6
# repontar os 4 domínios pro novo deployment (api/www/mcp/laranja.site) com vercel alias set
```

- [ ] **Step 7: Smoke test em produção**

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://www.laranja.site/pay/<slug-de-cartão>
# admin: abrir /admin/taxas-cartao e conferir as 4 faixas; definir a margem real e salvar
```
Expected: checkout 200; admin salva; select de parcelas mostra "sem juros"/"com juros" conforme o limite do link.

---

## Self-Review (feito na escrita)

- **Cobertura da spec:** taxa por faixa (A1-A2), admin de taxa (A3), juros repassados (B1-B3), preview de parcelas (B3), saldo pendente/hold (C1-C2), exibição do pendente (C3), estorno antes/depois de liberar (testes C1/C2), mínimo pós-cupom (B2). ✓
- **Sem enum ALTER:** hold usa colunas `available_at`/`released_at`, não novo valor de `card_cobranca_status`. ✓
- **Chargeback×cron:** claim condicional `WHERE status='received' AND released_at IS NULL` cobre a corrida (Task C2 test). ✓
- **Consistência de tipos:** `resolveCardFee` retorna `{ charged, cost }` (FeeSchedule) — consumido igual em B2 e no preview B3; `getSaldoPendenteCartao` e `liberarSaldoCartaoVencido` com as mesmas assinaturas em C2/C3. ✓
- **Idempotência do crédito:** liberação reusa `cardcob:<id>` (mesma key de antes), então mesmo se o RECEIVED antigo já tivesse creditado numa cobrança pré-migração, o cron não duplica. ✓
