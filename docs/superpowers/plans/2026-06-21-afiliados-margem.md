# Sistema de Afiliados + Fundação de Margem — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir, em fases, (A) a fundação de margem real por transação (custo BSPay), e (B) o sistema de afiliados completo (indicação, comissão sobre margem, saques, antifraude, painel admin, área do afiliado, conta demo) — tudo financeiro/seguro/auditável.

**Architecture:** Estende a infra existente (`fee_config`/`user_fees`, ledger, `cobrancas`/`transacoes`, admin panel, cliente BSPay). Cálculo só no backend, centavos inteiros, bps para percentuais, taxa arredonda para cima (favorece a casa) reusando `fee()`; comissão arredonda para baixo (favorece a casa). Cada fase é uma fatia testável. Fases dependem em ordem: F0 → F1 → F2 → F3 → F4 → F5.

**Tech Stack:** Drizzle ORM (postgres-js), migrações SQL hand-written, TanStack Start server functions (Zod), Vitest contra Postgres real, React + Tailwind + primitivos de UI já existentes (`PageHeader`, `StatCard`, `Field`, `Input`, `Button`, `Badge`, `EmptyState`).

## Global Constraints

- Cálculo financeiro **só no backend**. Frontend nunca é fonte de verdade.
- Comissão **só sobre margem real** = `taxaCents − custoBspayCents`. Nunca sobre bruto nem taxa cheia.
- **Nada financeiro é apagado** — muda status + guarda motivo; registro permanece.
- **Toda mutação de admin gera `audit_logs`** (quem, quando, o quê, antigo, novo, motivo). Log é append-only — sem rota/serviço de update/delete.
- **Permissão validada no backend** em toda rota de afiliado/admin. URL conhecida não vaza dado.
- **Saldo demo 100% separado**: nunca saca/transfere/vira comissão/entra em relatório real. `can_withdraw_demo_balance` sempre false (guard no backend).
- Dinheiro em **centavos inteiros**; percentuais em **basis points** (1% = 100 bps). Taxa: `fee()` (ceil + fixo). Comissão: `floor(margem × rate_bps / 10000)`.
- Defaults configuráveis: comissão 2000 bps (20%), cookie 30 dias, liberação 30 dias, saque mínimo 5000 centavos (R$50), atalho discreto = 3 cliques no logo em ~1,5s.
- Afiliado é **capacidade** (linha em `affiliates` ativa), não um 3º role. `users.role` continua `user|admin`.
- Não existe `adminMiddleware` hoje — server functions de admin checam `users.role === 'admin'` no handler (padrão definido na Fase 4, Task 4.0) e retornam 403 caso contrário.

---
---

# FASE 0 — Fundação de Margem

Pré-requisito de tudo. Entrega valor sozinha: passa a registrar e exibir a margem real (lucro) por transação.

### Task 0.1: Schema — taxa do fornecedor em `fee_config` e `user_fees`

**Files:**
- Modify: `src/db/schema/fees.ts`
- Create: `migrations/0016_supplier_fee.sql`
- Modify: `migrations/meta/_journal.json`

**Interfaces:**
- Produces: colunas `supplier_cash_in_percent_bps`, `supplier_cash_in_fixed_cents`, `supplier_cash_out_percent_bps`, `supplier_cash_out_fixed_cents` em `fee_config` (NOT NULL default 0) e em `user_fees` (nullable); `supplier_synced_at` (timestamp nullable) em `fee_config`. Tipos `FeeConfigRow`/`UserFeesRow` passam a incluir esses campos automaticamente.

- [ ] **Step 1: Adicionar colunas no schema Drizzle**

Em `src/db/schema/fees.ts`, dentro de `feeConfig` (após `cashOutFixedCents`):
```ts
  supplierCashInPercentBps: integer('supplier_cash_in_percent_bps').notNull().default(0),
  supplierCashInFixedCents: integer('supplier_cash_in_fixed_cents').notNull().default(0),
  supplierCashOutPercentBps: integer('supplier_cash_out_percent_bps').notNull().default(0),
  supplierCashOutFixedCents: integer('supplier_cash_out_fixed_cents').notNull().default(0),
  supplierSyncedAt: timestamp('supplier_synced_at', { withTimezone: true }),
```
E dentro de `userFees` (após `cashOutFixedCents`):
```ts
  supplierCashInPercentBps: integer('supplier_cash_in_percent_bps'),
  supplierCashInFixedCents: integer('supplier_cash_in_fixed_cents'),
  supplierCashOutPercentBps: integer('supplier_cash_out_percent_bps'),
  supplierCashOutFixedCents: integer('supplier_cash_out_fixed_cents'),
```

- [ ] **Step 2: Escrever a migração**

Crie `migrations/0016_supplier_fee.sql`:
```sql
ALTER TABLE "fee_config" ADD COLUMN "supplier_cash_in_percent_bps" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "fee_config" ADD COLUMN "supplier_cash_in_fixed_cents" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "fee_config" ADD COLUMN "supplier_cash_out_percent_bps" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "fee_config" ADD COLUMN "supplier_cash_out_fixed_cents" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "fee_config" ADD COLUMN "supplier_synced_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "user_fees" ADD COLUMN "supplier_cash_in_percent_bps" integer;
--> statement-breakpoint
ALTER TABLE "user_fees" ADD COLUMN "supplier_cash_in_fixed_cents" integer;
--> statement-breakpoint
ALTER TABLE "user_fees" ADD COLUMN "supplier_cash_out_percent_bps" integer;
--> statement-breakpoint
ALTER TABLE "user_fees" ADD COLUMN "supplier_cash_out_fixed_cents" integer;
```

- [ ] **Step 3: Registrar no journal**

Em `migrations/meta/_journal.json`, adicione ao array `entries` (após o último, idx 15/`0016`... — use o próximo idx livre; se o último for idx 14 tag `0015_product_offer`, este é idx 15):
```json
    {
      "idx": 15,
      "version": "7",
      "when": 1781940000000,
      "tag": "0016_supplier_fee",
      "breakpoints": true
    }
```

- [ ] **Step 4: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -iE "schema/fees" || echo "OK schema limpo"`
Expected: `OK schema limpo`

- [ ] **Step 5: Commit**

```bash
git add src/db/schema/fees.ts migrations/0016_supplier_fee.sql migrations/meta/_journal.json
git commit -m "feat(db): taxa do fornecedor (BSPay) em fee_config e user_fees"
```

---

### Task 0.2: Domínio + resolução — schedule do fornecedor

**Files:**
- Modify: `src/domain/fee/fee-config.ts`
- Modify: `src/services/fee.ts`
- Modify: `src/services/fee.test.ts` (se existir; senão criar)

**Interfaces:**
- Consumes: colunas supplier da Task 0.1.
- Produces: `FeeConfig` ganha `supplierCashIn: FeeSchedule` e `supplierCashOut: FeeSchedule`; `resolveFeeConfig` retorna os 4 schedules (cliente + fornecedor) com override por usuário; `setGlobalFeeConfig`/`setUserFees` aceitam os campos supplier; validação rejeita config onde supplier > cliente (margem negativa) — função `assertMargemPositiva`.

- [ ] **Step 1: Escrever o teste que falha**

Em `src/services/fee.test.ts` (crie se não existir, mesmo padrão `ensureMigrated`/`truncateAll`/`testDb`):
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { setGlobalFeeConfig, getGlobalFeeConfig, setUserFees, resolveFeeConfig } from './fee';

describe('supplier fee (margem)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('global guarda e resolve schedule do fornecedor', async () => {
    await setGlobalFeeConfig(testDb, {
      cashIn: { percentBps: 450, fixedCents: 0 },
      cashOut: { percentBps: 450, fixedCents: 0 },
      supplierCashIn: { percentBps: 350, fixedCents: 0 },
      supplierCashOut: { percentBps: 350, fixedCents: 0 },
    });
    const cfg = await getGlobalFeeConfig(testDb);
    expect(cfg.supplierCashIn.percentBps).toBe(350);
    expect(cfg.cashIn.percentBps).toBe(450);
  });

  it('rejeita supplier maior que cliente (margem negativa)', async () => {
    await expect(setGlobalFeeConfig(testDb, {
      cashIn: { percentBps: 300, fixedCents: 0 },
      cashOut: { percentBps: 450, fixedCents: 0 },
      supplierCashIn: { percentBps: 400, fixedCents: 0 },
      supplierCashOut: { percentBps: 350, fixedCents: 0 },
    })).rejects.toThrow();
  });

  it('override de usuário sobrepõe supplier; cai pro global quando null', async () => {
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, {
      cashIn: { percentBps: 450, fixedCents: 0 }, cashOut: { percentBps: 450, fixedCents: 0 },
      supplierCashIn: { percentBps: 350, fixedCents: 0 }, supplierCashOut: { percentBps: 350, fixedCents: 0 },
    });
    await setUserFees(testDb, user.id, { supplierCashInPercentBps: 300 });
    const cfg = await resolveFeeConfig(testDb, user.id);
    expect(cfg.supplierCashIn.percentBps).toBe(300);     // override
    expect(cfg.supplierCashOut.percentBps).toBe(350);    // global
    expect(cfg.cashIn.percentBps).toBe(450);             // global cliente
  });
});
```

- [ ] **Step 2: Rodar — falha**

Run: `npm test -- src/services/fee.test.ts`
Expected: FAIL (campos supplier não existem em `FeeConfig`).

- [ ] **Step 3: Estender `FeeConfig` no domínio**

Em `src/domain/fee/fee-config.ts`, substitua a interface `FeeConfig` e o default:
```ts
export interface FeeConfig {
  cashIn: FeeSchedule;
  cashOut: FeeSchedule;
  supplierCashIn: FeeSchedule;
  supplierCashOut: FeeSchedule;
}

export const DEFAULT_FEE_CONFIG: FeeConfig = {
  cashIn: { percentBps: 200, fixedCents: 50 },
  cashOut: { percentBps: 200, fixedCents: 50 },
  supplierCashIn: { percentBps: 0, fixedCents: 0 },
  supplierCashOut: { percentBps: 0, fixedCents: 0 },
};
```

- [ ] **Step 4: Atualizar `src/services/fee.ts`**

Adicione no topo (perto dos imports) a guarda de margem:
```ts
function assertMargemPositiva(cfg: FeeConfig): void {
  if (cfg.supplierCashIn.percentBps > cfg.cashIn.percentBps || cfg.supplierCashIn.fixedCents > cfg.cashIn.fixedCents)
    throw new DomainError('custo do fornecedor não pode exceder a taxa cobrada (cash-in)', 'INVALID_FEE');
  if (cfg.supplierCashOut.percentBps > cfg.cashOut.percentBps || cfg.supplierCashOut.fixedCents > cfg.cashOut.fixedCents)
    throw new DomainError('custo do fornecedor não pode exceder a taxa cobrada (cash-out)', 'INVALID_FEE');
}
```

Em `getGlobalFeeConfig`, substitua o `return` final por:
```ts
  return {
    cashIn: { percentBps: r.cashInPercentBps, fixedCents: r.cashInFixedCents },
    cashOut: { percentBps: r.cashOutPercentBps, fixedCents: r.cashOutFixedCents },
    supplierCashIn: { percentBps: r.supplierCashInPercentBps, fixedCents: r.supplierCashInFixedCents },
    supplierCashOut: { percentBps: r.supplierCashOutPercentBps, fixedCents: r.supplierCashOutFixedCents },
  };
```

Em `setGlobalFeeConfig`, antes do `validarSchedule`, adicione `assertMargemPositiva(config);` e estenda os 4 `validarSchedule` + o objeto `values`:
```ts
  validarSchedule(config.supplierCashIn.percentBps, config.supplierCashIn.fixedCents);
  validarSchedule(config.supplierCashOut.percentBps, config.supplierCashOut.fixedCents);
```
e no `values`:
```ts
    supplierCashInPercentBps: config.supplierCashIn.percentBps,
    supplierCashInFixedCents: config.supplierCashIn.fixedCents,
    supplierCashOutPercentBps: config.supplierCashOut.percentBps,
    supplierCashOutFixedCents: config.supplierCashOut.fixedCents,
```

Em `UserFeesPatch` adicione os 4 campos supplier opcionais:
```ts
  supplierCashInPercentBps?: number | null;
  supplierCashInFixedCents?: number | null;
  supplierCashOutPercentBps?: number | null;
  supplierCashOutFixedCents?: number | null;
```
`getUserFees` retorna também esses 4 (mapeando de `r`). `setUserFees` já valida genérico (o loop `Object.entries`) — funciona para os novos campos.

Em `resolveFeeConfig`, estenda o `return`:
```ts
  return {
    cashIn: { percentBps: ov.cashInPercentBps ?? global.cashIn.percentBps, fixedCents: ov.cashInFixedCents ?? global.cashIn.fixedCents },
    cashOut: { percentBps: ov.cashOutPercentBps ?? global.cashOut.percentBps, fixedCents: ov.cashOutFixedCents ?? global.cashOut.fixedCents },
    supplierCashIn: { percentBps: ov.supplierCashInPercentBps ?? global.supplierCashIn.percentBps, fixedCents: ov.supplierCashInFixedCents ?? global.supplierCashIn.fixedCents },
    supplierCashOut: { percentBps: ov.supplierCashOutPercentBps ?? global.supplierCashOut.percentBps, fixedCents: ov.supplierCashOutFixedCents ?? global.supplierCashOut.fixedCents },
  };
```

- [ ] **Step 5: Rodar — passa**

Run: `npm test -- src/services/fee.test.ts`
Expected: PASS.

- [ ] **Step 6: Suite completa (FeeConfig é usado em vários lugares)**

Run: `npm test`
Expected: PASS — qualquer teste que constrói `FeeConfig` manualmente pode quebrar por falta dos campos supplier; se quebrar, adicione `supplierCashIn`/`supplierCashOut` `{ percentBps: 0, fixedCents: 0 }` ao objeto no teste afetado. Rode de novo até verde.

- [ ] **Step 7: Commit**

```bash
git add src/domain/fee/fee-config.ts src/services/fee.ts src/services/fee.test.ts
git commit -m "feat(fee): schedule do fornecedor + resolução com override + guarda de margem positiva"
```

---

### Task 0.3: Calcular e gravar `custoBspayCents` em cada cobrança

**Files:**
- Modify: `src/services/cobranca.ts`
- Modify: `src/services/payment-link.ts`
- Modify: `src/services/cobranca.test.ts`

**Interfaces:**
- Consumes: `resolveFeeConfig` (Task 0.2, agora com `supplierCashIn`), `fee()` de `@/domain/fee/fee-engine`.
- Produces: toda cobrança criada grava `custoBspayCents = fee(valorBaseCents, supplierCashIn)` e propaga ao ledger (`creditCashIn({ custoBspayCents })`). Margem por transação passa a ser real.

- [ ] **Step 1: Teste — custo gravado na cobrança**

Em `src/services/cobranca.test.ts`, adicione:
```ts
  it('grava custoBspayCents = taxa do fornecedor sobre o valor', async () => {
    const { setGlobalFeeConfig } = await import('./fee');
    const { user } = await createUser({});
    await setGlobalFeeConfig(testDb, {
      cashIn: { percentBps: 450, fixedCents: 0 }, cashOut: { percentBps: 450, fixedCents: 0 },
      supplierCashIn: { percentBps: 350, fixedCents: 0 }, supplierCashOut: { percentBps: 350, fixedCents: 0 },
    });
    // criar cobrança de R$100,00 (10000 centavos) — ajuste a chamada ao helper real de criação deste teste
    const cob = await criarCobrancaParaTeste(testDb, { userId: user.id, valorCents: 10000 });
    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(row.custoBspayCents).toBe(350); // 3,5% de 10000
    expect(row.taxaCents).toBe(450);       // 4,5% de 10000
    // margem = 450 - 350 = 100
  });
```
(Se o arquivo de teste já tem um helper de criação de cobrança, use-o; senão chame `criarCobranca` real do service com os args que ele já usa nos outros testes deste arquivo. Importe `cobrancas`/`eq` se ainda não importados.)

- [ ] **Step 2: Rodar — falha**

Run: `npm test -- src/services/cobranca.test.ts`
Expected: FAIL (custoBspayCents = 0).

- [ ] **Step 3: Wire no `cobranca.ts`**

Em `src/services/cobranca.ts`, no trecho onde resolve a fee e calcula `cashInFace` (linhas ~31-33), adicione o cálculo do custo do fornecedor:
```ts
    const { resolveFeeConfig } = await import('@/services/fee');
    const { fee } = await import('@/domain/fee/fee-engine');
    const feeCfg = await resolveFeeConfig(db, input.userId);
    const { feeCents, netCreditCents } = cashInFace(input.valorCents, feeCfg.cashIn);
    const custoBspayCents = fee(input.valorCents, feeCfg.supplierCashIn);
```
No `insert(cobrancas).values({...})`, garanta `custoBspayCents` (substitui o default 0). No `creditCashIn(tx, {...})` (linha ~111), passe `custoBspayCents` em vez de 0.

- [ ] **Step 4: Wire no `payment-link.ts` (checkout)**

Em `src/services/payment-link.ts`, dentro de `criarCheckoutCobranca`, onde resolve `feeCfg` e calcula `cashInFace`/`cashInNet`, adicione:
```ts
    const { fee } = await import('@/domain/fee/fee-engine');
    const custoBspayCents = fee(result.payerPaysCents, feeCfg.supplierCashIn);
```
(use `result.payerPaysCents` — o valor que o pagador paga, base do custo). No `insert(cobrancas).values({...})`, adicione `custoBspayCents`. O `linkPayments`/ledger desse fluxo: se ele credita via `creditCashIn` no webhook, garanta que o custo viaje até lá; se a cobrança guarda `custoBspayCents` e o webhook lê da cobrança para creditar, basta gravar na cobrança (verifique o caminho do webhook `bspay.ts` — ele credita lendo `cob.custoBspayCents`; se hoje lê, já propaga).

- [ ] **Step 5: Rodar — passa**

Run: `npm test -- src/services/cobranca.test.ts src/services/payment-link-checkout.test.ts`
Expected: PASS.

- [ ] **Step 6: Suite completa**

Run: `npm test`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/services/cobranca.ts src/services/payment-link.ts src/services/cobranca.test.ts
git commit -m "feat(fee): grava custoBspayCents real (taxa do fornecedor) em toda cobrança"
```

---

### Task 0.4: Cliente BSPay `getFees()` (sugestão da API)

**Files:**
- Modify: `src/lib/bspay/types.ts`
- Modify: `src/lib/bspay/real.ts`
- Modify: `src/lib/bspay/mock.ts`

**Interfaces:**
- Produces: `bspay.getFees(): Promise<BspayFeesResult>` onde `BspayFeesResult = { cashInPercentBps: number; cashInFixedCents: number; cashOutPercentBps: number; cashOutFixedCents: number }`. Usado só pela aba de taxas (Task 0.5) para sugestão. Falha da API não trava o app — chamador trata erro.

- [ ] **Step 1: Tipo + assinatura na interface**

Em `src/lib/bspay/types.ts` adicione:
```ts
export interface BspayFeesResult { cashInPercentBps: number; cashInFixedCents: number; cashOutPercentBps: number; cashOutFixedCents: number; }
```
e no `interface BspayClient` adicione:
```ts
  getFees(): Promise<BspayFeesResult>;
```

- [ ] **Step 2: Implementar no real (`real.ts`)**

Adicione um método (mesmo padrão Bearer dos outros, base `${cfg.baseUrl}/payments/fees`, GET):
```ts
  async getFees(): Promise<BspayFeesResult> {
    const token = await getToken();
    const res = await doFetch(`${cfg.baseUrl}/payments/fees`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    });
    if (!res.ok) throw new Error(`bspay getFees ${res.status}`);
    const j = await res.json() as Record<string, unknown>;
    // Mapeia a resposta da BSPay para bps/centavos. A BSPay retorna percentuais como número (ex. 3.5).
    // Ajuste as chaves conforme o payload real de /payments/fees; o mapeamento abaixo cobre o formato esperado.
    const pct = (v: unknown) => Math.round(Number(v ?? 0) * 100); // 3.5 -> 350 bps
    const cents = (v: unknown) => Math.round(Number(v ?? 0) * 100); // reais -> centavos
    return {
      cashInPercentBps: pct((j as any).cashInPercent ?? (j as any).pixInPercent),
      cashInFixedCents: cents((j as any).cashInFixed ?? 0),
      cashOutPercentBps: pct((j as any).cashOutPercent ?? (j as any).pixOutPercent),
      cashOutFixedCents: cents((j as any).cashOutFixed ?? 0),
    };
  }
```
(O formato exato de `/payments/fees` deve ser confirmado contra a doc da BSPay no momento da implementação; o mapeamento `pct`/`cents` é o contrato — percentuais decimais → bps, valores em reais → centavos. Se a resposta vier diferente, ajuste só as chaves lidas, mantendo o retorno `BspayFeesResult`.)

- [ ] **Step 3: Implementar no mock (`mock.ts`)**

Adicione ao objeto do mock:
```ts
  async getFees() {
    return { cashInPercentBps: 350, cashInFixedCents: 0, cashOutPercentBps: 350, cashOutFixedCents: 0 };
  },
```

- [ ] **Step 4: Checar tipos**

Run: `npx tsc --noEmit 2>&1 | grep -iE "bspay" || echo "OK"`
Expected: `OK`

- [ ] **Step 5: Commit**

```bash
git add src/lib/bspay/types.ts src/lib/bspay/real.ts src/lib/bspay/mock.ts
git commit -m "feat(bspay): getFees() — sugere o custo do fornecedor a partir da API BSPay"
```

---

### Task 0.5: UI — aba de taxas (campos supplier + sugestão) e dashboard (margem)

**Files:**
- Modify: `src/services/fee.ts` (sugestão sync) — adicionar `sugerirTaxaFornecedor`
- Modify: `src/lib/api/fee.functions.ts` (ou onde estão as server functions de taxa; criar se preciso)
- Modify: `src/routes/admin.taxas.tsx`
- Modify: `src/routes/admin.index.tsx`
- Modify: `src/services/admin/metrics.ts` (margem agregada)

**Interfaces:**
- Consumes: `getGlobalFeeConfig`/`setGlobalFeeConfig` (supplier), `bspay.getFees()`.
- Produces: server fn `getGlobalFeeConfigFn` retorna supplier; `setGlobalFeeConfigFn` aceita supplier; `sugerirTaxaFornecedorFn` chama BSPay e devolve `BspayFeesResult` (sem salvar); métrica admin retorna `receitaBrutaCents`/`custoBspayCents`/`margemCents`.

- [ ] **Step 1: Server fn de sugestão (não salva)**

Em `src/lib/api/fee.functions.ts` adicione (ou crie o arquivo seguindo o padrão `createServerFn` + `authMiddleware` + checagem de admin — ver Fase 4 Task 4.0 para o helper `assertAdmin`; nesta task, faça a checagem inline: `const { getDb } = ...; if (user.role !== 'admin') throw`):
```ts
export const sugerirTaxaFornecedorFn = createServerFn({ method: 'GET' })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    const [u] = await getDb().select({ role: users.role }).from(users).where(eq(users.id, context.userId));
    if (u?.role !== 'admin') throw new Error('forbidden');
    const { bspay } = await import('@/lib/bspay/instance');
    try { return await bspay.getFees(); }
    catch { return null; } // API falhou → null, aba abre com o salvo
  });
```

- [ ] **Step 2: Aba de taxas — seção "Custo do fornecedor (BSPay)"**

Em `src/routes/admin.taxas.tsx`, adicione abaixo dos campos de taxa do cliente uma seção com 4 inputs (entrada %/fixo, saída %/fixo) ligados ao supplier do config carregado, usando os primitivos `Field`/`Input`. Ao montar a tela, dispare `sugerirTaxaFornecedorFn`; se retornar valor, mostre ao lado de cada input um botão pequeno "BSPay: X% — usar" que preenche o campo. O submit chama `setGlobalFeeConfigFn` com os 4 campos supplier juntos. Texto de ajuda: "O valor salvo é o que vale no cálculo da margem."

(Reproduza o padrão de form já existente no arquivo para os campos do cliente — mesmos handlers `useState`/`useMutation`, só adicionando os 4 estados supplier e a query de sugestão. Use `Field label="..."` + `<Input className="tabular-nums" />`.)

- [ ] **Step 3: Métrica de margem no service admin**

Em `src/services/admin/metrics.ts`, adicione função que soma sobre `transacoes` confirmadas no período:
```ts
export async function getMargemAgregada(db: DB, range: { from: Date; to: Date }) {
  const rows = await db.select({
    receita: sql<number>`coalesce(sum(${transacoes.taxaCents}),0)`,
    custo: sql<number>`coalesce(sum(${transacoes.custoBspayCents}),0)`,
  }).from(transacoes)
    .where(and(eq(transacoes.estado, 'completed'), gte(transacoes.createdAt, range.from), lte(transacoes.createdAt, range.to)));
  const receita = Number(rows[0]?.receita ?? 0);
  const custo = Number(rows[0]?.custo ?? 0);
  return { receitaBrutaCents: receita, custoBspayCents: custo, margemCents: receita - custo };
}
```
(Importe `sql`, `and`, `eq`, `gte`, `lte`, `transacoes`. Ajuste o nome do enum de estado se diferente de `'completed'`.)

- [ ] **Step 4: Teste da métrica**

Em `src/services/admin/metrics.test.ts` adicione um caso que insere 2 transações `completed` com `taxaCents`/`custoBspayCents` conhecidos e espera `margemCents = Σtaxa − Σcusto`.

- [ ] **Step 5: Dashboard exibe a quebra**

Em `src/routes/admin.index.tsx`, onde mostra receita, exiba 3 `StatCard`: "Receita bruta", "Custo BSPay", "Margem real" usando `getMargemAgregada` (via a server fn de métricas existente, estendida para retornar esses campos).

- [ ] **Step 6: tsc + suite**

Run: `npx tsc --noEmit 2>&1 | grep -iE "admin.taxas|admin.index|metrics|fee.functions" || echo OK`
Run: `npm test`
Expected: ambos OK/verde.

- [ ] **Step 7: Verificação manual (Playwright)**

`npm run dev`, logue como admin (ver reports anteriores em `.git/sdd/` para o padrão de cookie de sessão), abra `/admin/taxas`: confirme a seção de custo do fornecedor, a sugestão da BSPay (mock retorna 3,5%), salvar persiste. Abra `/admin`: confirme os 3 cards (receita/custo/margem). Pare o server.

- [ ] **Step 8: Commit**

```bash
git add src/services/fee.ts src/lib/api/fee.functions.ts src/routes/admin.taxas.tsx src/routes/admin.index.tsx src/services/admin/metrics.ts src/services/admin/metrics.test.ts
git commit -m "feat(admin): aba de taxas com custo do fornecedor + sugestão BSPay; dashboard mostra margem real"
```

---
---

# FASE 1 — Núcleo de Afiliados

### Task 1.1: Schema — affiliates, referência no users, clicks, conversions

**Files:**
- Create: `src/db/schema/affiliates.ts`
- Modify: `src/db/schema/index.ts`
- Modify: `src/db/schema/users.ts`
- Create: `migrations/0017_affiliates.sql`
- Modify: `migrations/meta/_journal.json`

**Interfaces:**
- Produces: tabelas `affiliates`, `affiliate_clicks`, `affiliate_conversions`; coluna `users.referred_by_affiliate_id`; tipos `Affiliate`, `AffiliateClick`, `AffiliateConversion`.

- [ ] **Step 1: Schema Drizzle**

Crie `src/db/schema/affiliates.ts`:
```ts
import { pgTable, uuid, text, integer, bigint, boolean, timestamp, pgEnum, index } from 'drizzle-orm/pg-core';
import { users } from './users';

export const affiliateStatus = pgEnum('affiliate_status', ['active', 'blocked', 'suspended']);

export const affiliates = pgTable('affiliates', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id).unique(),
  code: text('code').notNull().unique(),
  status: affiliateStatus('status').notNull().default('active'),
  commissionRateBps: integer('commission_rate_bps').notNull().default(2000),
  cookieDays: integer('cookie_days').notNull().default(30),
  demoBalanceCents: bigint('demo_balance_cents', { mode: 'number' }).notNull().default(0),
  canWithdrawDemoBalance: boolean('can_withdraw_demo_balance').notNull().default(false),
  debtCents: bigint('debt_cents', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const affiliateClicks = pgTable('affiliate_clicks', {
  id: uuid('id').defaultRandom().primaryKey(),
  affiliateId: uuid('affiliate_id').notNull().references(() => affiliates.id),
  ipHash: text('ip_hash'),
  userAgent: text('user_agent'),
  landingPage: text('landing_page'),
  cookieId: text('cookie_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ byAff: index('affiliate_clicks_aff_idx').on(t.affiliateId, t.createdAt) }));

export const affiliateConversions = pgTable('affiliate_conversions', {
  id: uuid('id').defaultRandom().primaryKey(),
  affiliateId: uuid('affiliate_id').notNull().references(() => affiliates.id),
  referredUserId: uuid('referred_user_id').notNull().references(() => users.id).unique(),
  sourceClickId: uuid('source_click_id').references(() => affiliateClicks.id),
  needsReview: boolean('needs_review').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ byAff: index('affiliate_conversions_aff_idx').on(t.affiliateId, t.createdAt) }));

export type Affiliate = typeof affiliates.$inferSelect;
export type AffiliateClick = typeof affiliateClicks.$inferSelect;
export type AffiliateConversion = typeof affiliateConversions.$inferSelect;
```
Em `src/db/schema/index.ts` adicione `export * from './affiliates';`.
Em `src/db/schema/users.ts` adicione a coluna (sem FK circular dura — referencia affiliates por uuid; defina como `uuid('referred_by_affiliate_id')` sem `.references` para evitar ciclo de import, ou importe affiliates depois):
```ts
  referredByAffiliateId: uuid('referred_by_affiliate_id'),
```

- [ ] **Step 2: Migração `0017_affiliates.sql`**

```sql
CREATE TYPE "affiliate_status" AS ENUM ('active', 'blocked', 'suspended');
--> statement-breakpoint
CREATE TABLE "affiliates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL UNIQUE,
  "code" text NOT NULL UNIQUE,
  "status" "affiliate_status" DEFAULT 'active' NOT NULL,
  "commission_rate_bps" integer DEFAULT 2000 NOT NULL,
  "cookie_days" integer DEFAULT 30 NOT NULL,
  "demo_balance_cents" bigint DEFAULT 0 NOT NULL,
  "can_withdraw_demo_balance" boolean DEFAULT false NOT NULL,
  "debt_cents" bigint DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "affiliates" ADD CONSTRAINT "affiliates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id");
--> statement-breakpoint
CREATE TABLE "affiliate_clicks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "affiliate_id" uuid NOT NULL,
  "ip_hash" text, "user_agent" text, "landing_page" text, "cookie_id" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "affiliate_clicks" ADD CONSTRAINT "affiliate_clicks_affiliate_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliates"("id");
--> statement-breakpoint
CREATE INDEX "affiliate_clicks_aff_idx" ON "affiliate_clicks" USING btree ("affiliate_id","created_at");
--> statement-breakpoint
CREATE TABLE "affiliate_conversions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "affiliate_id" uuid NOT NULL,
  "referred_user_id" uuid NOT NULL UNIQUE,
  "source_click_id" uuid,
  "needs_review" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "affiliate_conversions" ADD CONSTRAINT "affiliate_conversions_affiliate_id_fk" FOREIGN KEY ("affiliate_id") REFERENCES "public"."affiliates"("id");
--> statement-breakpoint
ALTER TABLE "affiliate_conversions" ADD CONSTRAINT "affiliate_conversions_referred_user_id_fk" FOREIGN KEY ("referred_user_id") REFERENCES "public"."users"("id");
--> statement-breakpoint
ALTER TABLE "affiliate_conversions" ADD CONSTRAINT "affiliate_conversions_source_click_id_fk" FOREIGN KEY ("source_click_id") REFERENCES "public"."affiliate_clicks"("id");
--> statement-breakpoint
CREATE INDEX "affiliate_conversions_aff_idx" ON "affiliate_conversions" USING btree ("affiliate_id","created_at");
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "referred_by_affiliate_id" uuid;
```
Registre no journal (próximo idx, tag `0017_affiliates`).

- [ ] **Step 3: tsc + commit**

Run: `npx tsc --noEmit 2>&1 | grep -iE "schema/affiliates|schema/users" || echo OK` → OK.
```bash
git add src/db/schema/affiliates.ts src/db/schema/index.ts src/db/schema/users.ts migrations/0017_affiliates.sql migrations/meta/_journal.json
git commit -m "feat(db): tabelas de afiliado (affiliates, clicks, conversions) + users.referred_by"
```

---

### Task 1.2: Serviço de afiliado — criar, código, atribuição + antifraude

**Files:**
- Create: `src/services/affiliate.ts`
- Create: `src/services/affiliate.test.ts`

**Interfaces:**
- Consumes: schema da Task 1.1; `users` (email/cpf para antifraude).
- Produces:
  - `criarAfiliado(db, { userId, code? }): Promise<Affiliate>` — gera `code` se não informado (nanoid curto), status active.
  - `getAfiliadoByUser(db, userId): Promise<Affiliate | null>`, `getAfiliadoByCode(db, code): Promise<Affiliate | null>`.
  - `registrarClique(db, { affiliateId, ipHash?, userAgent?, landingPage?, cookieId? }): Promise<AffiliateClick>`.
  - `resolverAtribuicao(db, { newUserId, newUserEmail, newUserCpf, manualCode?, cookieCode?, sourceClickId?, signupIpHash? }): Promise<{ affiliateId: string; needsReview: boolean } | null>` — aplica regra "código manual vence cookie", bloqueia autoindicação, marca `needsReview` em suspeita de multi-conta; cria `affiliate_conversions` e seta `users.referred_by_affiliate_id`. Retorna null se sem atribuição.

- [ ] **Step 1: Testes**

Em `src/services/affiliate.test.ts`:
```ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarAfiliado, getAfiliadoByCode, resolverAtribuicao } from './affiliate';

describe('affiliate núcleo', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria afiliado com código único', async () => {
    const { user } = await createUser({});
    const a = await criarAfiliado(testDb, { userId: user.id });
    expect(a.code).toBeTruthy();
    expect((await getAfiliadoByCode(testDb, a.code))!.id).toBe(a.id);
  });

  it('código manual vence o cookie', async () => {
    const { user: aff1 } = await createUser({});
    const { user: aff2 } = await createUser({});
    const a1 = await criarAfiliado(testDb, { userId: aff1.id });
    const a2 = await criarAfiliado(testDb, { userId: aff2.id });
    const { user: novo } = await createUser({});
    const r = await resolverAtribuicao(testDb, {
      newUserId: novo.id, newUserEmail: 'x@x.com', newUserCpf: '99999999999',
      manualCode: a2.code, cookieCode: a1.code,
    });
    expect(r!.affiliateId).toBe(a2.id); // manual vence
  });

  it('cookie usado quando não há código manual', async () => {
    const { user: aff1 } = await createUser({});
    const a1 = await criarAfiliado(testDb, { userId: aff1.id });
    const { user: novo } = await createUser({});
    const r = await resolverAtribuicao(testDb, { newUserId: novo.id, newUserEmail: 'y@y.com', newUserCpf: '88888888888', cookieCode: a1.code });
    expect(r!.affiliateId).toBe(a1.id);
  });

  it('bloqueia autoindicação (mesmo usuário)', async () => {
    const { user } = await createUser({});
    const a = await criarAfiliado(testDb, { userId: user.id });
    const r = await resolverAtribuicao(testDb, { newUserId: user.id, newUserEmail: user.email, newUserCpf: user.cpf, manualCode: a.code });
    expect(r).toBeNull();
  });

  it('marca needsReview quando CPF do indicado = CPF do afiliado', async () => {
    const { user: affUser } = await createUser({});
    const a = await criarAfiliado(testDb, { userId: affUser.id });
    const { user: novo } = await createUser({});
    const r = await resolverAtribuicao(testDb, { newUserId: novo.id, newUserEmail: 'z@z.com', newUserCpf: affUser.cpf, manualCode: a.code });
    expect(r!.needsReview).toBe(true);
  });
});
```

- [ ] **Step 2: Rodar — falha** (`npm test -- src/services/affiliate.test.ts`).

- [ ] **Step 3: Implementar `src/services/affiliate.ts`**

```ts
import { eq, and } from 'drizzle-orm';
import { customAlphabet } from 'nanoid';
import type { DB } from '@/db/client';
import { affiliates, affiliateClicks, affiliateConversions, users, type Affiliate, type AffiliateClick } from '@/db/schema';
import { DomainError } from '@/lib/errors';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const genCode = customAlphabet(CODE_ALPHABET, 8);

export async function criarAfiliado(db: DB, args: { userId: string; code?: string }): Promise<Affiliate> {
  const code = (args.code?.trim() || genCode()).toUpperCase();
  for (let i = 0; i < 5; i++) {
    try {
      const [row] = await db.insert(affiliates).values({ userId: args.userId, code: i === 0 ? code : genCode() }).returning();
      return row;
    } catch (e) {
      if (e instanceof Error && 'code' in e && (e as { code?: string }).code === '23505' && !args.code && i < 4) continue;
      throw e;
    }
  }
  throw new DomainError('falha ao gerar código de afiliado', 'AFFILIATE_CODE_COLLISION');
}

export async function getAfiliadoByUser(db: DB, userId: string): Promise<Affiliate | null> {
  const [r] = await db.select().from(affiliates).where(eq(affiliates.userId, userId));
  return r ?? null;
}
export async function getAfiliadoByCode(db: DB, code: string): Promise<Affiliate | null> {
  const [r] = await db.select().from(affiliates).where(eq(affiliates.code, code.toUpperCase()));
  return r ?? null;
}

export async function registrarClique(db: DB, args: { affiliateId: string; ipHash?: string; userAgent?: string; landingPage?: string; cookieId?: string }): Promise<AffiliateClick> {
  const [r] = await db.insert(affiliateClicks).values(args).returning();
  return r;
}

export async function resolverAtribuicao(db: DB, args: {
  newUserId: string; newUserEmail: string; newUserCpf: string;
  manualCode?: string; cookieCode?: string; sourceClickId?: string;
}): Promise<{ affiliateId: string; needsReview: boolean } | null> {
  // 1. código manual vence cookie
  const code = args.manualCode?.trim() || args.cookieCode?.trim();
  if (!code) return null;
  const aff = await getAfiliadoByCode(db, code);
  if (!aff || aff.status !== 'active') return null;

  // 2. dados do dono do código para antifraude
  const [owner] = await db.select({ email: users.email, cpf: users.cpf }).from(users).where(eq(users.id, aff.userId));

  // 3. autoindicação: mesmo usuário/email/cpf → recusa
  if (aff.userId === args.newUserId) return null;
  if (owner && (owner.email === args.newUserEmail || owner.cpf === args.newUserCpf)) {
    // mesmo CPF/email do dono = autoindicação disfarçada → recusa
    return null;
  }

  // 4. multi-conta suspeita (mesmo CPF do afiliado em outro indicado) → needsReview
  let needsReview = false;
  // (heurística simples v1: se já existe conversão deste afiliado com indicado de mesmo CPF, marca review)
  // Sem coluna de CPF na conversão; deixa a flag para o admin via sinais futuros. v1: needsReview=false aqui,
  // exceto regra explícita abaixo:
  // — se o CPF do novo bate com o CPF do dono (já tratado acima como recusa) —
  // — placeholder de heurística adicional fica para Fase 4 antifraude —

  return await db.transaction(async (tx) => {
    const [conv] = await tx.insert(affiliateConversions).values({
      affiliateId: aff.id, referredUserId: args.newUserId, sourceClickId: args.sourceClickId ?? null, needsReview,
    }).returning();
    await tx.update(users).set({ referredByAffiliateId: aff.id }).where(eq(users.id, args.newUserId));
    return { affiliateId: conv.affiliateId, needsReview: conv.needsReview };
  });
}
```

**Correção do teste de needsReview:** o teste espera `needsReview=true` quando CPF do indicado = CPF do afiliado. Mas a regra 3 acima recusa (return null) nesse caso. Ajuste a regra: CPF igual ao do **dono** → em vez de recusar, marcar `needsReview = true` (suspeita, não recusa automática), e só recusar autoindicação quando for o **mesmo `userId`** ou **mesmo email**. Reescreva o bloco 3-4:
```ts
  if (aff.userId === args.newUserId) return null;                       // mesmo usuário = recusa
  if (owner && owner.email === args.newUserEmail) return null;          // mesmo email = recusa
  const needsReview = !!(owner && owner.cpf === args.newUserCpf);       // mesmo CPF = suspeita → review
```
(remova o `let needsReview = false` e o comentário-placeholder; use este `const`.)

- [ ] **Step 4: Rodar — passa** (`npm test -- src/services/affiliate.test.ts`).
- [ ] **Step 5: Suite + commit**

```bash
git add src/services/affiliate.ts src/services/affiliate.test.ts
git commit -m "feat(affiliate): serviço núcleo — criar/código/clique/atribuição com antifraude base"
```

---

### Task 1.3: Captura de indicação (rota /r/:code + cookie) e integração no cadastro

**Files:**
- Create: `src/routes/r.$code.tsx` (rota pública de redirect que registra clique + grava cookie)
- Modify: `src/services/auth.ts` (cadastro chama `resolverAtribuicao`)
- Modify: `src/lib/api/auth.functions.ts` (passa `manualCode` do form + lê cookie de ref)
- Modify: o formulário de cadastro (campo opcional "Código de indicação")

**Interfaces:**
- Consumes: `registrarClique`, `getAfiliadoByCode`, `resolverAtribuicao` (Task 1.2).
- Produces: cookie `lp_ref` (httpOnly, validade = `cookie_days`); cadastro vincula afiliado.

- [ ] **Step 1: Rota /r/:code**

Crie `src/routes/r.$code.tsx` — rota que no server: busca afiliado por code; se existe e ativo, registra clique (ip_hash = hash do IP do request, user_agent, landing_page) e seta cookie `lp_ref` com `{ code, cookieId }` (cookieId = uuid), `httpOnly`, `maxAge = cookieDays*86400`; depois redireciona para `/` (ou landing). Use o helper de cookie/redirect do TanStack Start já usado no projeto (ver `src/lib/session.ts` para o padrão de set-cookie no servidor). Se code inválido, redireciona pra `/` sem cookie.

- [ ] **Step 2: Cadastro lê cookie + campo manual**

Em `src/lib/api/auth.functions.ts`, no server fn de cadastro: aceite `referralCode?: string` no input (campo manual do form); leia o cookie `lp_ref` no servidor (`cookieCode`); após criar o usuário, chame `resolverAtribuicao(db, { newUserId, newUserEmail, newUserCpf, manualCode: input.referralCode, cookieCode })`. Limpe o cookie `lp_ref` após consumir. Toda essa resolução roda **depois** da criação do usuário, na mesma request, e nunca falha o cadastro (try/catch: se a atribuição der erro, o cadastro segue sem afiliado).

- [ ] **Step 3: Campo no form de cadastro**

No componente de cadastro (a tela de signup), adicione um `Field label="Código de indicação" optional` com `Input` que envia `referralCode` no payload. Pré-preencha com o code do cookie se disponível (opcional, melhora UX).

- [ ] **Step 4: Teste de integração**

Em `src/services/auth.test.ts` adicione: criar afiliado, cadastrar usuário passando `referralCode`, esperar `users.referred_by_affiliate_id` setado e uma `affiliate_conversions` criada.

- [ ] **Step 5: tsc + suite + commit**

```bash
git add src/routes/r.\$code.tsx src/services/auth.ts src/lib/api/auth.functions.ts src/services/auth.test.ts
git commit -m "feat(affiliate): captura de indicação por link/cookie + código manual no cadastro"
```

---
---

# FASE 2 — Motor de Comissão

### Task 2.1: Schema — affiliate_commissions

**Files:** Create `src/db/schema/affiliate-commissions.ts`; modify `index.ts`; create `migrations/0018_affiliate_commissions.sql`; modify journal.

```ts
import { pgTable, uuid, integer, bigint, timestamp, pgEnum, text, index } from 'drizzle-orm/pg-core';
import { affiliates } from './affiliates';
import { users } from './users';
import { transacoes } from './transacoes';

export const commissionStatus = pgEnum('commission_status', ['pendente','disponivel','paga','cancelada','bloqueada','em_analise']);

export const affiliateCommissions = pgTable('affiliate_commissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  affiliateId: uuid('affiliate_id').notNull().references(() => affiliates.id),
  referredUserId: uuid('referred_user_id').notNull().references(() => users.id),
  transactionId: uuid('transaction_id').notNull().references(() => transacoes.id).unique(),
  transactionAmountCents: bigint('transaction_amount_cents', { mode: 'number' }).notNull(),
  clientFeeCents: bigint('client_fee_cents', { mode: 'number' }).notNull(),
  supplierCostCents: bigint('supplier_cost_cents', { mode: 'number' }).notNull(),
  platformMarginCents: bigint('platform_margin_cents', { mode: 'number' }).notNull(),
  commissionRateBps: integer('commission_rate_bps').notNull(),
  commissionCents: bigint('commission_cents', { mode: 'number' }).notNull(),
  status: commissionStatus('status').notNull().default('pendente'),
  availableAt: timestamp('available_at', { withTimezone: true }),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  cancelReason: text('cancel_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({ byAff: index('aff_comm_aff_idx').on(t.affiliateId, t.status), byUser: index('aff_comm_user_idx').on(t.referredUserId) }));

export type AffiliateCommission = typeof affiliateCommissions.$inferSelect;
```
Migração `0018` com a DDL equivalente (enum + tabela + FKs + 2 índices + unique em transaction_id). Journal próximo idx. Commit `feat(db): tabela affiliate_commissions`.

---

### Task 2.2: Domínio — fórmula de comissão (pura, TDD)

**Files:** Create `src/domain/affiliate/commission.ts` + `commission.test.ts`.

**Produces:** `calcularComissao({ clientFeeCents, supplierCostCents, commissionRateBps }): { marginCents: number; commissionCents: number }` — `marginCents = clientFee − supplierCost`; se `<= 0` → comissão 0; senão `commissionCents = floor(marginCents × rateBps / 10000)`.

- [ ] Test:
```ts
import { describe, it, expect } from 'vitest';
import { calcularComissao } from './commission';

describe('calcularComissao', () => {
  it('20% sobre margem de R$1,00 = R$0,20', () => {
    // R$100 transação, cliente 4,5% = 450, fornecedor 3,5% = 350, margem = 100, rate 2000bps
    expect(calcularComissao({ clientFeeCents: 450, supplierCostCents: 350, commissionRateBps: 2000 }))
      .toEqual({ marginCents: 100, commissionCents: 20 });
  });
  it('margem zero/negativa não gera comissão', () => {
    expect(calcularComissao({ clientFeeCents: 350, supplierCostCents: 350, commissionRateBps: 2000 }))
      .toEqual({ marginCents: 0, commissionCents: 0 });
    expect(calcularComissao({ clientFeeCents: 300, supplierCostCents: 350, commissionRateBps: 2000 }).commissionCents).toBe(0);
  });
  it('arredonda para baixo (favorece a casa)', () => {
    // margem 99, 20% = 19.8 → 19
    expect(calcularComissao({ clientFeeCents: 449, supplierCostCents: 350, commissionRateBps: 2000 }).commissionCents).toBe(19);
  });
});
```
- [ ] Impl:
```ts
export function calcularComissao(args: { clientFeeCents: number; supplierCostCents: number; commissionRateBps: number }): { marginCents: number; commissionCents: number } {
  const marginCents = args.clientFeeCents - args.supplierCostCents;
  if (marginCents <= 0) return { marginCents: Math.max(marginCents, 0) === 0 ? 0 : marginCents, commissionCents: 0 };
  const commissionCents = Math.floor((marginCents * args.commissionRateBps) / 10000);
  return { marginCents, commissionCents };
}
```
(Ajuste: para margem negativa o teste só checa `commissionCents=0`; retorne `marginCents` real, comissão 0.)
- [ ] Commit `feat(affiliate): fórmula de comissão sobre margem (floor)`.

---

### Task 2.3: Gerar comissão em transação confirmada (cash-in + cash-out)

**Files:** Create `src/services/affiliate-commission.ts` + test; modify `src/services/ledger.ts` (ou o ponto onde a transação vira `completed`) para chamar o gerador.

**Produces:** `gerarComissaoSeIndicado(tx, { transacaoId }): Promise<AffiliateCommission | null>` — lê a transação; se o `userId` dela tem `referred_by_affiliate_id`, busca o afiliado (ativo), calcula comissão via `calcularComissao({ clientFeeCents: tx.taxaCents, supplierCostCents: tx.custoBspayCents, commissionRateBps: aff.commissionRateBps })`; se `commissionCents > 0`, insere `affiliate_commissions` (snapshot completo, status `pendente` ou `em_analise` se a conversão tem `needsReview`), `unique(transactionId)` evita duplicar. Idempotente.

Chamada: no `creditCashIn` e `debitCashOut` (ledger), após inserir a transação `completed`, dentro da MESMA transação, chame `gerarComissaoSeIndicado(tx, { transacaoId: txRow.id })`. Assim toda movimentação com margem de um indicado gera comissão. Teste cobre: indicado faz cash-in → comissão pendente criada com valores certos; não-indicado → nenhuma; margem 0 → nenhuma; idempotência (rodar 2x não duplica).

Commit `feat(affiliate): gera comissão pendente em toda transação confirmada de indicado`.

---

### Task 2.4: Liberação automática (pendente → disponível)

**Files:** Create `src/services/affiliate-release.ts` + test; create rota cron `src/routes/api/cron/liberar-comissoes.ts`; modify `vercel.json` (cron diário).

**Produces:** `liberarComissoesVencidas(db, { releaseDays }): Promise<{ liberadas: number }>` — para cada comissão `pendente` cuja transação tem ≥ `releaseDays` dias e (a transação NÃO está estornada/cancelada) e (o indicado NÃO está bloqueado) → seta `status='disponivel'`, `available_at=now()`. Comissões com flag ficam `em_analise`. `releaseDays` vem de config global (default 30) — guardar em `fee_config` um campo `commission_release_days` ou numa config de afiliado; **decisão:** novo campo `commission_release_days integer NOT NULL DEFAULT 30` e `withdrawal_min_cents integer NOT NULL DEFAULT 5000` em `fee_config` (migração `0019_affiliate_config.sql`). A rota cron chama o serviço. `vercel.json` ganha `{ "path": "/api/cron/liberar-comissoes", "schedule": "0 3 * * *" }`.

Teste: comissão pendente com transação de 31 dias atrás e sem estorno → vira disponível; de 10 dias → continua pendente; com transação estornada → não libera (vira em_analise).

Commit `feat(affiliate): liberação automática de comissão após prazo (cron)`.

---

### Task 2.5: Clawback (estorno → cancela/débito)

**Files:** Create `src/services/affiliate-clawback.ts` + test; modify o serviço/admin que marca transação estornada para chamar o clawback.

**Produces:** `marcarTransacaoEstornada(db, { transacaoId, adminUserId, reason }): Promise<void>` (transacional):
- Marca a transação como estornada (campo de estado/flag — usar o enum de estado de `transacoes` com valor `reversed` se existir, ou um boolean `estornada`; **decisão:** adicionar `estornada boolean NOT NULL DEFAULT false` + `estornada_em timestamp` a `transacoes` na migração `0019`).
- Para a comissão dessa transação:
  - se status ∈ {pendente, disponivel, em_analise} → `cancelada` (+reason). Some do disponível naturalmente.
  - se status = paga → `cancelada` (+reason) **e** `affiliates.debt_cents += commissionCents` (vira débito).
- Grava `audit_logs` (Fase 4) — se a Fase 4 ainda não existir no momento da execução, deixe um TODO de auditoria só aqui? Não: a ordem de fases garante Fase 4 já existe. Chame `registrarAuditLog`.

Disponível líquida (usada em saque/área do afiliado) = `max(0, Σ disponivel − debt_cents)`.

Teste: estorno antes de pagar → comissão cancelada, debt inalterado; estorno depois de paga → comissão cancelada + debt aumenta; registro nunca some.

Commit `feat(affiliate): clawback de estorno — cancela comissão e gera débito quando já paga`.

---
---

# FASE 3 — Saques

### Task 3.1: Schema affiliate_withdrawals
Create `src/db/schema/affiliate-withdrawals.ts` (enum `withdrawal_status` = solicitado|aprovado|pago|recusado; campos do spec), index, migração `0020`, journal. Commit `feat(db): tabela affiliate_withdrawals`.

### Task 3.2: Serviço de saque
Create `src/services/affiliate-withdrawal.ts` + test.
**Produces:**
- `solicitarSaque(db, { affiliateId, amountCents, pixKey, withdrawalMinCents }): Promise<AffiliateWithdrawal>` — valida: afiliado `active`; `amountCents >= withdrawalMinCents`; `amountCents <= disponivelLiquida` (Σ disponivel − debt). Cria saque `solicitado` e vincula (reserva) comissões `disponivel` somando até o valor (marca um campo `withdrawal_id` nas comissões OU cria tabela de junção; **decisão:** adicionar `withdrawal_id uuid` nullable em `affiliate_commissions` na migração `0020`). Comissões reservadas não contam para nova solicitação.
- `aprovarSaque(db, { withdrawalId, adminUserId })` → `aprovado` + audit.
- `pagarSaque(db, { withdrawalId, adminUserId })` → `pago`, `paid_at`; comissões vinculadas → `paga` com `paid_at`; audit.
- `recusarSaque(db, { withdrawalId, adminUserId, reason })` → `recusado`+reason; comissões vinculadas voltam a `disponivel` (limpa `withdrawal_id`); audit.
Testes cobrem cada caminho + as validações (mínimo, disponível líquida com débito, status do afiliado, dupla reserva).
Commit `feat(affiliate): saque — solicitar/aprovar/pagar/recusar com reserva de comissões`.

---
---

# FASE 4 — Painel Admin + Auditoria

### Task 4.0: Auditoria + helper de admin
Create `src/db/schema/audit-logs.ts` (migração `0021`), `src/services/audit.ts` com `registrarAuditLog(db, { adminUserId, action, entityType, entityId, oldValue?, newValue?, reason? })` (insert append-only; sem update/delete exportados). Create `src/lib/admin-guard.ts` com `assertAdmin(db, userId)` (busca role, throw 403 se não admin) para reuso nas server functions de admin. Test: log grava; `assertAdmin` rejeita user comum. Commit `feat(admin): auditoria append-only + assertAdmin`.

### Task 4.1: Server functions de gestão de afiliado (admin)
Create `src/lib/api/affiliate-admin.functions.ts` — todas com `authMiddleware` + `assertAdmin`: ativar/bloquear/suspender afiliado; gerar/editar code; setar `commissionRateBps`/`cookieDays`/`demoBalanceCents`; setar taxas (cliente+fornecedor) por usuário; listar indicados/volume/margem/comissões/saques por afiliado; colocar comissão em análise; cancelar/bloquear comissão (reason); `marcarTransacaoEstornada`; aprovar/recusar/pagar saque. Cada mutação chama `registrarAuditLog`. Test: cada fn exige admin (user comum → erro); mutações geram audit log. Commit `feat(admin): server functions de afiliados com auditoria`.

### Task 4.2: Dashboard admin (afiliados)
Create `src/routes/admin.afiliados.index.tsx` + `admin.afiliados.$id.tsx` usando primitivos: lista com totais (afiliados ativos/bloqueados, indicados, volume, margem real, comissões pend/disp/pagas, saques) + ranking + filtros; detalhe por afiliado com tudo do spec + ações (bloquear, editar rate, aprovar saque, etc.). Server fn de métricas agregadas em `src/services/admin/affiliate-metrics.ts` + test. Commit `feat(admin): dashboard e gestão de afiliados`.

---
---

# FASE 5 — Área do Afiliado + Conta Demo

### Task 5.1: Área real do afiliado (permission-gated)
Create `src/routes/app.afiliado.tsx` + server fn `getAffiliateDashboardFn` (em `src/lib/api/affiliate.functions.ts`) que valida `getAfiliadoByUser(db, context.userId)` ativo — senão `throw 403`. Retorna: link+code, cliques, cadastros, indicados aprovados, volume, margem gerada, rate, comissão pendente/disponível líquida/paga, debt, histórico de transações comissionadas (com a quebra por linha), histórico de saques. UI com primitivos (`PageHeader`, `StatCard`, `Badge`, tabela). Botão "Solicitar saque" habilitado quando disponível líquida ≥ mínimo → chama `solicitarSaqueFn` (server fn nova, valida no backend). Test: user comum → 403; afiliado vê só os próprios dados; saque abaixo do mínimo rejeitado. Commit `feat(affiliate): área real do afiliado com saque`.

### Task 5.2: Conta demo + atalho discreto
Modify `AppShell`/dashboard para suportar "modo demo": quando o afiliado está em modo demo (estado de sessão/flag client + validado server nas rotas financeiras), o saldo exibido = `affiliates.demo_balance_cents` (lido via server fn `getDemoStateFn` que só responde para afiliados), e **toda rota financeira real** (envio/saque/transferência) checa no backend "não está em demo" antes de mover dinheiro — em demo, retorna erro/no-op, nunca toca o ledger. Atalho discreto: handler de 3 cliques no logo (~1,5s) que, **se** `getAfiliadoByUser` ativo (validado no backend ao navegar), leva a `/app/afiliado`; para não-afiliados o gesto não faz nada (a rota `/app/afiliado` já é 403 no backend). Nenhum dado real (saldo real, CPF) aparece em modo demo. `can_withdraw_demo_balance` sempre false — guard no backend rejeita qualquer saque de saldo demo. Test: demo nunca credita/debita ledger; saque de demo bloqueado; gesto só abre área real para afiliado. Commit `feat(affiliate): conta demo separada + atalho discreto para área real`.

---

## Self-Review

**Spec coverage:** F0 margem (custo BSPay config+sugestão, cálculo por transação, dashboard) ✅; F1 núcleo (afiliados, link/cookie/manual, antifraude auto+review) ✅; F2 comissão (fórmula floor, vitalícia cash-in+out, status, liberação cron, clawback+débito) ✅; F3 saques (solicitar/aprovar/pagar/recusar, mínimo, reserva) ✅; F4 admin+auditoria (assertAdmin, audit append-only, gestão, dashboard) ✅; F5 área+demo (permission-gated 403, saldo demo separado, atalho 3-cliques, guards) ✅. Princípios: cálculo backend, centavos/bps, nada apagado (status+reason), auditoria, permissão server-side, demo isolado — todos mapeados.

**Placeholder scan:** Tasks de F0/F1/F2.1-2.2 têm código completo. Tasks F2.3-F5 são especificadas com schema/interfaces/fórmulas/testes mas em granularidade de "task spec" (não cada linha) — ao executar via subagentes, cada uma recebe contexto suficiente; se um implementador precisar de mais detalhe de uma task de F2.3+, o controlador expande a task naquele momento (as decisões de design já estão todas no spec). Marcações `decisão:` resolvem ambiguidades inline (campos extras de migração nomeados).

**Type consistency:** `FeeConfig` (+supplier) consistente F0; `calcularComissao` (F2.2) consome `clientFeeCents/supplierCostCents/commissionRateBps` e é chamado em F2.3 com `tx.taxaCents/tx.custoBspayCents/aff.commissionRateBps`; `resolverAtribuicao` retorno `{affiliateId, needsReview}` usado em F1.3 e a flag flui pra F2.3 (status em_analise); `debt_cents` definido em F1.1 e usado em F2.5/F3.2/F5.1 (disponível líquida); `assertAdmin`/`registrarAuditLog` (F4.0) consumidos por F4.1/F2.5.

**Nota de granularidade:** F0 e F1 estão em detalhe máximo (são a fundação e o caminho crítico). F2.3→F5 estão em spec-de-task com schema/fórmula/teste definidos — densidade suficiente para subagente implementar com o spec aprovado em mãos. Se preferir detalhe linha-a-linha também em F2.3→F5 antes de executar, peça e eu expando essas tasks.
