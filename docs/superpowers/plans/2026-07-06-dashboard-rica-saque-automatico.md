# Dashboard Rica — Widget de Saque Automático + Sacar Agora Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adicionar à home (`/app`, `src/routes/app.index.tsx`) um widget de status do saque automático e um botão "Sacar agora" (5º quick action) que dispara uma transferência PIX imediata usando a configuração salva de saque automático, sem exigir que o usuário redigite chave PIX/destinatário.

**Architecture:** Backend: `getDashboardFn` (`src/lib/api/dashboard.functions.ts`) passa a incluir um campo `autoWithdraw` no payload, montado por um adapter puro novo (`src/adapters/auto-withdraw.ts`) a partir do que `getAutoWithdrawal` (`src/services/auto-withdrawal.ts`, já existe) retorna. Frontend: um componente novo `AutoWithdrawWidget` renderiza 3 estados (sem config / ativo / inativo) e um novo modal `SacarAgoraModal` (colocado em `src/components/app/TransferModals.tsx`, junto dos outros modais de transferência, reaproveitando os componentes internos `Modal`/`ModalHeader`/`SecurityKeypad` e o server function `criarEnvioFn` já existente). Nenhum endpoint novo de backend, nenhuma mudança de schema.

**Tech Stack:** React (TanStack Start), TanStack Router file-based routes, Tailwind (tokens semânticos `bg-card`/`text-foreground`/`border-border`), lucide-react, Vitest + Testing Library (jsdom) para componentes, Vitest + Postgres de teste (`src/test/db.ts`) para services/adapters.

## Global Constraints

- **Fora de escopo (já entregue por outro plano):** a spec original (`docs/superpowers/specs/2026-06-23-dashboard-rico-design.md`) previa migrar o gráfico de recebimentos pra recharts e mostrar o saldo por carteira — isso já foi feito pelo Plano 5 (`docs/superpowers/plans/2026-07-02-plano5-redesign-dashboard.md`, completo): `app.index.tsx` já usa `TrendChart` (recharts) e já mostra `saldoPorCarteira` no hero. Este plano cobre só a parte que falta: widget de status do saque automático + botão "Sacar agora". Não re-implementar o gráfico nem o bloco de carteiras.
- Zero endpoint novo de backend e zero mudança de schema — usa exclusivamente `getAutoWithdrawal`/`saveAutoWithdrawal` (`src/services/auto-withdrawal.ts`) e `criarEnvioFn` (`src/lib/api/envio.functions.ts`) já existentes.
- Todo componente novo usa tokens semânticos de tema (`bg-card`, `text-foreground`, `border-border`, `text-muted-foreground`, `bg-lp-orange`, `bg-gradient-brand`) — nunca cor hexadecimal fixa — pra funcionar em light/dark sem alteração.
- Mobile-first: validar em viewport 390px antes de desktop (mesma exigência do Plano 5, `docs/superpowers/plans/2026-07-02-plano5-redesign-dashboard.md`).
- O campo `wallet` de `criarEnvioFn` usa os valores internos `'onlyup' | 'ggpix'` (nomes de arquitetura interna) — isso é diferente do campo `wallet` da API pública v2, que agora usa `'principal' | 'secundaria'` (ver commit de correção do vazamento de nome de provedor). Não confundir os dois: o formulário interno do app continua usando `'onlyup'` como default, igual ao `SendModal` já existente.
- Testes de service/adapter usam Postgres de teste real (`ensureMigrated`/`truncateAll`/`testDb` de `src/test/db.ts` + `createUser` de `src/test/factories.ts`) — mesmo padrão de `src/lib/api/dashboard.functions.test.ts`. Testes de componente React usam `@vitest-environment jsdom` + `@testing-library/react` — mesmo padrão de `src/components/ui/stat-card.test.tsx`.
- `getDashboardFn` é uma TanStack Start server function — não é chamável diretamente em teste Node sem a transformação babel do framework (ver comentário em `src/lib/api/envio.functions.test.ts:15-19`). Por isso a lógica nova fica num adapter puro testável isoladamente; o teste do `dashboard.functions.ts` em si continua cobrindo só os services que ele orquestra (mesmo padrão do arquivo hoje).

---

## Fase 0 — Backend: expor `autoWithdraw` no payload da dashboard

### Task 1: Adapter `toAutoWithdrawView` + wiring em `getDashboardFn`

**Files:**
- Create: `src/adapters/auto-withdraw.ts`
- Test: `src/adapters/auto-withdraw.test.ts`
- Modify: `src/lib/api/dashboard.functions.ts`

**Interfaces:**
- Produces: `export interface AutoWithdrawView { enabled: boolean; thresholdReais: number; pixKey: string; pixKeyType: string; recipientName: string; recipientDocument: string | null; lastRunAt: string | null }` e `export function toAutoWithdrawView(cfg: AutoWithdrawalConfig | null): AutoWithdrawView | null` — usados pelas Tasks 2, 3 e 4.
- Consumes: `AutoWithdrawalConfig` (tipo já exportado por `src/db/schema/auto-withdrawal.ts`), `centsToReais` de `src/adapters/money.ts`.

- [ ] **Step 1: Escrever o teste do adapter (ainda falhando — módulo não existe)**

Criar `src/adapters/auto-withdraw.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { toAutoWithdrawView } from './auto-withdraw';
import type { AutoWithdrawalConfig } from '@/db/schema/auto-withdrawal';

function makeCfg(overrides: Partial<AutoWithdrawalConfig> = {}): AutoWithdrawalConfig {
  return {
    userId: 'user-1',
    enabled: true,
    thresholdCents: 10000,
    pixKey: 'joao@email.com',
    pixKeyType: 'email',
    recipientName: 'João Silva',
    recipientDocument: null,
    lastRunAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('toAutoWithdrawView', () => {
  it('retorna null quando não há config', () => {
    expect(toAutoWithdrawView(null)).toBeNull();
  });

  it('converte thresholdCents para reais e mantém os demais campos', () => {
    const view = toAutoWithdrawView(makeCfg());
    expect(view).toEqual({
      enabled: true,
      thresholdReais: 100,
      pixKey: 'joao@email.com',
      pixKeyType: 'email',
      recipientName: 'João Silva',
      recipientDocument: null,
      lastRunAt: null,
    });
  });

  it('serializa lastRunAt como ISO string quando presente', () => {
    const view = toAutoWithdrawView(makeCfg({ lastRunAt: new Date('2026-07-01T12:30:00.000Z') }));
    expect(view!.lastRunAt).toBe('2026-07-01T12:30:00.000Z');
  });

  it('preserva enabled: false (config inativa)', () => {
    const view = toAutoWithdrawView(makeCfg({ enabled: false }));
    expect(view!.enabled).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar o teste e confirmar que falha**

Run: `npx vitest run src/adapters/auto-withdraw.test.ts`
Expected: FAIL — `Cannot find module './auto-withdraw'` (arquivo ainda não existe).

- [ ] **Step 3: Implementar o adapter**

Criar `src/adapters/auto-withdraw.ts`:

```ts
import type { AutoWithdrawalConfig } from '@/db/schema/auto-withdrawal';
import { centsToReais } from '@/adapters/money';

export interface AutoWithdrawView {
  enabled: boolean;
  thresholdReais: number;
  pixKey: string;
  pixKeyType: string;
  recipientName: string;
  recipientDocument: string | null;
  lastRunAt: string | null;
}

export function toAutoWithdrawView(cfg: AutoWithdrawalConfig | null): AutoWithdrawView | null {
  if (!cfg) return null;
  return {
    enabled: cfg.enabled,
    thresholdReais: centsToReais(cfg.thresholdCents),
    pixKey: cfg.pixKey,
    pixKeyType: cfg.pixKeyType,
    recipientName: cfg.recipientName,
    recipientDocument: cfg.recipientDocument,
    lastRunAt: cfg.lastRunAt ? cfg.lastRunAt.toISOString() : null,
  };
}
```

- [ ] **Step 4: Rodar o teste e confirmar que passa**

Run: `npx vitest run src/adapters/auto-withdraw.test.ts`
Expected: PASS (4 testes).

- [ ] **Step 5: Escrever o teste de integração do wiring em `getDashboardFn` (nível de service, sem invocar a server function diretamente)**

Adicionar ao final de `src/lib/api/dashboard.functions.test.ts` (mesmo arquivo, mesmo padrão de `beforeAll`/`beforeEach` já presentes no topo):

```ts
import { getAutoWithdrawal, saveAutoWithdrawal } from '@/services/auto-withdrawal';
import { toAutoWithdrawView } from '@/adapters/auto-withdraw';

describe('autoWithdraw view usado por getDashboardFn', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('retorna null quando o usuário nunca configurou saque automático', async () => {
    const { user } = await createUser();
    const cfg = await getAutoWithdrawal(testDb, user.id);
    expect(toAutoWithdrawView(cfg)).toBeNull();
  });

  it('retorna a view completa depois de salvar uma config', async () => {
    const { user } = await createUser();
    await saveAutoWithdrawal(testDb, user.id, {
      enabled: true,
      thresholdCents: 5000,
      pixKey: 'joao@email.com',
      pixKeyType: 'email',
      recipientName: 'João Silva',
    });
    const cfg = await getAutoWithdrawal(testDb, user.id);
    const view = toAutoWithdrawView(cfg);
    expect(view).toMatchObject({
      enabled: true,
      thresholdReais: 50,
      pixKey: 'joao@email.com',
      recipientName: 'João Silva',
    });
  });
});
```

- [ ] **Step 6: Rodar e confirmar que passa**

Run: `npx vitest run src/lib/api/dashboard.functions.test.ts`
Expected: PASS (todos os testes do arquivo, incluindo os 2 novos).

- [ ] **Step 7: Ligar o adapter em `getDashboardFn`**

Em `src/lib/api/dashboard.functions.ts`, dentro do `.handler(async ({ context }) => { ... })`:

1. Adicionar ao bloco de imports dinâmicos (junto dos outros `await import(...)` já existentes no topo do handler):

```ts
const { getAutoWithdrawal } = await import('@/services/auto-withdrawal');
const { toAutoWithdrawView } = await import('@/adapters/auto-withdraw');
```

2. Incluir a busca no `Promise.all` já existente (que hoje busca `resumo`, `porCarteiraCents`, `[u]`, `kycEnabled`):

```ts
const [resumo, porCarteiraCents, [u], kycEnabled, autoWithdrawCfg] = await Promise.all([
  obterResumoDashboard(db, userId),
  getSaldoPorCarteira(db, userId),
  db.select({
    fullName: users.fullName,
    username: users.username,
    email: users.email,
    kycStatus: users.kycStatus,
  }).from(users).where(eq(users.id, userId)),
  isKycEnabled(db),
  getAutoWithdrawal(db, userId),
]);
```

3. Adicionar ao objeto de retorno final (junto de `user`, `saldoPorCarteira`, etc.):

```ts
autoWithdraw: toAutoWithdrawView(autoWithdrawCfg),
```

- [ ] **Step 8: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 9: Rodar a suíte completa dos dois arquivos tocados**

Run: `npx vitest run src/adapters/auto-withdraw.test.ts src/lib/api/dashboard.functions.test.ts`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add src/adapters/auto-withdraw.ts src/adapters/auto-withdraw.test.ts src/lib/api/dashboard.functions.ts src/lib/api/dashboard.functions.test.ts
git commit -m "feat(dashboard): expõe autoWithdraw view no payload de getDashboardFn"
```

---

## Fase 1 — Frontend: widget + botão Sacar Agora

### Task 2: Componente `AutoWithdrawWidget`

**Files:**
- Create: `src/components/app/AutoWithdrawWidget.tsx`
- Test: `src/components/app/AutoWithdrawWidget.test.tsx`

**Interfaces:**
- Consumes: `AutoWithdrawView` de `src/adapters/auto-withdraw.ts` (Task 1), `formatBRL` de `src/lib/mock-data.ts`, `maskPixKey`/`pixKeyTypeLabel` de `src/domain/pix.ts`.
- Produces: `export function AutoWithdrawWidget({ autoWithdraw }: { autoWithdraw: AutoWithdrawView | null }): JSX.Element` — usado pela Task 3.

- [ ] **Step 1: Escrever os testes do componente (falhando — componente não existe)**

Criar `src/components/app/AutoWithdrawWidget.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AutoWithdrawWidget } from './AutoWithdrawWidget';
import type { AutoWithdrawView } from '@/adapters/auto-withdraw';

afterEach(() => cleanup());

function makeView(overrides: Partial<AutoWithdrawView> = {}): AutoWithdrawView {
  return {
    enabled: true,
    thresholdReais: 100,
    pixKey: 'joao@email.com',
    pixKeyType: 'email',
    recipientName: 'João Silva',
    recipientDocument: null,
    lastRunAt: null,
    ...overrides,
  };
}

describe('AutoWithdrawWidget', () => {
  it('sem config: mostra CTA de configurar', () => {
    render(<AutoWithdrawWidget autoWithdraw={null} />);
    expect(screen.getByText('Configure seu saque automático')).toBeTruthy();
    expect(screen.getByRole('link', { name: /configurar/i })).toBeTruthy();
  });

  it('ativo: mostra badge Ativo, gatilho formatado e chave mascarada', () => {
    render(<AutoWithdrawWidget autoWithdraw={makeView({ enabled: true, thresholdReais: 150 })} />);
    expect(screen.getByText('Ativo')).toBeTruthy();
    expect(screen.getByText(/R\$\s*150,00/)).toBeTruthy();
    expect(screen.getByText(/j\*+@email\.com/)).toBeTruthy();
  });

  it('ativo sem execução prévia: mostra "nunca executado"', () => {
    render(<AutoWithdrawWidget autoWithdraw={makeView({ enabled: true, lastRunAt: null })} />);
    expect(screen.getByText(/nunca executado/i)).toBeTruthy();
  });

  it('ativo com execução prévia: mostra "última execução"', () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    render(<AutoWithdrawWidget autoWithdraw={makeView({ enabled: true, lastRunAt: twoHoursAgo })} />);
    expect(screen.getByText(/última execução/i)).toBeTruthy();
  });

  it('inativo (config existe, enabled false): mostra badge Inativo', () => {
    render(<AutoWithdrawWidget autoWithdraw={makeView({ enabled: false })} />);
    expect(screen.getByText('Inativo')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/app/AutoWithdrawWidget.test.tsx`
Expected: FAIL — `Cannot find module './AutoWithdrawWidget'`.

- [ ] **Step 3: Implementar o componente**

Criar `src/components/app/AutoWithdrawWidget.tsx`:

```tsx
import { Link } from "@tanstack/react-router";
import { Repeat, Settings2 } from "lucide-react";
import { formatBRL } from "@/lib/mock-data";
import { maskPixKey } from "@/domain/pix";
import type { AutoWithdrawView } from "@/adapters/auto-withdraw";

function formatLastRun(iso: string | null): string {
  if (!iso) return "Nunca executado";
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffH = Math.floor(diffMs / (60 * 60 * 1000));
  if (diffH < 1) return "Última execução: agora há pouco";
  if (diffH < 24) return `Última execução: há ${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  return `Última execução: há ${diffD}d`;
}

export function AutoWithdrawWidget({ autoWithdraw }: { autoWithdraw: AutoWithdrawView | null }) {
  if (!autoWithdraw) {
    return (
      <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep">
            <Repeat className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Configure seu saque automático</p>
            <p className="text-xs text-muted-foreground">Receba na sua conta bancária assim que atingir um valor.</p>
          </div>
        </div>
        <Link
          to="/app/saque-automatico"
          className="shrink-0 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-lp-orange-deep"
        >
          Configurar
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep">
            <Repeat className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">Saque automático</p>
            <span
              className={
                autoWithdraw.enabled
                  ? "inline-flex items-center rounded-full bg-success/15 px-2 py-0.5 text-xs font-semibold text-success"
                  : "inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground"
              }
            >
              {autoWithdraw.enabled ? "Ativo" : "Inativo"}
            </span>
          </div>
        </div>
        <Link
          to="/app/saque-automatico"
          aria-label="Configurar saque automático"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Settings2 className="h-4 w-4" />
        </Link>
      </div>
      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex items-center justify-between">
          <dt className="text-muted-foreground">Gatilho</dt>
          <dd className="tabular-nums text-foreground">{formatBRL(autoWithdraw.thresholdReais)}</dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-muted-foreground">Chave PIX</dt>
          <dd className="text-foreground">{maskPixKey(autoWithdraw.pixKey, autoWithdraw.pixKeyType)}</dd>
        </div>
      </dl>
      <p className="mt-2.5 text-xs text-muted-foreground">{formatLastRun(autoWithdraw.lastRunAt)}</p>
    </div>
  );
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/components/app/AutoWithdrawWidget.test.tsx`
Expected: PASS (5 testes).

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 6: Commit**

```bash
git add src/components/app/AutoWithdrawWidget.tsx src/components/app/AutoWithdrawWidget.test.tsx
git commit -m "feat(dashboard): adiciona AutoWithdrawWidget (status do saque automático)"
```

### Task 3: Encaixar o widget em `app.index.tsx`

**Files:**
- Modify: `src/routes/app.index.tsx`

**Interfaces:**
- Consumes: `AutoWithdrawWidget` (Task 2), campo `autoWithdraw` já retornado por `getDashboardFn` (Task 1).

- [ ] **Step 1: Importar o widget e desestruturar o campo novo**

Em `src/routes/app.index.tsx`, adicionar ao bloco de imports (perto de `PrimeirosPassos`):

```ts
import { AutoWithdrawWidget } from "@/components/app/AutoWithdrawWidget";
```

Na função `Dashboard`, atualizar a desestruturação de `Route.useLoaderData()`:

```ts
const { user, saldoPorCarteira, variacaoDia, statsHoje, trend, transacoes, autoWithdraw } = Route.useLoaderData();
```

- [ ] **Step 2: Renderizar o widget entre as stat cards e o gráfico de tendência**

Inserir a seção nova logo depois do bloco `{/* Stat cards */}` (fecha em `</div>` antes de `{/* Tendência de recebimentos */}`) e antes do bloco `{/* Tendência de recebimentos */}`:

```tsx
{/* Saque automático */}
<AutoWithdrawWidget autoWithdraw={autoWithdraw} />
```

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos (o tipo do loader agora inclui `autoWithdraw`, inferido automaticamente do retorno de `getDashboardFn`).

- [ ] **Step 4: Confirmar visualmente com o app rodando**

Run: `npm run dev` (ou o comando de dev já usado no projeto), abrir `/app` logado, e usando o browser (Playwright ou Chrome), verificar:
- Sem config salva em `/app/saque-automatico`: aparece o CTA "Configure seu saque automático".
- Depois de salvar uma config em `/app/saque-automatico`: volta pra `/app` e o widget mostra "Ativo"/"Inativo", gatilho e chave mascarada.

- [ ] **Step 5: Commit**

```bash
git add src/routes/app.index.tsx
git commit -m "feat(dashboard): exibe AutoWithdrawWidget na home"
```

### Task 4: `SacarAgoraModal` + 5º quick action "Sacar agora"

**Files:**
- Modify: `src/components/app/TransferModals.tsx`
- Test: `src/components/app/TransferModals.sacar-agora.test.ts`
- Modify: `src/routes/app.index.tsx`

**Interfaces:**
- Consumes: `criarEnvioFn` (já importado em `TransferModals.tsx`), `SecurityKeypad`, `Modal`/`ModalHeader` (internos ao arquivo), `AutoWithdrawView` (Task 1).
- Produces: `export function buildSacarAgoraPayload(autoWithdraw: AutoWithdrawView, valorReais: number, securityKey: string, totpToken: string | undefined, idempotencyKey: string): Parameters<typeof criarEnvioFn>[0]['data']` (função pura testável) e `export function SacarAgoraModal({ open, onClose, autoWithdraw }: { open: boolean; onClose: () => void; autoWithdraw: AutoWithdrawView }): JSX.Element`.

- [ ] **Step 1: Escrever o teste da função pura de payload (falhando — função não existe)**

Criar `src/components/app/TransferModals.sacar-agora.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { buildSacarAgoraPayload } from './TransferModals';
import type { AutoWithdrawView } from '@/adapters/auto-withdraw';

const autoWithdraw: AutoWithdrawView = {
  enabled: true,
  thresholdReais: 100,
  pixKey: 'joao@email.com',
  pixKeyType: 'email',
  recipientName: 'João Silva',
  recipientDocument: null,
  lastRunAt: null,
};

describe('buildSacarAgoraPayload', () => {
  it('monta o payload de criarEnvioFn usando os dados de autoWithdraw + valor digitado', () => {
    const payload = buildSacarAgoraPayload(autoWithdraw, 75.5, '123456', undefined, 'idem-key-1');
    expect(payload).toEqual({
      valorReais: 75.5,
      pixKey: 'joao@email.com',
      pixKeyType: 'email',
      recipientName: 'João Silva',
      securityKey: '123456',
      idempotencyKey: 'idem-key-1',
    });
  });

  it('inclui recipientDocument quando presente na config', () => {
    const payload = buildSacarAgoraPayload(
      { ...autoWithdraw, recipientDocument: '12345678900' },
      50,
      '654321',
      undefined,
      'idem-key-2',
    );
    expect(payload.recipientDocument).toBe('12345678900');
  });

  it('inclui totpToken quando fornecido', () => {
    const payload = buildSacarAgoraPayload(autoWithdraw, 20, '111111', '999999', 'idem-key-3');
    expect(payload.totpToken).toBe('999999');
  });

  it('omite totpToken quando não fornecido', () => {
    const payload = buildSacarAgoraPayload(autoWithdraw, 20, '111111', undefined, 'idem-key-4');
    expect(payload).not.toHaveProperty('totpToken');
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/app/TransferModals.sacar-agora.test.ts`
Expected: FAIL — `buildSacarAgoraPayload is not exported`.

- [ ] **Step 3: Implementar `buildSacarAgoraPayload` e `SacarAgoraModal` em `TransferModals.tsx`**

Adicionar ao import já existente de `@/adapters/auto-withdraw` (novo import no topo do arquivo, junto dos outros):

```ts
import type { AutoWithdrawView } from "@/adapters/auto-withdraw";
```

Adicionar a função pura (posicionar perto de `STATUS_ENVIO`/constantes do topo, antes de `SendModal`):

```ts
export function buildSacarAgoraPayload(
  autoWithdraw: AutoWithdrawView,
  valorReais: number,
  securityKey: string,
  totpToken: string | undefined,
  idempotencyKey: string,
) {
  return {
    valorReais,
    pixKey: autoWithdraw.pixKey,
    pixKeyType: autoWithdraw.pixKeyType as "cpf" | "cnpj" | "email" | "phone" | "random",
    recipientName: autoWithdraw.recipientName,
    ...(autoWithdraw.recipientDocument ? { recipientDocument: autoWithdraw.recipientDocument } : {}),
    securityKey,
    ...(totpToken ? { totpToken } : {}),
    idempotencyKey,
  };
}
```

Adicionar o componente do modal (logo depois do fim de `SendModal`, antes de `function ReceiveModal`), reaproveitando o mesmo fluxo de etapas de `SendModal` (form → key → totp → loading → success):

```tsx
type SacarAgoraStep = "form" | "key" | "totp" | "loading" | "success";

export function SacarAgoraModal({
  open,
  onClose,
  autoWithdraw,
}: {
  open: boolean;
  onClose: () => void;
  autoWithdraw: AutoWithdrawView;
}) {
  const [step, setStep] = useState<SacarAgoraStep>("form");
  const [valor, setValor] = useState(autoWithdraw.thresholdReais);
  const [custom, setCustom] = useState("");
  const [pin, setPin] = useState("");
  const [totp, setTotp] = useState("");
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState<EnvioResultado | null>(null);
  const idempRef = useRef<string | null>(null);

  const reset = useCallback(() => {
    setStep("form");
    setValor(autoWithdraw.thresholdReais);
    setCustom("");
    setPin("");
    setTotp("");
    setError("");
    setResultado(null);
    idempRef.current = null;
  }, [autoWithdraw.thresholdReais]);

  const close = useCallback(() => {
    onClose();
    setTimeout(reset, 200);
  }, [onClose, reset]);

  const handleCustom = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setCustom(digits);
    if (digits) setValor(Number(digits) / 100);
  };

  const onPinComplete = async (code: string) => {
    setPin(code);
    setError("");
    const enabled = await get2FAEnabled();
    if (enabled) {
      setTotp("");
      setStep("totp");
    } else {
      void submit(code, undefined);
    }
  };

  const submit = async (pinCode: string, totpCode: string | undefined) => {
    if (!idempRef.current) idempRef.current = crypto.randomUUID();
    setError("");
    setStep("loading");
    try {
      const payload = buildSacarAgoraPayload(autoWithdraw, valor, pinCode, totpCode, idempRef.current);
      const r = await criarEnvioFn({ data: payload });
      setResultado({
        transacaoId: r.transacaoId,
        valor: r.valor,
        taxa: r.taxa,
        status: STATUS_ENVIO[r.status] ?? r.status,
      });
      setStep("success");
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "TOTP_REQUIRED" || code === "TOTP_INVALID") {
        setError("Código 2FA inválido.");
        setTotp("");
        setStep("totp");
        return;
      }
      const msg =
        code === "SECURITY_KEY_INVALID"
          ? "Chave de segurança incorreta."
          : code === "SECURITY_KEY_LOCKED"
            ? "Chave bloqueada por tentativas. Tente novamente mais tarde."
            : code === "INSUFFICIENT_FUNDS"
              ? "Saldo insuficiente para esta transferência."
              : ((err as { message?: string })?.message ?? "Não foi possível concluir o saque.");
      setError(msg);
      setPin("");
      setStep("key");
      if (code !== "SECURITY_KEY_INVALID" && code !== "SECURITY_KEY_LOCKED") idempRef.current = null;
    }
  };

  return (
    <Modal open={open} onClose={close}>
      {step === "form" && (
        <>
          <ModalHeader
            icon={<ArrowUpRight className="h-5 w-5 text-primary-foreground" />}
            title="Sacar agora"
            subtitle={`Para ${autoWithdraw.recipientName}`}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Valor</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                  R$
                </span>
                <input
                  inputMode="numeric"
                  value={custom ? formatBRL(Number(custom) / 100).replace("R$", "").trim() : formatBRL(valor).replace("R$", "").trim()}
                  onChange={(e) => handleCustom(e.target.value)}
                  className="h-11 w-full rounded-xl border border-border bg-background pl-11 pr-4 text-sm font-semibold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                />
              </div>
            </div>
            <button
              onClick={() => valor > 0 && setStep("key")}
              disabled={!(valor > 0)}
              className="h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Continuar
            </button>
          </div>
        </>
      )}

      {step === "key" && (
        <>
          <ModalHeader
            icon={<ShieldCheck className="h-5 w-5 text-primary-foreground" />}
            title="Chave de segurança"
            subtitle="Digite sua chave de 6 dígitos"
            onBack={() => setStep("form")}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <p className="text-center text-xs text-muted-foreground">
              Sacando {formatBRL(valor)} para {autoWithdraw.recipientName}.
            </p>
            <SecurityKeypad onComplete={onPinComplete} error={error || null} />
          </div>
        </>
      )}

      {step === "totp" && (
        <>
          <ModalHeader
            icon={<ShieldCheck className="h-5 w-5 text-primary-foreground" />}
            title="Autenticação em duas etapas"
            subtitle="Código do seu aplicativo autenticador"
            onBack={() => { setStep("key"); setError(""); }}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <input
              autoFocus
              inputMode="numeric"
              value={totp}
              maxLength={6}
              onChange={(e) => { setTotp(e.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
              placeholder="000000"
              className="h-14 w-full rounded-xl border border-border bg-background text-center text-2xl tracking-[0.4em] tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
            />
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <button
              onClick={() => {
                if (totp.length < 6) { setError("Informe o código de 6 dígitos."); return; }
                void submit(pin, totp);
              }}
              className="h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
            >
              Confirmar saque
            </button>
          </div>
        </>
      )}

      {step === "loading" && (
        <div className="grid place-items-center gap-4 py-12 text-center">
          <Loader2 className="h-12 w-12 animate-spin text-lp-orange-light" />
          <p className="text-sm font-medium text-foreground">Processando saque…</p>
        </div>
      )}

      {step === "success" && resultado && (
        <div>
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-success/15">
              <CheckCircle2 className="h-7 w-7 text-success" />
            </div>
            <h2 className="text-base font-bold text-foreground">Saque enviado!</h2>
            <p className="text-3xl font-bold tabular-nums text-foreground">{formatBRL(resultado.valor)}</p>
            <p className="text-xs text-muted-foreground">{resultado.status}</p>
          </div>
          <button
            onClick={close}
            className="h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
          >
            Concluir
          </button>
        </div>
      )}
    </Modal>
  );
}
```

- [ ] **Step 4: Rodar e confirmar que os testes de payload passam**

Run: `npx vitest run src/components/app/TransferModals.sacar-agora.test.ts`
Expected: PASS (4 testes).

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 6: Encaixar o 5º quick action em `app.index.tsx`**

Em `src/routes/app.index.tsx`:

1. Importar `SacarAgoraModal` e o ícone `Banknote` (ou reaproveitar `ArrowUpRight`):

```ts
import { SacarAgoraModal } from "@/components/app/TransferModals";
```

2. Adicionar estado local do modal dentro de `Dashboard()`:

```ts
const [sacarOpen, setSacarOpen] = useState(false);
```

3. Adicionar o 5º item ao array `quickActions` (depois de "Link"):

```ts
{
  onClick: () => autoWithdraw && setSacarOpen(true),
  label: "Sacar agora",
  icon: ArrowDownRight,
  tint: "bg-success/15 text-success",
  disabled: !autoWithdraw,
} as const,
```

4. Ajustar o `.map` de `quickActions` pra tratar `disabled` (o array hoje só distingue `"to" in action`; adicionar suporte a botão desabilitado):

```tsx
{quickActions.map((action) => {
  const Icon = action.icon;
  const isDisabled = "disabled" in action && action.disabled;
  const cardCls = cn(
    "flex flex-col items-start justify-between gap-6 rounded-2xl border border-border bg-card p-4 text-left transition-all",
    isDisabled ? "cursor-not-allowed opacity-50" : "hover:-translate-y-0.5 hover:shadow-soft",
  );
  const inner = (
    <>
      <span className={`grid h-11 w-11 place-items-center rounded-xl ${action.tint}`}>
        <Icon className="h-5 w-5" />
      </span>
      <span className="text-sm font-semibold text-foreground">{action.label}</span>
    </>
  );
  return "to" in action ? (
    <Link key={action.label} to={action.to} className={cardCls}>
      {inner}
    </Link>
  ) : (
    <button
      key={action.label}
      onClick={action.onClick}
      disabled={isDisabled}
      title={isDisabled ? "Configure sua chave PIX primeiro" : undefined}
      className={cardCls}
    >
      {inner}
    </button>
  );
})}
```

(Precisa importar `cn` de `@/lib/utils` no topo do arquivo, se ainda não importado.)

5. Ajustar o grid de quick actions de `grid-cols-2` pra `grid-cols-2` com 5 itens (mantém 2 colunas, último item ocupa linha própria — nenhuma mudança de classe necessária, o grid já quebra linha automaticamente).

6. Renderizar o modal condicionalmente no fim do JSX de `Dashboard` (só quando há config, já que o modal exige `autoWithdraw: AutoWithdrawView` não-nulo):

```tsx
{autoWithdraw && (
  <SacarAgoraModal open={sacarOpen} onClose={() => setSacarOpen(false)} autoWithdraw={autoWithdraw} />
)}
```

- [ ] **Step 7: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 8: Confirmar visualmente com o app rodando**

Com o app em dev, logado, sem config de saque automático: 5º quick action "Sacar agora" aparece cinza/disabled com tooltip "Configure sua chave PIX primeiro". Depois de configurar em `/app/saque-automatico`: o botão fica habilitado, abre o modal, completa o fluxo de PIN e confirma um saque de teste (ambiente de sandbox/mock de pagamento).

- [ ] **Step 9: Commit**

```bash
git add src/components/app/TransferModals.tsx src/components/app/TransferModals.sacar-agora.test.ts src/routes/app.index.tsx
git commit -m "feat(dashboard): adiciona botao Sacar agora com SacarAgoraModal"
```

---

## Fase 2 — Deploy

### Task 5: Deploy e verificação em produção

**Files:** nenhum (só operação de deploy).

- [ ] **Step 1: Rodar a suíte completa antes de subir**

Run: `npx tsc --noEmit && npx vitest run`
Expected: sem erros de tipo, todos os testes com DB disponível passando.

- [ ] **Step 2: Deploy**

Run: `vercel --prod --yes --archive=tgz` (o repo tem >15000 arquivos — precisa do `--archive=tgz`, ver deploy anterior desta sessão).

- [ ] **Step 3: Smoke test manual**

Login em produção, abrir `/app`, confirmar que o widget de saque automático e o botão "Sacar agora" aparecem e funcionam nos 3 estados (sem config / ativo / inativo).

- [ ] **Step 4: Commit final (se houver mudança pendente de config/build)**

Só se necessário — normalmente esta task não gera diff de código.
