# Planos Upsell Exclusivos + Loop de Downsell + Gestor de Grupo + Mídia Avançada Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar 4 capacidades ao Telegram Funnel Builder: (1) planos cadastrados numa categoria separada "Planos Upsell" que nunca aparecem em "Escolha seu plano", só oferecidos via sequência de Upsell/Downsell; (2) Downsell Geral com repetição configurável (a cada X horas, até N vezes) em vez de sequência finita única; (3) gestor de grupo/canal que gera link de convite de uso único por compra e remove o membro automaticamente quando a assinatura expira (exige bot admin); (4) suporte real a vídeo/nota de voz/nota de vídeo/documento em TODOS os pontos que enviam mídia (hoje todo `MediaAsset` é enviado como foto, mesmo quando configurado como vídeo/áudio — bug silencioso), mais indicador "digitando..." automático antes de qualquer envio.

**Architecture:** Reaproveita 100% da infraestrutura já existente (FunnelConfig, runtime event-driven, funnel_jobs, funnel_subscriptions) — zero migration nova. Planos upsell são um segundo array `PlanConfig[]` no mesmo `FunnelConfig`, resolvidos por um helper puro que busca nos dois arrays. O loop de downsell usa o `payloadJson` (jsonb livre) do job pra rastrear quantas vezes já repetiu, sem coluna nova. O gestor de grupo estende o `TelegramClient` com 2 métodos novos (`createInviteLink`, `kickMember`) e conecta esses métodos nos dois pontos que já existem mas eram só best-effort/log (`entregar()` e `processarExpiracao()`).

**Tech Stack:** TanStack Start, Drizzle ORM, Zod, Vitest, React 19, Telegram Bot API (`createChatInviteLink`, `banChatMember`+`unbanChatMember`).

## Global Constraints

- `upsellPlans` usa o mesmo tipo `PlanConfig` de `plans` — zero tipo novo, mesmo limite de 10 itens, mesma validação Zod.
- `show_plans` (lista de planos inicial) NUNCA itera `upsellPlans` — só `cfg.plans`. Confirmar com teste de regressão explícito.
- `findPlanById` é a ÚNICA forma de resolver um plano a partir de um `planId` vindo de uma sequência de Upsell/Downsell — não duplicar a lógica de busca em mais de um lugar.
- Loop de downsell só se aplica a `generalSequences` (Geral), nunca a `pixGeneratedSequences` (PIX Gerado) — por escopo explícito do pedido original.
- Antes de reagendar um loop de downsell, sempre reconfirmar que o contato ainda não tem venda paga neste funil — evita reagendar pra quem já comprou entre o agendamento anterior e o disparo atual.
- `kickMember` é "ban + unban" (não ban permanente) — o cliente pode reentrar se comprar de novo.
- `createInviteLink` usa `memberLimit: 1` (uso único, antifraude) — nunca reaproveitar o mesmo link entre compras.
- Toda chamada de `createInviteLink`/`kickMember` que falhar (bot sem permissão de admin) deve cair em fallback gracioso (log de erro, não quebra a entrega/expiração) — nunca deixar uma `DomainError` não tratada vazar pro webhook.
- Sem migration nova em nenhuma das 3 features — tudo cabe em `config_json` (jsonb) ou `payload_json` (jsonb) já existentes.
- Teste real do repo: `testDb`/`ensureMigrated`/`truncateAll`/`createUser` de `@/test/db`/`@/test/factories` — nunca `@/db/client` direto.

---

## File Structure

**Domínio (`src/domain/funnel/`):**
- `config-types.ts` (modificar) — `FunnelConfig.upsellPlans: PlanConfig[]`; `OfferSequenceConfig.repeatEveryHours: number | null` + `.repeatMaxTimes: number`.
- `config-schema.ts` (modificar) — Zod pros 2 campos novos + `defaultFunnelConfig()` inclui `upsellPlans: []`.
- `plans.ts` (criar) — `findPlanById(cfg, id)`.
- `plans.test.ts` (criar).

**Telegram (`src/lib/telegram/`):**
- `types.ts` (modificar) — `TelegramClient.createInviteLink`/`.kickMember`.
- `real.ts` (modificar) — implementação real via Bot API.
- `real.test.ts` (modificar) — testes dos 2 métodos novos.
- `mock.ts` (modificar) — implementação determinística + arrays de chamadas pra teste.

**Serviços (`src/services/funnels/`):**
- `funnel-runtime.service.ts` (modificar) — troca os 4 lookups de plano em upsell/downsell por `findPlanById`.
- `funnel-runtime.service.test.ts` (modificar) — teste de upsell apontando pra `upsellPlans` + regressão de `show_plans` nunca listar `upsellPlans`.
- `funnel-jobs.service.ts` (modificar) — loop de `downsell_general`.
- `funnel-jobs.service.test.ts` (modificar) — testes do loop.
- `funnel-delivery.service.ts` (modificar) — `entregar()` gera invite link de uso único.
- `funnel-delivery.service.test.ts` (modificar) — testes do invite link + fallback.
- `funnel-subscription.service.ts` (modificar) — `processarExpiracao` chama `kickMember` de verdade.
- `funnel-subscription.service.test.ts` (modificar) — teste do kick real.

**UI (`src/components/funnels/`):**
- `shared/PlanEditorList.tsx` (criar) — lista reutilizável de edição de planos (extraída de `PlansTab`).
- `shared/OfferSequenceEditor.tsx` (modificar) — prop `showRepeat?` + campos de repetição.
- `shared/DeliverySelector.tsx` (modificar) — chip de aviso pra grupo/canal.
- `tabs/PlansTab.tsx` (modificar) — usa `PlanEditorList`.
- `tabs/UpsellTab.tsx` (modificar) — sub-seção "Planos exclusivos de upsell" usando `PlanEditorList`; `newOfferSequence()` ganha defaults dos campos de repetição; passa lista combinada de planos pro `OfferSequenceEditor`.
- `tabs/DownsellTab.tsx` (modificar) — `showRepeat={subTab === 'general'}`; passa lista combinada de planos.

---

## Shared Type Contracts

```ts
// src/domain/funnel/config-types.ts (trechos modificados)
export type OfferSequenceConfig = {
  id: string;
  enabled: boolean;
  media: MediaAsset[];
  delayMinutes: number;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  message: string;
  planIds: string[];
  acceptButtonText: string;
  refuseButtonText: string;
  hideRefuseButton: boolean;
  delivery: DeliveryConfig | null;
  repeatEveryHours: number | null; // null = não repete
  repeatMaxTimes: number;          // 0 = sem repetição; ignorado se repeatEveryHours=null
};

export type FunnelConfig = {
  version: 1;
  bots: FunnelBotsConfig;
  welcome: WelcomeConfig;
  plans: PlanConfig[];
  upsellPlans: PlanConfig[]; // NOVO — nunca aparece em show_plans, só via planIds de sequência
  upsell: UpsellConfig;
  downsell: DownsellConfig;
  orderBump: OrderBumpConfig;
  packs: PacksConfig;
  payment: PaymentConfig;
  subscription: SubscriptionConfig;
  ranking: RankingConfig;
  buttons: CustomButtonConfig[];
};
```

```ts
// src/lib/telegram/types.ts (métodos novos na interface TelegramClient)
export interface TelegramClient {
  getMe(): Promise<BotMe>;
  setWebhook(url: string, secretToken?: string): Promise<void>;
  sendMessage(input: SendMessageInput): Promise<SendMessageResponse>;
  sendPhoto(input: SendPhotoInput): Promise<SendPhotoResponse>;
  answerCallbackQuery(callbackQueryId: string, text?: string): Promise<void>;
  createInviteLink(chatId: string, opts?: { memberLimit?: number; expireUnixSeconds?: number }): Promise<{ inviteLink: string }>;
  kickMember(chatId: string, telegramUserId: string): Promise<void>;
}
```

```ts
// src/domain/funnel/plans.ts
import type { FunnelConfig, PlanConfig } from './config-types';
export function findPlanById(cfg: FunnelConfig, id: string): PlanConfig | undefined {
  return cfg.plans.find((p) => p.id === id) ?? cfg.upsellPlans.find((p) => p.id === id);
}
```

---

# PHASE 1 — Planos upsell exclusivos

### Task 1: Tipos + Zod + defaults

**Files:**
- Modify: `src/domain/funnel/config-types.ts`
- Modify: `src/domain/funnel/config-schema.ts`
- Modify: `src/domain/funnel/config-schema.test.ts`

**Interfaces:**
- Produces: `FunnelConfig.upsellPlans: PlanConfig[]`, validado e com default `[]`.

- [ ] **Step 1: Adicionar o campo ao tipo**

Em `src/domain/funnel/config-types.ts`, no `export type FunnelConfig = {...}`, adicionar a linha `upsellPlans: PlanConfig[];` logo após `plans: PlanConfig[];`.

- [ ] **Step 2: Escrever o teste (falha)**

Adicionar em `src/domain/funnel/config-schema.test.ts`:

```ts
it('defaultFunnelConfig() inclui upsellPlans vazio e válido', () => {
  const cfg = defaultFunnelConfig();
  expect(cfg.upsellPlans).toEqual([]);
  expect(FunnelConfigSchema.safeParse(cfg).success).toBe(true);
});
it('rejeita mais de 10 upsellPlans', () => {
  const cfg = defaultFunnelConfig();
  cfg.upsellPlans = Array.from({ length: 11 }, (_, i) => ({
    id: `up${i}`, name: 'X', priceCents: 1000, duration: 'monthly' as const,
    buttonColor: 'default' as const, deliveryMode: 'default' as const, delivery: null,
    customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' as const },
  }));
  expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
});
```

- [ ] **Step 2b: Rodar e ver falhar**

Run: `npx vitest run src/domain/funnel/config-schema.test.ts` → FAIL (`upsellPlans` ausente do schema/default, `cfg.upsellPlans` é `undefined`).

- [ ] **Step 3: Implementar no schema**

Em `src/domain/funnel/config-schema.ts`, no objeto `FunnelConfigSchema`, adicionar logo após `plans: z.array(PlanConfigSchema).max(10),`:

```ts
  upsellPlans: z.array(PlanConfigSchema).max(10),
```

Em `defaultFunnelConfig()`, no objeto retornado, adicionar logo após `plans: [],`:

```ts
    upsellPlans: [],
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run src/domain/funnel/config-schema.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/funnel/config-types.ts src/domain/funnel/config-schema.ts src/domain/funnel/config-schema.test.ts
git commit -m "feat(funnel): campo upsellPlans no FunnelConfig (planos exclusivos de upsell)"
```

---

### Task 2: `findPlanById` (helper puro)

**Files:**
- Create: `src/domain/funnel/plans.ts`
- Test: `src/domain/funnel/plans.test.ts`

**Interfaces:**
- Consumes: `FunnelConfig`, `PlanConfig` (Task 1).
- Produces: `findPlanById(cfg, id): PlanConfig | undefined`.

- [ ] **Step 1: Escrever o teste (falha)**

```ts
// src/domain/funnel/plans.test.ts
import { describe, it, expect } from 'vitest';
import { findPlanById } from './plans';
import { defaultFunnelConfig } from './config-schema';
import type { PlanConfig } from './config-types';

function plan(id: string, name: string): PlanConfig {
  return {
    id, name, priceCents: 1000, duration: 'monthly', buttonColor: 'default',
    deliveryMode: 'default', delivery: null, customOrderBump: null,
    priceVariation: { enabled: false, amountCents: 0, direction: 'random' },
  };
}

describe('findPlanById', () => {
  it('encontra em cfg.plans', () => {
    const cfg = defaultFunnelConfig();
    cfg.plans = [plan('p1', 'Mensal')];
    expect(findPlanById(cfg, 'p1')?.name).toBe('Mensal');
  });
  it('encontra em cfg.upsellPlans quando não está em cfg.plans', () => {
    const cfg = defaultFunnelConfig();
    cfg.upsellPlans = [plan('u1', 'VIP Upsell')];
    expect(findPlanById(cfg, 'u1')?.name).toBe('VIP Upsell');
  });
  it('retorna undefined se não existe em nenhum dos dois', () => {
    const cfg = defaultFunnelConfig();
    expect(findPlanById(cfg, 'nao-existe')).toBeUndefined();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/domain/funnel/plans.test.ts` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar**

```ts
// src/domain/funnel/plans.ts
import type { FunnelConfig, PlanConfig } from './config-types';

export function findPlanById(cfg: FunnelConfig, id: string): PlanConfig | undefined {
  return cfg.plans.find((p) => p.id === id) ?? cfg.upsellPlans.find((p) => p.id === id);
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/domain/funnel/plans.test.ts` → PASS (3 testes).

- [ ] **Step 5: Commit**

```bash
git add src/domain/funnel/plans.ts src/domain/funnel/plans.test.ts
git commit -m "feat(funnel): helper findPlanById (busca em plans + upsellPlans)"
```

---

### Task 3: Runtime — usar `findPlanById` na resolução de upsell/downsell

**Files:**
- Modify: `src/services/funnels/funnel-runtime.service.ts`
- Modify: `src/services/funnels/funnel-runtime.service.test.ts`

**Interfaces:**
- Consumes: `findPlanById` (Task 2).
- Produces: nenhuma interface nova — comportamento: sequências de upsell/downsell com `planIds` apontando para `upsellPlans` agora resolvem corretamente.

> **Atenção:** existem 6 lugares em `funnel-runtime.service.ts` que fazem `cfg.plans.find((p) => p.id === ...)`. APENAS 4 devem trocar para `findPlanById` (os de upsell_accept/downsell_accept, que montam o item do carrinho e buscam o `refPlan` pro nome no template de pagamento). Os outros 2 (resolução do `plan:<id>` vindo de `show_plans`, e a resolução dentro de `iniciarCobranca`) DEVEM continuar usando `cfg.plans.find(...)` puro — esse fluxo é exclusivamente sobre os planos visíveis na lista inicial, nunca deve aceitar um id de `upsellPlans`.

- [ ] **Step 1: Escrever o teste (falha)**

Adicionar em `src/services/funnels/funnel-runtime.service.test.ts` (usar os mesmos fixtures/imports já presentes no arquivo — `testDb`, `ensureMigrated`, `truncateAll`, `createUser`, `encryptSecret`, `defaultFunnelConfig`, `atualizarConfig`, `atualizarStatus`, mock telegram):

```ts
it('upsell com planId em upsellPlans resolve e gera PIX corretamente', async () => {
  const cfg = defaultFunnelConfig();
  cfg.bots.linkedBotIds = [botId];
  cfg.plans = [{ id: planId, name: 'VIP', priceCents: 4990, duration: 'monthly', buttonColor: 'default', deliveryMode: 'default', delivery: { type: 'message', message: 'ok' }, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' } }];
  cfg.upsellPlans = [{ id: 'up1', name: 'Upgrade VIP+', priceCents: 9990, duration: 'monthly', buttonColor: 'default', deliveryMode: 'default', delivery: { type: 'message', message: 'upgrade ok' }, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' } }];
  cfg.upsell = { enabled: true, defaultDelivery: null, sequences: [{ id: 'seq1', enabled: true, media: [], delayMinutes: 0, discountType: 'percentage', discountValue: 0, message: 'Upgrade?', planIds: ['up1'], acceptButtonText: 'Sim', refuseButtonText: 'Não', hideRefuseButton: false, delivery: null, repeatEveryHours: null, repeatMaxTimes: 0 }] };
  await atualizarConfig(testDb, userId, funnelId, cfg);
  await atualizarStatus(testDb, userId, funnelId, 'active');

  await handleFunnelEvent(testDb, { botId, ev: cb('upsell_accept:seq1') });
  const sales = await testDb.select().from(funnelSales).where(eq(funnelSales.funnelId, funnelId));
  const upsellSale = sales.find((s) => s.source === 'upsell');
  expect(upsellSale?.status).toBe('pix_created');
  expect(upsellSale?.totalCents).toBe(9990);
});

it('show_plans nunca lista planos de upsellPlans', async () => {
  const cfg = defaultFunnelConfig();
  cfg.bots.linkedBotIds = [botId];
  cfg.plans = [{ id: planId, name: 'Visível', priceCents: 4990, duration: 'monthly', buttonColor: 'default', deliveryMode: 'default', delivery: null, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' } }];
  cfg.upsellPlans = [{ id: 'hidden1', name: 'Oculto', priceCents: 9990, duration: 'monthly', buttonColor: 'default', deliveryMode: 'default', delivery: null, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' } }];
  await atualizarConfig(testDb, userId, funnelId, cfg);
  await atualizarStatus(testDb, userId, funnelId, 'active');

  await handleFunnelEvent(testDb, { botId, ev: cb('show_plans') });
  const lastMsg = sharedMock.sent[sharedMock.sent.length - 1];
  expect(lastMsg.buttons?.some((b) => b.value === 'plan:hidden1')).toBe(false);
  expect(lastMsg.buttons?.some((b) => b.value === `plan:${planId}`)).toBe(true);
});
```

> **Nota ao implementador:** confirme os nomes exatos de fixtures (`cb`, `sharedMock`, `botId`, `planId`, `funnelId`, `userId`) lendo o topo do arquivo de teste existente antes de colar — eles já existem dos testes anteriores (Tasks 2.7/3.3/3.4 do plano anterior). Se o arquivo usar `vi.mock` com um mock telegram diferente (não `sharedMock`), adapte a leitura da última mensagem enviada para o nome real da variável.

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-runtime.service.test.ts` → FAIL (o teste de upsell falha porque `cfg.plans.find` não acha `up1` em `cfg.plans`; o teste de `show_plans` já passa hoje por construção, mas escreva-o mesmo assim como regressão explícita).

- [ ] **Step 3: Implementar a troca**

Em `src/services/funnels/funnel-runtime.service.ts`:
1. Adicionar o import: `import { findPlanById } from "@/domain/funnel/plans";`
2. Localizar o bloco `upsell_accept:` — onde monta `items` a partir de `seq.planIds` (linha aproximada 382) e troca `cfg.plans.find((p) => p.id === pid)` por `findPlanById(cfg, pid)`.
3. Localizar o `refPlan = cfg.plans.find((p) => p.id === seq.planIds[0])` dentro do bloco `upsell_accept:` (linha aproximada 412) e trocar por `findPlanById(cfg, seq.planIds[0] ?? '')`.
4. Repetir os mesmos 2 pontos dentro do bloco `downsell_accept:` (linhas aproximadas 449 e 479).
5. **NÃO tocar** na linha `const plan = cfg.plans.find((p) => p.id === planId);` do bloco que trata `data.startsWith('plan:')` (vindo de `show_plans`), nem na resolução de plano dentro do helper `iniciarCobranca` — esses ficam exatamente como estão.

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-runtime.service.test.ts` → PASS.

- [ ] **Step 5: Rodar a suíte completa do módulo.** Run: `npx vitest run src/services/funnels` → todos passam, sem regressão.

- [ ] **Step 6: Commit**

```bash
git add src/services/funnels/funnel-runtime.service.ts src/services/funnels/funnel-runtime.service.test.ts
git commit -m "feat(funnel): upsell/downsell resolvem planos tambem em upsellPlans"
```

---

### Task 4: UI — `PlanEditorList` compartilhado + sub-seção de planos exclusivos no Upsell

**Files:**
- Create: `src/components/funnels/shared/PlanEditorList.tsx`
- Modify: `src/components/funnels/tabs/PlansTab.tsx`
- Modify: `src/components/funnels/tabs/UpsellTab.tsx`

**Interfaces:**
- Produces: `PlanEditorList({ plans, onChange, max }: { plans: PlanConfig[]; onChange: (plans: PlanConfig[]) => void; max: number })` — lista de planos com add/remove/editar, idêntica à UI que já existe em `PlansTab`.

- [ ] **Step 1: Extrair `PlanEditorList.tsx`** copiando o corpo de `PlansTab.tsx` (a função `newPlan()` e o JSX de `plans.map(...)` + botão "+ Plano"), parametrizando por `plans`/`onChange`/`max` em vez de `config`/`onChange={onChangeFunnelConfig}`/`10` fixo:

```tsx
// src/components/funnels/shared/PlanEditorList.tsx
import { nanoid } from "nanoid";
import type { PlanConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/funnels/shared/MoneyInput";
import { DeliverySelector } from "@/components/funnels/shared/DeliverySelector";
import { ToggleCard } from "@/components/funnels/shared/ToggleCard";

const DURATIONS: PlanConfig["duration"][] = [
  "single", "daily", "weekly", "monthly", "quarterly", "semiannual", "annual", "lifetime",
];

export function newPlan(): PlanConfig {
  return {
    id: nanoid(8), name: "", priceCents: 500, duration: "monthly", buttonColor: "default",
    deliveryMode: "default", delivery: null, customOrderBump: null,
    priceVariation: { enabled: false, amountCents: 0, direction: "random" },
  };
}

export function PlanEditorList({
  plans,
  onChange,
  max,
}: {
  plans: PlanConfig[];
  onChange: (plans: PlanConfig[]) => void;
  max: number;
}) {
  const setPlan = (i: number, patch: Partial<PlanConfig>) =>
    onChange(plans.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  return (
    <div className="space-y-4">
      {plans.map((p, i) => (
        <div key={p.id} className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="font-medium">Plano {i + 1}</p>
            <Button variant="ghost" size="sm" onClick={() => onChange(plans.filter((_, j) => j !== i))}>
              Remover
            </Button>
          </div>
          <Field label="Nome" htmlFor="">
            <Input value={p.name} onChange={(e) => setPlan(i, { name: e.target.value })} />
          </Field>
          <Field label="Preço" htmlFor="">
            <MoneyInput valueCents={p.priceCents} onChange={(priceCents) => setPlan(i, { priceCents })} />
          </Field>
          <Field label="Duração" htmlFor="">
            <select
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              value={p.duration}
              onChange={(e) => setPlan(i, { duration: e.target.value as PlanConfig["duration"] })}
            >
              {DURATIONS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </Field>
          <ToggleCard
            title="Entrega personalizada"
            enabled={p.deliveryMode === "custom"}
            onToggle={(on) =>
              setPlan(i, { deliveryMode: on ? "custom" : "default", delivery: on ? (p.delivery ?? { type: "message", message: "" }) : null })
            }
          >
            {p.delivery && <DeliverySelector value={p.delivery} onChange={(delivery) => setPlan(i, { delivery })} />}
          </ToggleCard>
          <ToggleCard
            title="Variação de preço"
            description="Preço único por cliente (antifraude)."
            enabled={p.priceVariation.enabled}
            onToggle={(enabled) => setPlan(i, { priceVariation: { ...p.priceVariation, enabled } })}
          >
            <Field label="Variação (centavos)" htmlFor="">
              <Input
                type="number"
                value={String(p.priceVariation.amountCents)}
                onChange={(e) => setPlan(i, { priceVariation: { ...p.priceVariation, amountCents: Number(e.target.value) } })}
              />
            </Field>
            <select
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
              value={p.priceVariation.direction}
              onChange={(e) => setPlan(i, { priceVariation: { ...p.priceVariation, direction: e.target.value as "random" | "increase" | "decrease" } })}
            >
              <option value="random">Aleatória</option>
              <option value="increase">Aumentar</option>
              <option value="decrease">Diminuir</option>
            </select>
          </ToggleCard>
        </div>
      ))}
      {plans.length < max && (
        <Button variant="outline" onClick={() => onChange([...plans, newPlan()])}>+ Plano</Button>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Refatorar `PlansTab.tsx` para usar `PlanEditorList`**

```tsx
// src/components/funnels/tabs/PlansTab.tsx
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { PlanEditorList } from "@/components/funnels/shared/PlanEditorList";

export function PlansTab({ config, onChange }: { config: FunnelConfig; onChange: (c: FunnelConfig) => void }) {
  return (
    <PlanEditorList plans={config.plans} onChange={(plans) => onChange({ ...config, plans })} max={10} />
  );
}
```

- [ ] **Step 3: Adicionar sub-seção em `UpsellTab.tsx`**

No final do `<ToggleCard title="Upsell" ...>` existente (ou como um segundo `ToggleCard`/seção logo abaixo, fora do toggle principal — escolha manter sempre visível, já que cadastrar planos exclusivos não depende do toggle de upsell estar ligado), adicionar:

```tsx
import { PlanEditorList } from "@/components/funnels/shared/PlanEditorList";
// ...dentro do componente, após o ToggleCard de "Upsell":
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="mb-1 font-medium">Planos exclusivos de upsell</p>
        <p className="mb-4 text-sm text-muted-foreground">
          Nunca aparecem em "Escolha seu plano" — só oferecidos aqui, via sequência.
        </p>
        <PlanEditorList
          plans={config.upsellPlans}
          onChange={(upsellPlans) => onChange({ ...config, upsellPlans })}
          max={10}
        />
      </div>
```

Também atualizar as duas chamadas de `<OfferSequenceEditor plans={config.plans} .../>` dentro de `UpsellTab.tsx` para `plans={[...config.plans, ...config.upsellPlans]}` (a lista de checkboxes de planos da sequência deve incluir os exclusivos).

- [ ] **Step 4: Typecheck + commit**

Run: `npx tsc --noEmit` → limpo.

```bash
git add src/components/funnels/shared/PlanEditorList.tsx src/components/funnels/tabs/PlansTab.tsx src/components/funnels/tabs/UpsellTab.tsx
git commit -m "feat(funnel): aba Upsell ganha secao de planos exclusivos (PlanEditorList extraido)"
```

---

# PHASE 2 — Downsell Geral com loop de repetição

### Task 5: Tipos + Zod pros campos de repetição

**Files:**
- Modify: `src/domain/funnel/config-types.ts`
- Modify: `src/domain/funnel/config-schema.ts`
- Modify: `src/domain/funnel/config-schema.test.ts`

**Interfaces:**
- Produces: `OfferSequenceConfig.repeatEveryHours: number | null`, `.repeatMaxTimes: number`.

- [ ] **Step 1: Adicionar ao tipo**

Em `src/domain/funnel/config-types.ts`, no `export type OfferSequenceConfig = {...}`, adicionar ao final (antes do `}`):

```ts
  repeatEveryHours: number | null;
  repeatMaxTimes: number;
```

- [ ] **Step 2: Escrever o teste (falha)**

```ts
// adicionar em src/domain/funnel/config-schema.test.ts
it('rejeita repeatEveryHours invalido (<=0) quando setado', () => {
  const cfg = defaultFunnelConfig();
  cfg.downsell.generalSequences = [{
    id: 's1', enabled: true, media: [], delayMinutes: 5, discountType: 'percentage', discountValue: 0,
    message: 'x', planIds: [], acceptButtonText: 'a', refuseButtonText: 'b', hideRefuseButton: false,
    delivery: null, repeatEveryHours: 0, repeatMaxTimes: 3,
  }];
  expect(FunnelConfigSchema.safeParse(cfg).success).toBe(false);
});
it('aceita repeatEveryHours null com repeatMaxTimes 0 (default, sem repeticao)', () => {
  const cfg = defaultFunnelConfig();
  cfg.downsell.generalSequences = [{
    id: 's1', enabled: true, media: [], delayMinutes: 5, discountType: 'percentage', discountValue: 0,
    message: 'x', planIds: [], acceptButtonText: 'a', refuseButtonText: 'b', hideRefuseButton: false,
    delivery: null, repeatEveryHours: null, repeatMaxTimes: 0,
  }];
  expect(FunnelConfigSchema.safeParse(cfg).success).toBe(true);
});
```

- [ ] **Step 2b: Rodar e ver falhar.** Run: `npx vitest run src/domain/funnel/config-schema.test.ts` → FAIL (campos não existem no schema, parse falha por shape estrito do Zod `z.object` rejeitando ou aceitando incorretamente sem os campos).

- [ ] **Step 3: Implementar no schema**

Em `src/domain/funnel/config-schema.ts`, no `OfferSequenceConfigSchema`, adicionar ao final do objeto (antes do `});`):

```ts
  repeatEveryHours: z.number().int().min(1).nullable(),
  repeatMaxTimes: z.number().int().min(0).max(20),
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/domain/funnel/config-schema.test.ts` → PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/funnel/config-types.ts src/domain/funnel/config-schema.ts src/domain/funnel/config-schema.test.ts
git commit -m "feat(funnel): campos repeatEveryHours/repeatMaxTimes em OfferSequenceConfig"
```

---

### Task 6: Runtime — loop de reagendamento do `downsell_general`

**Files:**
- Modify: `src/services/funnels/funnel-jobs.service.ts`
- Modify: `src/services/funnels/funnel-jobs.service.test.ts`

**Interfaces:**
- Consumes: `scheduleJob` (já existe no mesmo arquivo), `funnelSales` (de `@/db/schema`).
- Produces: comportamento — após enviar uma sequência `downsell_general` com `repeatEveryHours` setado, se `repeatCount < repeatMaxTimes` E o contato não tem venda paga neste funil, agenda um novo job `downsell_general` com `payload.repeatCount` incrementado.

- [ ] **Step 1: Escrever o teste (falha)**

```ts
// adicionar em src/services/funnels/funnel-jobs.service.test.ts (usar fixtures já existentes do arquivo: testDb, ensureMigrated, truncateAll, createUser, criarFunnel, atualizarConfig, telegramBots, telegramContacts, funnelBots, funnelJobs, encryptSecret, sharedMock/vi.mock de telegram)
it('downsell_general com repeatEveryHours reagenda se o contato ainda nao comprou', async () => {
  const cfg = defaultFunnelConfig();
  cfg.downsell.generalSequences = [{
    id: 'seq1', enabled: true, media: [], delayMinutes: 0, discountType: 'percentage', discountValue: 0,
    message: 'Volte!', planIds: [], acceptButtonText: 'Sim', refuseButtonText: 'Não', hideRefuseButton: false,
    delivery: null, repeatEveryHours: 6, repeatMaxTimes: 3,
  }];
  await atualizarConfig(testDb, userId, funnelId, cfg);

  await scheduleJob(testDb, {
    userId, funnelId, botId, contactId,
    kind: 'downsell_general',
    scheduledAt: new Date(Date.now() - 1000),
    payload: { sequenceId: 'seq1', repeatCount: 0 },
  });

  const { processed } = await processDueJobs(testDb);
  expect(processed).toBe(1);

  const pending = await testDb.select().from(funnelJobs)
    .where(and(eq(funnelJobs.contactId, contactId), eq(funnelJobs.kind, 'downsell_general'), eq(funnelJobs.status, 'pending')));
  expect(pending.length).toBe(1);
  expect((pending[0].payloadJson as { repeatCount?: number }).repeatCount).toBe(1);
});

it('downsell_general NAO reagenda se repeatCount ja atingiu repeatMaxTimes', async () => {
  const cfg = defaultFunnelConfig();
  cfg.downsell.generalSequences = [{
    id: 'seq1', enabled: true, media: [], delayMinutes: 0, discountType: 'percentage', discountValue: 0,
    message: 'Volte!', planIds: [], acceptButtonText: 'Sim', refuseButtonText: 'Não', hideRefuseButton: false,
    delivery: null, repeatEveryHours: 6, repeatMaxTimes: 2,
  }];
  await atualizarConfig(testDb, userId, funnelId, cfg);

  await scheduleJob(testDb, {
    userId, funnelId, botId, contactId,
    kind: 'downsell_general',
    scheduledAt: new Date(Date.now() - 1000),
    payload: { sequenceId: 'seq1', repeatCount: 2 },
  });

  await processDueJobs(testDb);

  const pending = await testDb.select().from(funnelJobs)
    .where(and(eq(funnelJobs.contactId, contactId), eq(funnelJobs.kind, 'downsell_general'), eq(funnelJobs.status, 'pending')));
  expect(pending.length).toBe(0);
});
```

> **Nota ao implementador:** confirme os imports já presentes no topo do arquivo de teste (`and`, `eq` de `drizzle-orm`; `funnelJobs` de `@/db/schema`; `defaultFunnelConfig` de `@/domain/funnel/config-schema`; `atualizarConfig` de `./funnel-config.service`) e adicione os que faltarem. Use os mesmos `userId`/`funnelId`/`botId`/`contactId` já criados no `beforeEach` do arquivo.

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-jobs.service.test.ts` → FAIL (job processado mas nenhum job novo agendado).

- [ ] **Step 3: Implementar o reagendamento**

Em `src/services/funnels/funnel-jobs.service.ts`, modificar `sendDownsellSequence` para aceitar o `variant` já existente e, **somente quando `variant === 'general'`**, após enviar a mensagem e logar `downsell.sent`, adicionar a lógica de reagendamento:

```ts
// dentro de sendDownsellSequence, após o await logEvent(...) de downsell.sent, ANTES do fechamento da função:
  if (variant === "general" && seq.repeatEveryHours != null) {
    const repeatCount = (job.payloadJson as { repeatCount?: number }).repeatCount ?? 0;
    if (repeatCount < seq.repeatMaxTimes) {
      const { funnelSales } = await import("@/db/schema");
      const paidSales = await db
        .select({ id: funnelSales.id })
        .from(funnelSales)
        .where(and(eq(funnelSales.funnelId, job.funnelId), eq(funnelSales.contactId, job.contactId), eq(funnelSales.status, "paid")))
        .limit(1);
      if (paidSales.length === 0) {
        await scheduleJob(db, {
          userId: job.userId,
          funnelId: job.funnelId,
          botId: job.botId,
          contactId: job.contactId,
          kind: "downsell_general",
          scheduledAt: new Date(Date.now() + seq.repeatEveryHours * 3600000),
          payload: { sequenceId: seq.id, repeatCount: repeatCount + 1 },
        });
      }
    }
  }
```

Adicionar `funnelSales` ao import do topo se preferir import estático em vez de dinâmico (ambos funcionam; siga o padrão dominante do arquivo — se outras funções no mesmo arquivo já fazem `import(...)` dinâmico de schema, mantenha consistência).

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-jobs.service.test.ts` → PASS.

- [ ] **Step 5: Rodar a suíte completa do módulo + commit**

Run: `npx vitest run src/services/funnels` → tudo verde, sem regressão.

```bash
git add src/services/funnels/funnel-jobs.service.ts src/services/funnels/funnel-jobs.service.test.ts
git commit -m "feat(funnel): loop de repeticao no downsell geral (repeatEveryHours/repeatMaxTimes)"
```

---

### Task 7: UI — campos de repetição no Downsell Geral

**Files:**
- Modify: `src/components/funnels/shared/OfferSequenceEditor.tsx`
- Modify: `src/components/funnels/tabs/DownsellTab.tsx`
- Modify: `src/components/funnels/tabs/UpsellTab.tsx` (apenas o default de `newOfferSequence()`)

**Interfaces:**
- Consumes: `OfferSequenceConfig.repeatEveryHours`/`.repeatMaxTimes` (Task 5).
- Produces: `OfferSequenceEditor` ganha prop opcional `showRepeat?: boolean` (default `false`).

- [ ] **Step 1: Atualizar `newOfferSequence()` em `UpsellTab.tsx`**

No retorno de `newOfferSequence()`, adicionar ao final do objeto:

```ts
    repeatEveryHours: null,
    repeatMaxTimes: 0,
```

- [ ] **Step 2: Adicionar prop e campos em `OfferSequenceEditor.tsx`**

Mudar a assinatura da função para aceitar `showRepeat`:

```tsx
export function OfferSequenceEditor({
  sequence,
  plans,
  onChange,
  onRemove,
  showRepeat = false,
}: {
  sequence: OfferSequenceConfig;
  plans: PlanConfig[];
  onChange: (patch: Partial<OfferSequenceConfig>) => void;
  onRemove: () => void;
  showRepeat?: boolean;
}) {
```

Adicionar, logo após o bloco do `Field label="Atraso (minutos)"`, condicionalmente:

```tsx
      {showRepeat && (
        <div className="grid grid-cols-2 gap-2">
          <Field label="Repetir a cada (horas)" htmlFor="">
            <Input
              type="number"
              placeholder="Deixe vazio p/ não repetir"
              value={s.repeatEveryHours == null ? "" : String(s.repeatEveryHours)}
              onChange={(e) => {
                const v = e.target.value.trim();
                onChange({ repeatEveryHours: v === "" ? null : Math.max(1, Number(v)) });
              }}
            />
          </Field>
          <Field label="Repetir até (vezes)" htmlFor="">
            <Input
              type="number"
              value={String(s.repeatMaxTimes)}
              onChange={(e) => onChange({ repeatMaxTimes: Math.max(0, Number(e.target.value)) })}
            />
          </Field>
        </div>
      )}
```

- [ ] **Step 3: Passar `showRepeat` em `DownsellTab.tsx`**

No `<OfferSequenceEditor ... />` dentro de `DownsellTab.tsx`, adicionar a prop:

```tsx
              showRepeat={subTab === "general"}
```

Também trocar `plans={config.plans}` por `plans={[...config.plans, ...config.upsellPlans]}` (mesma mudança da Task 4, agora no Downsell).

- [ ] **Step 4: Typecheck + commit**

Run: `npx tsc --noEmit` → limpo.

```bash
git add src/components/funnels/shared/OfferSequenceEditor.tsx src/components/funnels/tabs/DownsellTab.tsx src/components/funnels/tabs/UpsellTab.tsx
git commit -m "feat(funnel): UI de repeticao no Downsell Geral + planos exclusivos visiveis nas sequencias"
```

---

# PHASE 3 — Gestor de grupo com auto-kick

### Task 8: `TelegramClient.createInviteLink` + `.kickMember` (tipos + real + mock)

**Files:**
- Modify: `src/lib/telegram/types.ts`
- Modify: `src/lib/telegram/real.ts`
- Modify: `src/lib/telegram/real.test.ts`
- Modify: `src/lib/telegram/mock.ts`

**Interfaces:**
- Produces: `TelegramClient.createInviteLink(chatId, opts?): Promise<{inviteLink: string}>`, `.kickMember(chatId, telegramUserId): Promise<void>`.

- [ ] **Step 1: Adicionar à interface**

Em `src/lib/telegram/types.ts`, dentro de `export interface TelegramClient {...}`, adicionar ao final:

```ts
  createInviteLink(
    chatId: string,
    opts?: { memberLimit?: number; expireUnixSeconds?: number },
  ): Promise<{ inviteLink: string }>;
  kickMember(chatId: string, telegramUserId: string): Promise<void>;
```

- [ ] **Step 2: Escrever o teste (falha)**

Adicionar em `src/lib/telegram/real.test.ts`:

```ts
it('createInviteLink chama createChatInviteLink com member_limit e retorna o link', async () => {
  const spy = stubFetch({ invite_link: 'https://t.me/+abc123' });
  const tg = createRealTelegram('TOK');
  const r = await tg.createInviteLink('-100123', { memberLimit: 1 });
  expect(r.inviteLink).toBe('https://t.me/+abc123');
  const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
  expect(body).toEqual({ chat_id: '-100123', member_limit: 1 });
  expect((spy.mock.calls[0][0] as string)).toContain('createChatInviteLink');
});
it('kickMember bane e desbane o membro (kick sem ban permanente)', async () => {
  const spy = stubFetch(true);
  const tg = createRealTelegram('TOK');
  await tg.kickMember('-100123', '999');
  expect(spy).toHaveBeenCalledTimes(2);
  expect((spy.mock.calls[0][0] as string)).toContain('banChatMember');
  expect((spy.mock.calls[1][0] as string)).toContain('unbanChatMember');
  const banBody = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
  expect(banBody).toEqual({ chat_id: '-100123', user_id: '999' });
});
```

- [ ] **Step 3: Rodar e ver falhar.** Run: `npx vitest run src/lib/telegram/real.test.ts` → FAIL (`createInviteLink`/`kickMember` não existem no objeto retornado).

- [ ] **Step 4: Implementar em `real.ts`**

Dentro do objeto retornado por `createRealTelegram`, adicionar (após `answerCallbackQuery`):

```ts
    async createInviteLink(chatId, opts) {
      const r = await call<{ invite_link: string }>("createChatInviteLink", {
        chat_id: chatId,
        ...(opts?.memberLimit != null ? { member_limit: opts.memberLimit } : {}),
        ...(opts?.expireUnixSeconds != null ? { expire_date: opts.expireUnixSeconds } : {}),
      });
      return { inviteLink: r.invite_link };
    },
    async kickMember(chatId, telegramUserId) {
      await call("banChatMember", { chat_id: chatId, user_id: telegramUserId });
      await call("unbanChatMember", { chat_id: chatId, user_id: telegramUserId });
    },
```

- [ ] **Step 5: Rodar e ver passar.** Run: `npx vitest run src/lib/telegram/real.test.ts` → PASS.

- [ ] **Step 6: Implementar em `mock.ts`** (determinístico, registra chamadas)

```ts
// src/lib/telegram/mock.ts — substituir o retorno de createMockTelegram por:
export function createMockTelegram(): TelegramClient & {
  sent: SendMessageInput[];
  photos: SendPhotoInput[];
  inviteLinksCreated: { chatId: string; opts?: { memberLimit?: number; expireUnixSeconds?: number } }[];
  kicked: { chatId: string; telegramUserId: string }[];
} {
  const sent: SendMessageInput[] = [];
  const photos: SendPhotoInput[] = [];
  const inviteLinksCreated: { chatId: string; opts?: { memberLimit?: number; expireUnixSeconds?: number } }[] = [];
  const kicked: { chatId: string; telegramUserId: string }[] = [];
  let n = 0;
  return {
    sent,
    photos,
    inviteLinksCreated,
    kicked,
    async getMe() { return { id: 42, username: "mock_bot", firstName: "Mock" }; },
    async setWebhook() {},
    async sendMessage(i) { sent.push(i); return { messageId: ++n }; },
    async sendPhoto(i) { photos.push(i); return { messageId: ++n }; },
    async answerCallbackQuery() {},
    async createInviteLink(chatId, opts) {
      inviteLinksCreated.push({ chatId, opts });
      return { inviteLink: `https://t.me/+mock-${chatId}-${inviteLinksCreated.length}` };
    },
    async kickMember(chatId, telegramUserId) {
      kicked.push({ chatId, telegramUserId });
    },
  };
}
```

- [ ] **Step 7: Typecheck + commit**

Run: `npx tsc --noEmit` → limpo (confirma que nenhum outro arquivo que implementa `TelegramClient` ficou incompleto — só `real.ts` e `mock.ts` implementam a interface).

```bash
git add src/lib/telegram/types.ts src/lib/telegram/real.ts src/lib/telegram/real.test.ts src/lib/telegram/mock.ts
git commit -m "feat(telegram): createInviteLink e kickMember no TelegramClient (real + mock)"
```

---

### Task 9: Entrega de grupo/canal gera link de uso único

**Files:**
- Modify: `src/services/funnels/funnel-delivery.service.ts`
- Modify: `src/services/funnels/funnel-delivery.service.test.ts`

**Interfaces:**
- Consumes: `tg.createInviteLink` (Task 8).
- Produces: comportamento — `entregar()` com `delivery.type` grupo/canal e `delivery.chatId` setado gera um link novo de uso único; se a chamada falhar, cai no fallback estático sem lançar.

- [ ] **Step 1: Escrever o teste (falha)**

Adicionar em `src/services/funnels/funnel-delivery.service.test.ts`:

```ts
it('entrega de grupo gera link de convite de uso unico quando chatId esta setado', async () => {
  const tg = createMockTelegram();
  await entregar(tg, '5', { type: 'telegram_group', chatId: '-100999' }, {});
  expect(tg.inviteLinksCreated).toEqual([{ chatId: '-100999', opts: { memberLimit: 1 } }]);
  expect(tg.sent[0].text).toContain('https://t.me/+mock--100999-1');
});
it('cai no fallback estatico se createInviteLink falhar', async () => {
  const tg = createMockTelegram();
  tg.createInviteLink = async () => { throw new Error('sem permissao de admin'); };
  await entregar(tg, '5', { type: 'telegram_group', chatId: '-100999', inviteLink: 'https://t.me/+estatico' }, {});
  expect(tg.sent[0].text).toContain('https://t.me/+estatico');
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-delivery.service.test.ts` → FAIL (entrega ainda manda o `inviteLink`/`chatId` estático sempre, nunca chama `createInviteLink`).

- [ ] **Step 3: Implementar**

Em `src/services/funnels/funnel-delivery.service.ts`, substituir o case `telegram_group`/`telegram_channel`:

```ts
    case "telegram_group":
    case "telegram_channel": {
      let link = delivery.inviteLink ?? delivery.chatId ?? "";
      if (delivery.chatId) {
        try {
          const r = await tg.createInviteLink(delivery.chatId, { memberLimit: 1 });
          link = r.inviteLink;
        } catch (e) {
          console.error("[funnel-delivery] createInviteLink falhou (bot sem permissao de admin?)", e);
        }
      }
      await tg.sendMessage({ chatId, text: `Acesso liberado! Entre aqui:\n${link}` });
      return;
    }
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-delivery.service.test.ts` → PASS.

- [ ] **Step 5: Rodar a suíte completa do módulo + commit**

Run: `npx vitest run src/services/funnels` → tudo verde.

```bash
git add src/services/funnels/funnel-delivery.service.ts src/services/funnels/funnel-delivery.service.test.ts
git commit -m "feat(funnel): entrega de grupo/canal gera link de convite de uso unico"
```

---

### Task 10: `processarExpiracao` remove o membro de verdade (kick real)

**Files:**
- Modify: `src/services/funnels/funnel-subscription.service.ts`
- Modify: `src/services/funnels/funnel-subscription.service.test.ts`

**Interfaces:**
- Consumes: `tg.kickMember` (Task 8); `getBotDecryptedToken`/`telegramFor` (já importados no arquivo); `funnel.configJson.plans`.
- Produces: comportamento — quando `kickFromGroup` está habilitado E o plano da assinatura tem `delivery.type` grupo/canal com `chatId`, chama `kickMember` de verdade. Continua logando o evento. Falha de uma ação não impede as outras.

- [ ] **Step 1: Escrever o teste (falha)**

```ts
// adicionar em src/services/funnels/funnel-subscription.service.test.ts (usar fixtures já existentes do arquivo + vi.mock de telegram com sharedMock, no padrão dos testes de fulfillment)
it('processarExpiracao chama kickMember quando kickFromGroup habilitado e plano tem grupo configurado', async () => {
  const cfg = defaultFunnelConfig();
  cfg.plans = [{
    id: 'p1', name: 'VIP 7 dias', priceCents: 4990, duration: 'weekly', buttonColor: 'default',
    deliveryMode: 'custom', delivery: { type: 'telegram_group', chatId: '-100777' },
    customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' },
  }];
  cfg.subscription.expirationActions = { kickFromGroup: true, removeVipStatus: false, markAsNonVip: false };
  await atualizarConfig(testDb, userId, funnelId, cfg);

  const sub = await criarOuRenovar(testDb, { userId, funnelId, contactId, planId: 'p1', duration: 'weekly' });
  await processarExpiracao(testDb, sub!.id);

  expect(sharedMock.kicked).toEqual([{ chatId: '-100777', telegramUserId: contactTelegramUserId }]);
});
it('processarExpiracao nao quebra se kickMember falhar (best-effort)', async () => {
  const cfg = defaultFunnelConfig();
  cfg.plans = [{
    id: 'p1', name: 'VIP', priceCents: 4990, duration: 'weekly', buttonColor: 'default',
    deliveryMode: 'custom', delivery: { type: 'telegram_group', chatId: '-100777' },
    customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' },
  }];
  cfg.subscription.expirationActions = { kickFromGroup: true, removeVipStatus: false, markAsNonVip: false };
  await atualizarConfig(testDb, userId, funnelId, cfg);
  sharedMock.kickMember = async () => { throw new Error('sem permissao'); };

  const sub = await criarOuRenovar(testDb, { userId, funnelId, contactId, planId: 'p1', duration: 'weekly' });
  await expect(processarExpiracao(testDb, sub!.id)).resolves.not.toThrow();
});
```

> **Nota ao implementador:** confirme o nome exato da fixture de `telegramUserId` do contato criado no `beforeEach` (provavelmente `contactTelegramUserId` ou leia direto do objeto `contact` inserido) e o padrão de `vi.mock('@/lib/telegram/client', ...)` já usado no arquivo (`funnel-subscription.service.test.ts` provavelmente não tem isso ainda — adicionar o mock no topo do arquivo se ausente, no mesmo formato usado em `funnel-fulfillment.service.test.ts`).

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/services/funnels/funnel-subscription.service.test.ts` → FAIL (`kickMember` nunca chamado, só o `logEvent` best-effort).

- [ ] **Step 3: Implementar**

Em `src/services/funnels/funnel-subscription.service.ts`, dentro de `processarExpiracao`, substituir o loop `for (const action of enabledActions) {...}` por:

```ts
  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { telegramFor } = await import("@/lib/telegram/client");
  const plan = funnel?.configJson.plans.find((p) => p.id === subscription.planId);

  for (const action of enabledActions) {
    try {
      if (action === "kickFromGroup" && contact && plan?.delivery && (plan.delivery.type === "telegram_group" || plan.delivery.type === "telegram_channel") && plan.delivery.chatId) {
        const { token } = await getBotDecryptedToken(db, contact.botId);
        const tg = telegramFor(token);
        await tg.kickMember(plan.delivery.chatId, contact.telegramUserId);
      }
      // removeVipStatus/markAsNonVip: sem API de "status VIP" própria no Telegram — permanece best-effort/log.
    } catch (e) {
      console.error(`[funnel-subscription] acao de expiracao '${action}' falhou`, e);
    }
    await logEvent(db, {
      userId: subscription.userId,
      funnelId: subscription.funnelId,
      botId: contact?.botId ?? null,
      contactId: subscription.contactId,
      type: "subscription.expiration_action",
      payload: { action, subscriptionId: subscription.id },
    });
  }
```

Atualizar também o comentário da função (linhas 137-139 do arquivo original) removendo a frase "NÃO têm API de gerenciamento de grupo conectada" já que `kickFromGroup` agora chama de verdade.

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/services/funnels/funnel-subscription.service.test.ts` → PASS.

- [ ] **Step 5: Rodar a suíte completa do módulo + commit**

Run: `npx vitest run src/services/funnels` → tudo verde.

```bash
git add src/services/funnels/funnel-subscription.service.ts src/services/funnels/funnel-subscription.service.test.ts
git commit -m "feat(funnel): processarExpiracao remove membro do grupo de verdade (kickMember)"
```

---

### Task 11: UI — aviso de permissão no seletor de entrega

**Files:**
- Modify: `src/components/funnels/shared/DeliverySelector.tsx`

**Interfaces:** nenhuma nova — só markup.

- [ ] **Step 1: Implementar o aviso**

Em `src/components/funnels/shared/DeliverySelector.tsx`, adicionar o import `Info` de `lucide-react`, e logo após o bloco condicional `{(value.type === "telegram_group" || value.type === "telegram_channel") && (...)}` que já existe, adicionar dentro do mesmo bloco (ou imediatamente depois, ainda dentro da condição), um chip de aviso:

```tsx
import { Info } from "lucide-react";
// ...
      {(value.type === "telegram_group" || value.type === "telegram_channel") && (
        <>
          <Input
            placeholder="chat_id ou @username"
            value={value.chatId ?? ""}
            onChange={(e) => onChange({ ...value, chatId: e.target.value })}
          />
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed text-warning-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              O bot precisa ser administrador deste grupo/canal com permissão de remover membros e
              criar links de convite — sem isso, a entrega e a remoção automática falham
              silenciosamente (caem no link estático configurado, sem antifraude de uso único).
            </span>
          </div>
        </>
      )}
```

(Trocar o `<Input .../>` solto que já existia para esse tipo por esse bloco com `<>...</>` envolvendo o input + o novo chip de aviso, no lugar do `<Input>` antigo isolado.)

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit` → limpo.

```bash
git add src/components/funnels/shared/DeliverySelector.tsx
git commit -m "feat(funnel): aviso de permissao de admin no seletor de entrega de grupo/canal"
```

---

# PHASE 4 — Mídia avançada (vídeo, nota de voz, nota de vídeo, documento) + indicador "digitando..."

> **Contexto:** hoje TODO ponto que envia `MediaAsset[]` (boas-vindas, oferta de order bump, template de pagamento gerado/aprovado, sequências de upsell/downsell, entrega de produto) usa `tg.sendPhoto({photoUrl: m.url, ...})` incondicionalmente — ignora `m.type`. Configurar um vídeo ou áudio na UI hoje resulta numa chamada `sendPhoto` com uma URL de vídeo, que o Telegram rejeita ou exibe errado. Esta fase corrige isso com um helper único reaproveitado nos 8 pontos, e adiciona o indicador "digitando..." automaticamente em TODO envio (sem precisar tocar cada call site individualmente — ver Task 14).

### Task 12: `MediaAsset.type` ganha `voice` e `video_note`

**Files:**
- Modify: `src/domain/funnel/config-types.ts`
- Modify: `src/domain/funnel/config-schema.ts`
- Modify: `src/domain/funnel/config-schema.test.ts`

**Interfaces:**
- Produces: `MediaAsset.type: 'image' | 'video' | 'audio' | 'voice' | 'video_note' | 'document'`.

- [ ] **Step 1: Atualizar o tipo**

Em `src/domain/funnel/config-types.ts`, trocar:

```ts
export type MediaAsset = {
  id: string;
  type: 'image' | 'video' | 'audio' | 'document';
```

por:

```ts
export type MediaAsset = {
  id: string;
  type: 'image' | 'video' | 'audio' | 'voice' | 'video_note' | 'document';
```

- [ ] **Step 2: Escrever o teste (falha)**

```ts
// adicionar em src/domain/funnel/config-schema.test.ts
it('MediaAssetSchema aceita os 6 tipos de mídia', () => {
  const types = ['image', 'video', 'audio', 'voice', 'video_note', 'document'] as const;
  for (const type of types) {
    const r = MediaAssetSchema.safeParse({ id: 'm1', type, url: 'https://x.com/a' });
    expect(r.success).toBe(true);
  }
});
```

- [ ] **Step 3: Rodar e ver falhar.** Run: `npx vitest run src/domain/funnel/config-schema.test.ts` → FAIL (`voice`/`video_note` rejeitados pelo `z.enum` atual).

- [ ] **Step 4: Atualizar o Zod**

Em `src/domain/funnel/config-schema.ts`, trocar:

```ts
  type: z.enum(['image', 'video', 'audio', 'document']),
```

por:

```ts
  type: z.enum(['image', 'video', 'audio', 'voice', 'video_note', 'document']),
```

- [ ] **Step 5: Rodar e ver passar.** Run: `npx vitest run src/domain/funnel/config-schema.test.ts` → PASS.

- [ ] **Step 6: Commit**

```bash
git add src/domain/funnel/config-types.ts src/domain/funnel/config-schema.ts src/domain/funnel/config-schema.test.ts
git commit -m "feat(funnel): MediaAsset ganha tipos voice e video_note"
```

---

### Task 13: `TelegramClient` — métodos de envio por tipo de mídia + `sendChatAction`

**Files:**
- Modify: `src/lib/telegram/types.ts`
- Modify: `src/lib/telegram/real.ts`
- Modify: `src/lib/telegram/real.test.ts`
- Modify: `src/lib/telegram/mock.ts`

**Interfaces:**
- Produces: `TelegramClient.sendVideo/.sendAudio/.sendVoice/.sendVideoNote/.sendDocument(input): Promise<{messageId: number}>`; `.sendChatAction(chatId, action): Promise<void>`.

- [ ] **Step 1: Adicionar à interface**

Em `src/lib/telegram/types.ts`, adicionar os tipos de input (após `SendPhotoInput`):

```ts
export type SendVideoInput = { chatId: string; videoUrl: string; caption?: string; buttons?: { label: string; value: string }[] };
export type SendAudioInput = { chatId: string; audioUrl: string; caption?: string; buttons?: { label: string; value: string }[] };
export type SendVoiceInput = { chatId: string; voiceUrl: string; caption?: string };
export type SendVideoNoteInput = { chatId: string; videoNoteUrl: string };
export type SendDocumentInput = { chatId: string; documentUrl: string; caption?: string; buttons?: { label: string; value: string }[] };
export type ChatAction =
  | 'typing' | 'upload_photo' | 'record_video' | 'upload_video'
  | 'record_voice' | 'upload_voice' | 'upload_document' | 'upload_video_note';
```

E na `TelegramClient` (já modificada na Task 8 com `createInviteLink`/`kickMember`), adicionar:

```ts
  sendVideo(input: SendVideoInput): Promise<{ messageId: number }>;
  sendAudio(input: SendAudioInput): Promise<{ messageId: number }>;
  sendVoice(input: SendVoiceInput): Promise<{ messageId: number }>;
  sendVideoNote(input: SendVideoNoteInput): Promise<{ messageId: number }>;
  sendDocument(input: SendDocumentInput): Promise<{ messageId: number }>;
  sendChatAction(chatId: string, action: ChatAction): Promise<void>;
```

- [ ] **Step 2: Escrever o teste (falha)**

Adicionar em `src/lib/telegram/real.test.ts`:

```ts
it('sendVideo chama sendVideo da Bot API', async () => {
  const spy = stubFetch({ message_id: 1 });
  const tg = createRealTelegram('TOK');
  await tg.sendVideo({ chatId: '5', videoUrl: 'https://x.com/v.mp4', caption: 'oi' });
  expect((spy.mock.calls[0][0] as string)).toContain('/sendVideo');
  const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
  expect(body).toEqual({ chat_id: '5', video: 'https://x.com/v.mp4', caption: 'oi', reply_markup: undefined });
});
it('sendVoice chama sendVoice da Bot API', async () => {
  const spy = stubFetch({ message_id: 1 });
  const tg = createRealTelegram('TOK');
  await tg.sendVoice({ chatId: '5', voiceUrl: 'https://x.com/a.ogg' });
  expect((spy.mock.calls[0][0] as string)).toContain('/sendVoice');
});
it('sendVideoNote chama sendVideoNote da Bot API (sem caption)', async () => {
  const spy = stubFetch({ message_id: 1 });
  const tg = createRealTelegram('TOK');
  await tg.sendVideoNote({ chatId: '5', videoNoteUrl: 'https://x.com/n.mp4' });
  expect((spy.mock.calls[0][0] as string)).toContain('/sendVideoNote');
  const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
  expect(body).toEqual({ chat_id: '5', video_note: 'https://x.com/n.mp4' });
});
it('sendDocument chama sendDocument da Bot API', async () => {
  const spy = stubFetch({ message_id: 1 });
  const tg = createRealTelegram('TOK');
  await tg.sendDocument({ chatId: '5', documentUrl: 'https://x.com/d.pdf' });
  expect((spy.mock.calls[0][0] as string)).toContain('/sendDocument');
});
it('sendChatAction chama sendChatAction da Bot API', async () => {
  const spy = stubFetch(true);
  const tg = createRealTelegram('TOK');
  await tg.sendChatAction('5', 'typing');
  expect((spy.mock.calls[0][0] as string)).toContain('/sendChatAction');
  const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
  expect(body).toEqual({ chat_id: '5', action: 'typing' });
});
```

- [ ] **Step 3: Rodar e ver falhar.** Run: `npx vitest run src/lib/telegram/real.test.ts` → FAIL (métodos não existem).

- [ ] **Step 4: Implementar em `real.ts`**

Adicionar ao objeto retornado por `createRealTelegram` (após `sendPhoto`, reaproveitando a função `inlineKeyboard` já existente no arquivo):

```ts
    async sendVideo(i) {
      const r = await call<{ message_id: number }>("sendVideo", {
        chat_id: i.chatId, video: i.videoUrl, caption: i.caption, reply_markup: inlineKeyboard(i.buttons),
      });
      return { messageId: r.message_id };
    },
    async sendAudio(i) {
      const r = await call<{ message_id: number }>("sendAudio", {
        chat_id: i.chatId, audio: i.audioUrl, caption: i.caption, reply_markup: inlineKeyboard(i.buttons),
      });
      return { messageId: r.message_id };
    },
    async sendVoice(i) {
      const r = await call<{ message_id: number }>("sendVoice", {
        chat_id: i.chatId, voice: i.voiceUrl, caption: i.caption,
      });
      return { messageId: r.message_id };
    },
    async sendVideoNote(i) {
      const r = await call<{ message_id: number }>("sendVideoNote", {
        chat_id: i.chatId, video_note: i.videoNoteUrl,
      });
      return { messageId: r.message_id };
    },
    async sendDocument(i) {
      const r = await call<{ message_id: number }>("sendDocument", {
        chat_id: i.chatId, document: i.documentUrl, caption: i.caption, reply_markup: inlineKeyboard(i.buttons),
      });
      return { messageId: r.message_id };
    },
    async sendChatAction(chatId, action) {
      await call("sendChatAction", { chat_id: chatId, action });
    },
```

- [ ] **Step 5: Rodar e ver passar.** Run: `npx vitest run src/lib/telegram/real.test.ts` → PASS.

- [ ] **Step 6: Implementar em `mock.ts`**

Substituir o retorno de `createMockTelegram` (já modificado na Task 8 com `inviteLinksCreated`/`kicked`) acrescentando:

```ts
export function createMockTelegram(): TelegramClient & {
  sent: SendMessageInput[];
  photos: SendPhotoInput[];
  videos: SendVideoInput[];
  audios: SendAudioInput[];
  voices: SendVoiceInput[];
  videoNotes: SendVideoNoteInput[];
  documents: SendDocumentInput[];
  chatActions: { chatId: string; action: ChatAction }[];
  inviteLinksCreated: { chatId: string; opts?: { memberLimit?: number; expireUnixSeconds?: number } }[];
  kicked: { chatId: string; telegramUserId: string }[];
} {
  const sent: SendMessageInput[] = [];
  const photos: SendPhotoInput[] = [];
  const videos: SendVideoInput[] = [];
  const audios: SendAudioInput[] = [];
  const voices: SendVoiceInput[] = [];
  const videoNotes: SendVideoNoteInput[] = [];
  const documents: SendDocumentInput[] = [];
  const chatActions: { chatId: string; action: ChatAction }[] = [];
  const inviteLinksCreated: { chatId: string; opts?: { memberLimit?: number; expireUnixSeconds?: number } }[] = [];
  const kicked: { chatId: string; telegramUserId: string }[] = [];
  let n = 0;
  return {
    sent, photos, videos, audios, voices, videoNotes, documents, chatActions, inviteLinksCreated, kicked,
    async getMe() { return { id: 42, username: "mock_bot", firstName: "Mock" }; },
    async setWebhook() {},
    async sendMessage(i) { sent.push(i); return { messageId: ++n }; },
    async sendPhoto(i) { photos.push(i); return { messageId: ++n }; },
    async sendVideo(i) { videos.push(i); return { messageId: ++n }; },
    async sendAudio(i) { audios.push(i); return { messageId: ++n }; },
    async sendVoice(i) { voices.push(i); return { messageId: ++n }; },
    async sendVideoNote(i) { videoNotes.push(i); return { messageId: ++n }; },
    async sendDocument(i) { documents.push(i); return { messageId: ++n }; },
    async sendChatAction(chatId, action) { chatActions.push({ chatId, action }); },
    async answerCallbackQuery() {},
    async createInviteLink(chatId, opts) {
      inviteLinksCreated.push({ chatId, opts });
      return { inviteLink: `https://t.me/+mock-${chatId}-${inviteLinksCreated.length}` };
    },
    async kickMember(chatId, telegramUserId) { kicked.push({ chatId, telegramUserId }); },
  };
}
```

Atualizar o import do topo de `mock.ts` pra incluir os novos tipos: `SendVideoInput, SendAudioInput, SendVoiceInput, SendVideoNoteInput, SendDocumentInput, ChatAction`.

- [ ] **Step 7: Typecheck + commit**

Run: `npx tsc --noEmit` → limpo.

```bash
git add src/lib/telegram/types.ts src/lib/telegram/real.ts src/lib/telegram/real.test.ts src/lib/telegram/mock.ts
git commit -m "feat(telegram): sendVideo/sendAudio/sendVoice/sendVideoNote/sendDocument/sendChatAction"
```

---

### Task 14: Indicador "digitando..." automático (decorator em `telegramFor`)

**Files:**
- Create: `src/lib/telegram/typing-decorator.ts`
- Create: `src/lib/telegram/typing-decorator.test.ts`
- Modify: `src/lib/telegram/client.ts`

**Interfaces:**
- Consumes: `TelegramClient` (Task 13).
- Produces: `withTypingIndicator(tg: TelegramClient): TelegramClient` — todo `send*` dispara o `sendChatAction` correspondente ANTES de enviar, automaticamente. `telegramFor()` passa a retornar sempre o cliente decorado — nenhum dos ~15 call sites que já existem em `funnel-runtime.service.ts`/`funnel-jobs.service.ts`/etc precisa mudar.

- [ ] **Step 1: Escrever o teste (falha)**

```ts
// src/lib/telegram/typing-decorator.test.ts
import { describe, it, expect } from 'vitest';
import { createMockTelegram } from './mock';
import { withTypingIndicator } from './typing-decorator';

describe('withTypingIndicator', () => {
  it('dispara sendChatAction "typing" antes de sendMessage', async () => {
    const inner = createMockTelegram();
    const tg = withTypingIndicator(inner);
    await tg.sendMessage({ chatId: '5', text: 'oi' });
    expect(inner.chatActions).toEqual([{ chatId: '5', action: 'typing' }]);
    expect(inner.sent).toEqual([{ chatId: '5', text: 'oi' }]);
  });
  it('dispara "upload_photo" antes de sendPhoto e "upload_video_note" antes de sendVideoNote', async () => {
    const inner = createMockTelegram();
    const tg = withTypingIndicator(inner);
    await tg.sendPhoto({ chatId: '5', photoUrl: 'https://x.com/a.jpg' });
    await tg.sendVideoNote({ chatId: '5', videoNoteUrl: 'https://x.com/v.mp4' });
    expect(inner.chatActions).toEqual([
      { chatId: '5', action: 'upload_photo' },
      { chatId: '5', action: 'upload_video_note' },
    ]);
  });
  it('nao quebra o envio se sendChatAction falhar (best-effort)', async () => {
    const inner = createMockTelegram();
    inner.sendChatAction = async () => { throw new Error('rate limit'); };
    const tg = withTypingIndicator(inner);
    await expect(tg.sendMessage({ chatId: '5', text: 'oi' })).resolves.toEqual({ messageId: 1 });
  });
  it('preserva propriedades extras do cliente original (arrays de teste)', async () => {
    const inner = createMockTelegram();
    const tg = withTypingIndicator(inner) as typeof inner;
    await tg.sendMessage({ chatId: '5', text: 'oi' });
    expect(tg.sent.length).toBe(1);
  });
  it('nao decora metodos sem chat action equivalente (answerCallbackQuery, kickMember)', async () => {
    const inner = createMockTelegram();
    const tg = withTypingIndicator(inner);
    await tg.answerCallbackQuery('q1');
    await tg.kickMember('-100', '1');
    expect(inner.chatActions).toEqual([]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/lib/telegram/typing-decorator.test.ts` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar**

```ts
// src/lib/telegram/typing-decorator.ts
import type {
  TelegramClient, ChatAction, SendMessageInput, SendPhotoInput, SendVideoInput,
  SendAudioInput, SendVoiceInput, SendVideoNoteInput, SendDocumentInput,
} from './types';

async function notify(tg: TelegramClient, chatId: string, action: ChatAction): Promise<void> {
  try {
    await tg.sendChatAction(chatId, action);
  } catch {
    // best-effort — nunca bloqueia o envio real por causa do indicador de digitando
  }
}

/**
 * Decora um TelegramClient pra disparar `sendChatAction` (digitando/enviando foto/etc)
 * automaticamente antes de cada envio. Aplicado uma única vez em `telegramFor()` —
 * nenhum call site de envio precisa mudar.
 */
export function withTypingIndicator(tg: TelegramClient): TelegramClient {
  return {
    ...tg,
    async sendMessage(i: SendMessageInput) {
      await notify(tg, i.chatId, 'typing');
      return tg.sendMessage(i);
    },
    async sendPhoto(i: SendPhotoInput) {
      await notify(tg, i.chatId, 'upload_photo');
      return tg.sendPhoto(i);
    },
    async sendVideo(i: SendVideoInput) {
      await notify(tg, i.chatId, 'upload_video');
      return tg.sendVideo(i);
    },
    async sendAudio(i: SendAudioInput) {
      await notify(tg, i.chatId, 'upload_voice');
      return tg.sendAudio(i);
    },
    async sendVoice(i: SendVoiceInput) {
      await notify(tg, i.chatId, 'record_voice');
      return tg.sendVoice(i);
    },
    async sendVideoNote(i: SendVideoNoteInput) {
      await notify(tg, i.chatId, 'upload_video_note');
      return tg.sendVideoNote(i);
    },
    async sendDocument(i: SendDocumentInput) {
      await notify(tg, i.chatId, 'upload_document');
      return tg.sendDocument(i);
    },
  };
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/lib/telegram/typing-decorator.test.ts` → PASS (5 testes).

- [ ] **Step 5: Aplicar em `telegramFor()`**

Em `src/lib/telegram/client.ts`:

```ts
import type { TelegramClient } from "./types";
import { createRealTelegram } from "./real";
import { createMockTelegram } from "./mock";
import { withTypingIndicator } from "./typing-decorator";

/** Factory por token. TELEGRAM_FAKE=1 força o mock (dev/preview sem bot real). */
export function telegramFor(token: string): TelegramClient {
  const tg = process.env.TELEGRAM_FAKE === "1" ? createMockTelegram() : createRealTelegram(token);
  return withTypingIndicator(tg);
}
```

> **Nota:** isso NÃO afeta os testes existentes que fazem `vi.mock('@/lib/telegram/client', () => ({ telegramFor: () => sharedMock }))` — esses substituem `telegramFor` inteiro e nunca passam pelo decorator, continuam vendo `sharedMock.sent`/`.photos` direto, sem chat actions. O decorator só atua quando `telegramFor` real é chamado (produção e testes que não mockam o módulo `client.ts`).

- [ ] **Step 6: Rodar a suíte completa do módulo telegram + funil**

Run: `npx vitest run src/lib/telegram src/services/funnels` → tudo verde, sem regressão (os testes de funil que mockam `telegramFor` continuam intactos).

- [ ] **Step 7: Commit**

```bash
git add src/lib/telegram/typing-decorator.ts src/lib/telegram/typing-decorator.test.ts src/lib/telegram/client.ts
git commit -m "feat(telegram): indicador 'digitando...' automatico antes de qualquer envio"
```

---

### Task 15: `sendMediaAssets()` — helper único, substitui as 8 chamadas duplicadas de `sendPhoto`

**Files:**
- Create: `src/lib/telegram/send-media.ts`
- Create: `src/lib/telegram/send-media.test.ts`
- Modify: `src/services/funnels/funnel-runtime.service.ts` (3 pontos)
- Modify: `src/services/funnels/funnel-jobs.service.ts` (2 pontos)
- Modify: `src/services/funnels/funnel-fulfillment.service.ts` (1 ponto)
- Modify: `src/services/funnels/funnel-delivery.service.ts` (1 ponto, dentro do case `"media"`)

**Interfaces:**
- Consumes: `TelegramClient` (Task 13), `MediaAsset` (Task 12).
- Produces: `sendMediaAssets(tg: TelegramClient, chatId: string, media: MediaAsset[]): Promise<void>` — itera a lista, despacha pro método certo do `TelegramClient` por `m.type`.

- [ ] **Step 1: Escrever o teste (falha)**

```ts
// src/lib/telegram/send-media.test.ts
import { describe, it, expect } from 'vitest';
import { createMockTelegram } from './mock';
import { sendMediaAssets } from './send-media';
import type { MediaAsset } from '@/domain/funnel/config-types';

function asset(type: MediaAsset['type'], url = 'https://x.com/a'): MediaAsset {
  return { id: 'm1', type, url, caption: 'legenda' };
}

describe('sendMediaAssets', () => {
  it('despacha image -> sendPhoto', async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, '5', [asset('image')]);
    expect(tg.photos).toEqual([{ chatId: '5', photoUrl: 'https://x.com/a', caption: 'legenda' }]);
  });
  it('despacha video -> sendVideo', async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, '5', [asset('video')]);
    expect(tg.videos).toEqual([{ chatId: '5', videoUrl: 'https://x.com/a', caption: 'legenda' }]);
  });
  it('despacha audio -> sendAudio', async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, '5', [asset('audio')]);
    expect(tg.audios).toEqual([{ chatId: '5', audioUrl: 'https://x.com/a', caption: 'legenda' }]);
  });
  it('despacha voice -> sendVoice', async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, '5', [asset('voice')]);
    expect(tg.voices).toEqual([{ chatId: '5', voiceUrl: 'https://x.com/a', caption: 'legenda' }]);
  });
  it('despacha video_note -> sendVideoNote (sem caption, API nao suporta)', async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, '5', [asset('video_note')]);
    expect(tg.videoNotes).toEqual([{ chatId: '5', videoNoteUrl: 'https://x.com/a' }]);
  });
  it('despacha document -> sendDocument', async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, '5', [asset('document')]);
    expect(tg.documents).toEqual([{ chatId: '5', documentUrl: 'https://x.com/a', caption: 'legenda' }]);
  });
  it('ignora itens sem url', async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, '5', [{ id: 'm1', type: 'image', url: '' }]);
    expect(tg.photos).toEqual([]);
  });
  it('envia múltiplos itens em ordem', async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, '5', [asset('image', 'https://x.com/1'), asset('video', 'https://x.com/2')]);
    expect(tg.photos.length).toBe(1);
    expect(tg.videos.length).toBe(1);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Run: `npx vitest run src/lib/telegram/send-media.test.ts` → FAIL (módulo inexistente).

- [ ] **Step 3: Implementar**

```ts
// src/lib/telegram/send-media.ts
import type { TelegramClient } from './types';
import type { MediaAsset } from '@/domain/funnel/config-types';

/**
 * Envia uma lista de MediaAsset despachando pro método certo do TelegramClient por `type`.
 * Único ponto de envio de mídia do funil — reaproveitado em boas-vindas, order bump,
 * templates de pagamento, sequências de upsell/downsell e entrega de produto.
 */
export async function sendMediaAssets(tg: TelegramClient, chatId: string, media: MediaAsset[]): Promise<void> {
  for (const m of media) {
    if (!m.url) continue;
    const caption = m.caption ?? undefined;
    switch (m.type) {
      case 'image':
        await tg.sendPhoto({ chatId, photoUrl: m.url, caption });
        break;
      case 'video':
        await tg.sendVideo({ chatId, videoUrl: m.url, caption });
        break;
      case 'audio':
        await tg.sendAudio({ chatId, audioUrl: m.url, caption });
        break;
      case 'voice':
        await tg.sendVoice({ chatId, voiceUrl: m.url, caption });
        break;
      case 'video_note':
        await tg.sendVideoNote({ chatId, videoNoteUrl: m.url });
        break;
      case 'document':
        await tg.sendDocument({ chatId, documentUrl: m.url, caption });
        break;
    }
  }
}
```

- [ ] **Step 4: Rodar e ver passar.** Run: `npx vitest run src/lib/telegram/send-media.test.ts` → PASS (8 testes).

- [ ] **Step 5: Substituir as 8 chamadas duplicadas**

Em cada um dos arquivos abaixo, trocar o padrão `for (const m of X.media) { if (m.url) await tg.sendPhoto({...}); }` por uma única linha `await sendMediaAssets(tg, chatId, X.media);` e adicionar o import `import { sendMediaAssets } from "@/lib/telegram/send-media";` no topo:

1. **`src/services/funnels/funnel-runtime.service.ts`** — 3 pontos: bloco `/start` (`w.media`), bloco de oferta de order bump (`bump.media`), função `sendPaymentGenerated` (`tpl.media`).
2. **`src/services/funnels/funnel-jobs.service.ts`** — 2 pontos: `sendUpsellSequence` (`seq.media`), `sendDownsellSequence` (`seq.media`).
3. **`src/services/funnels/funnel-fulfillment.service.ts`** — 1 ponto: mensagem de pagamento aprovado (`approved.media`).
4. **`src/services/funnels/funnel-delivery.service.ts`** — 1 ponto: dentro do `case "media":` de `entregar()` (`delivery.media ?? []`).

Exemplo concreto (bloco `/start` em `funnel-runtime.service.ts`):

```ts
// antes:
    for (const m of w.media) {
      if (m.url) await tg.sendPhoto({ chatId: ev.chatId, photoUrl: m.url, caption: m.caption ?? undefined });
    }
// depois:
    await sendMediaAssets(tg, ev.chatId, w.media);
```

- [ ] **Step 6: Rodar a suíte completa do módulo + commit**

Run: `npx vitest run src/lib/telegram src/services/funnels` → tudo verde, sem regressão (os testes existentes que verificavam `tg.photos`/`sharedMock.photos` continuam passando, já que `image` ainda despacha pra `sendPhoto`).

```bash
git add src/lib/telegram/send-media.ts src/lib/telegram/send-media.test.ts src/services/funnels/funnel-runtime.service.ts src/services/funnels/funnel-jobs.service.ts src/services/funnels/funnel-fulfillment.service.ts src/services/funnels/funnel-delivery.service.ts
git commit -m "fix(funnel): video/audio/nota de voz/nota de video/documento enviados corretamente (antes tudo ia como foto)"
```

---

### Task 16: UI — seletor de tipo de mídia no `MediaUploader`

**Files:**
- Modify: `src/components/funnels/shared/MediaUploader.tsx`

**Interfaces:** nenhuma nova — só markup; mantém a mesma prop API (`value`, `onChange`, `max`).

- [ ] **Step 1: Implementar o seletor**

```tsx
// src/components/funnels/shared/MediaUploader.tsx
import { nanoid } from "nanoid";
import type { MediaAsset } from "@/domain/funnel/config-types";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const TYPE_LABELS: Record<MediaAsset["type"], string> = {
  image: "Imagem",
  video: "Vídeo",
  audio: "Áudio (arquivo)",
  voice: "Nota de voz",
  video_note: "Nota de vídeo (redondo)",
  document: "Documento",
};
const TYPES = Object.keys(TYPE_LABELS) as MediaAsset["type"][];

export function MediaUploader({
  value,
  onChange,
  max = 3,
}: {
  value: MediaAsset[];
  onChange: (m: MediaAsset[]) => void;
  max?: number;
}) {
  return (
    <div className="space-y-2">
      {value.map((m, i) => (
        <div key={m.id} className="flex gap-2">
          <select
            className="h-10 w-36 shrink-0 rounded-lg border border-border bg-background px-2 text-sm"
            value={m.type}
            onChange={(e) =>
              onChange(value.map((x, j) => (j === i ? { ...x, type: e.target.value as MediaAsset["type"] } : x)))
            }
          >
            {TYPES.map((t) => (
              <option key={t} value={t}>{TYPE_LABELS[t]}</option>
            ))}
          </select>
          <Input
            value={m.url}
            placeholder="URL da mídia"
            onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
          />
          <Button variant="ghost" size="sm" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            Remover
          </Button>
        </div>
      ))}
      {value.length < max && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...value, { id: nanoid(8), type: "image", url: "" }])}
        >
          + Mídia
        </Button>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Typecheck + commit**

Run: `npx tsc --noEmit` → limpo.

```bash
git add src/components/funnels/shared/MediaUploader.tsx
git commit -m "feat(funnel): seletor de tipo de midia (imagem/video/audio/nota de voz/nota de video/documento)"
```

---

# PHASE 5 — Verificação final

### Task 17: Suite completa + typecheck + build + deploy

**Files:** nenhum arquivo novo — só verificação.

- [ ] **Step 1: Suite completa do módulo funil**

Run: `npx vitest run src/services/funnels src/domain/funnel src/lib/telegram`
Expected: todos os testes passam (os ~86 já existentes + os novos das Tasks 2, 3, 5, 6, 8, 9, 10, 12, 13, 14, 15).

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: limpo.

- [ ] **Step 3: Lint**

Run nos arquivos tocados nas 16 tasks: `npx eslint --fix src/domain/funnel/*.ts src/lib/telegram/*.ts src/services/funnels/funnel-runtime.service.ts src/services/funnels/funnel-jobs.service.ts src/services/funnels/funnel-delivery.service.ts src/services/funnels/funnel-subscription.service.ts src/services/funnels/funnel-fulfillment.service.ts src/components/funnels/shared/*.tsx src/components/funnels/tabs/PlansTab.tsx src/components/funnels/tabs/UpsellTab.tsx src/components/funnels/tabs/DownsellTab.tsx`
Re-rodar Step 1 e Step 2 após o lint pra confirmar que a reformatação não quebrou nada.

- [ ] **Step 4: Build de produção**

Run: `npx vite build` (background, ~70s, pode matar o processo depois — o objetivo é só confirmar 0 erros de build).
Expected: build conclui sem erro específico do módulo funil (ignorar warnings pré-existentes de "use client" de libs de terceiros).

- [ ] **Step 5: Suite completa do repositório**

Run: `npx vitest run`
Expected: sem regressão (atenção ao flake pré-existente e já documentado de `src/services/admin/metrics.test.ts`, que falha sob paralelismo mas passa isolado — não é desta feature).

- [ ] **Step 6: Commit final + deploy**

```bash
git add -A
git commit -m "test(funnel): verificacao final - planos upsell, loop de downsell, gestor de grupo" --allow-empty
```

Deploy: `npx vercel --prod --yes` (produção já está rodando este projeto; sem migration nova, então não há passo de `db:migrate` nesta feature).

---

## Self-Review (executada pelo autor do plano)

**1. Cobertura do spec:** Planos upsell exclusivos (spec §1) → Tasks 1-4. Loop de downsell (spec §2) → Tasks 5-7. Gestor de grupo (spec §3) → Tasks 8-11. Mídia avançada + "digitando..." (pedido adicional, não estava no spec original mas toca os mesmos arquivos) → Tasks 12-16. Verificação final → Task 17. Todos os itens de teste listados na seção "Testes" do spec têm uma task correspondente.

**2. Placeholders:** nenhum "TBD"/"TODO" — toda task tem código completo ou instrução cirúrgica de qual linha trocar por qual linha (Task 3, Task 6, Task 15), já que são edições pontuais em arquivos grandes existentes em vez de arquivos novos.

**3. Consistência de tipos:** `findPlanById(cfg, id)` (Task 2) usado de forma idêntica nos 4 pontos da Task 3. `OfferSequenceConfig.repeatEveryHours/.repeatMaxTimes` (Task 5) consumidos exatamente com esses nomes na Task 6 (runtime) e Task 7 (UI). `TelegramClient.createInviteLink/.kickMember` (Task 8) com a mesma assinatura usada nas Tasks 9 e 10. `upsellPlans` (Task 1) consumido com esse nome exato em Task 3 (runtime), Task 4 (UI) e Task 7 (lista combinada nas sequências). `MediaAsset.type` (Task 12) com os 6 valores usados de forma idêntica em `sendMediaAssets` (Task 15) e no seletor da Task 16. `withTypingIndicator` (Task 14) aplicado uma única vez em `telegramFor` — nenhuma task posterior precisa re-decorar nada.

**Risco mitigado:** loop de downsell que poderia spammar quem já comprou — fechado com a reconfirmação de venda paga ANTES de reagendar (Task 6, não só no momento do agendamento inicial). Falha de permissão do bot (grupo) — sempre best-effort com try/catch e fallback gracioso (Tasks 9, 10), nunca propaga erro pro webhook/cron. Indicador de digitando que poderia quebrar um envio real se a Bot API rejeitar `sendChatAction` (chat bloqueado, etc) — `notify()` na Task 14 engole o erro e nunca impede o envio real. Decorator que poderia esconder os arrays de rastreamento (`sent`/`photos`/etc) dos testes existentes — `withTypingIndicator` faz spread do cliente original antes de sobrescrever só os métodos `send*`, preservando as propriedades extras por referência (testado explicitamente na Task 14, Step 1, 4º caso).

**Ordem de execução:** Tasks 1-11 (Fases 1-3) não dependem de 12-16 (Fase 4) nem vice-versa — só compartilham arquivos em alguns pontos (`funnel-runtime.service.ts`, `funnel-jobs.service.ts`). Recomendado executar em ordem (1→17) pra evitar conflito de merge entre subagentes editando o mesmo arquivo em paralelo, mesmo que as fases sejam logicamente independentes.

---

## Execution Handoff

Plano completo e salvo em `docs/superpowers/plans/2026-06-24-funnel-upsell-recovery-group.md`. Execução por **Subagent-Driven Development** (um subagente por task + revisão entre tasks), deploy ao final de cada fase concluída.
