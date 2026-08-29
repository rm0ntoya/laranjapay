# GA4 — Funil da Landing à Primeira Venda — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Instrumentar o funil completo — visita à landing, cada passo do cadastro, KYC e primeira venda — para responder onde e por que as pessoas desistem.

**Architecture:** Um dicionário de eventos tipado em TypeScript alimenta dois transportes: `gtag` no navegador (sob Consent Mode v2) e Measurement Protocol no servidor. O `client_id` do GA4 é gravado em `users` no cadastro, o que permite ao evento de venda — que nasce no webhook — ser costurado à visita original da landing.

**Tech Stack:** TanStack Start + TanStack Router, Drizzle ORM, Postgres, Vitest, GA4 (gtag.js + Measurement Protocol).

**Spec:** `docs/superpowers/specs/2026-08-29-ga4-funil-cadastro-design.md`

## Global Constraints

- **Nunca enviar PII ao GA4.** Proibido: CPF, e-mail, nome, telefone, endereço, valor de documento. Permitido: UUID interno (`user_id`), `client_id`, valores monetários agregados da venda.
- **Nomes de eventos em snake_case e em português**, exatamente como no dicionário da Task 1. GA4 aceita no máximo 40 caracteres por nome de evento e 100 por valor de parâmetro.
- **Nenhum `gtag(...)` fora de `src/lib/analytics/client.ts`.** Todo call site importa `track` e um evento tipado.
- **`track()` nunca lança.** Analytics quebrado não pode derrubar cadastro nem pagamento. Todo transporte é try/catch com `console.warn`.
- **Eventos de servidor nunca rodam dentro de transação de banco.** São I/O externo: seguem o padrão já usado por push/webhook no projeto (o service devolve o dado, o disparo acontece depois do commit).
- Variáveis de ambiente: `VITE_GA4_ID` (público, exposto ao cliente), `GA4_API_SECRET` (servidor, Sensitive na Vercel). Sem elas, tudo vira no-op silencioso.
- Testes com `npx vitest run <arquivo>`. A baseline local tem falhas pré-existentes por falta de `DATABASE_URL` — não confundir com regressão.

---

### Task 1: Dicionário de eventos

**Files:**
- Create: `src/lib/analytics/events.ts`
- Test: `src/lib/analytics/events.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `type AnalyticsEvent` (união discriminada), `type EventName`, `function motivoSlug(mensagem: string): string`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/analytics/events.test.ts
import { describe, it, expect } from 'vitest';
import { motivoSlug, type AnalyticsEvent } from './events';

describe('motivoSlug', () => {
  it('normaliza mensagem de erro em slug estável', () => {
    expect(motivoSlug('Preencha todos os campos obrigatórios corretamente.'))
      .toBe('preencha_todos_os_campos_obrigatorios_corretamente');
  });

  it('remove acentos e pontuação', () => {
    expect(motivoSlug('Código inválido ou expirado.')).toBe('codigo_invalido_ou_expirado');
  });

  it('trunca em 100 caracteres (limite do GA4 para valor de parâmetro)', () => {
    expect(motivoSlug('a'.repeat(200))).toHaveLength(100);
  });

  it('devolve desconhecido para string vazia', () => {
    expect(motivoSlug('')).toBe('desconhecido');
  });
});

describe('AnalyticsEvent', () => {
  it('aceita evento de passo com número e nome', () => {
    const ev: AnalyticsEvent = {
      name: 'cadastro_passo_concluido',
      params: { passo: 2, passo_nome: 'endereco' },
    };
    expect(ev.params.passo).toBe(2);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/analytics/events.test.ts`
Expected: FAIL — "Failed to resolve import ./events"

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/analytics/events.ts

/** Nome curto e estável do passo, usado como parâmetro do evento. */
export type PassoNome = 'dados' | 'endereco' | 'email' | 'docs' | 'pronto';

/**
 * Dicionário do funil. Toda medição do produto passa por esta união — é a
 * única fonte de verdade sobre quais eventos existem e quais parâmetros
 * cada um carrega. Nenhum call site chama gtag diretamente.
 *
 * REGRA: nenhum parâmetro pode conter PII (CPF, e-mail, nome, telefone,
 * endereço). Só UUID interno, client_id e valores da venda.
 */
export type AnalyticsEvent =
  | { name: 'landing_view'; params: { utm_source?: string; utm_medium?: string; utm_campaign?: string; ref?: string } }
  | { name: 'cta_cadastro_click'; params: { secao: string } }
  | { name: 'cadastro_iniciado'; params: Record<string, never> }
  | { name: 'cadastro_passo_concluido'; params: { passo: number; passo_nome: PassoNome } }
  | { name: 'cadastro_passo_erro'; params: { passo: number; motivo: string } }
  | { name: 'conta_criada'; params: { user_id: string } }
  | { name: 'email_verificado'; params: { user_id: string } }
  | { name: 'kyc_enviado'; params: { user_id: string } }
  | { name: 'kyc_aprovado'; params: { user_id: string } }
  | { name: 'kyc_recusado'; params: { user_id: string } }
  | { name: 'cadastro_concluido'; params: { user_id: string } }
  | { name: 'primeira_cobranca_criada'; params: { user_id: string } }
  | { name: 'primeira_venda'; params: { user_id: string; value: number; currency: 'BRL' } };

export type EventName = AnalyticsEvent['name'];

/** Rótulo legível de cada passo, para o parâmetro passo_nome. */
export const PASSO_NOMES: Record<number, PassoNome> = {
  1: 'dados',
  2: 'endereco',
  3: 'email',
  4: 'docs',
  5: 'pronto',
};

/**
 * Converte a mensagem de erro exibida ao usuário num slug estável, para o
 * parâmetro `motivo`. Sem isso o GA4 mostraria variações da mesma frase
 * como categorias diferentes, e o relatório de abandono viraria ruído.
 */
export function motivoSlug(mensagem: string): string {
  const slug = mensagem
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) return 'desconhecido';
  return slug.slice(0, 100);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/analytics/events.test.ts`
Expected: PASS — 5 testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/analytics/events.ts src/lib/analytics/events.test.ts
git commit -m "feat(analytics): dicionário tipado de eventos do funil"
```

---

### Task 2: Transporte no cliente + Consent Mode

**Files:**
- Create: `src/lib/analytics/client.ts`
- Test: `src/lib/analytics/client.test.ts`

**Interfaces:**
- Consumes: `AnalyticsEvent` da Task 1.
- Produces: `initAnalytics()`, `track(event: AnalyticsEvent): void`, `setConsent(granted: boolean): void`, `getConsent(): boolean | null`, `getGaClientId(): string | null`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/analytics/client.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { track, setConsent, getConsent, getGaClientId } from './client';

describe('client analytics', () => {
  beforeEach(() => {
    localStorage.clear();
    (globalThis as Record<string, unknown>).dataLayer = [];
    document.cookie = '_ga=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
  });

  it('não envia nada sem consentimento', () => {
    track({ name: 'cadastro_iniciado', params: {} });
    expect((globalThis as { dataLayer: unknown[] }).dataLayer).toHaveLength(0);
  });

  it('getConsent devolve null antes de qualquer escolha', () => {
    expect(getConsent()).toBeNull();
  });

  it('setConsent(true) persiste e libera o envio', () => {
    setConsent(true);
    expect(getConsent()).toBe(true);
    track({ name: 'cadastro_iniciado', params: {} });
    expect((globalThis as { dataLayer: unknown[] }).dataLayer.length).toBeGreaterThan(0);
  });

  it('setConsent(false) persiste a recusa e mantém o no-op', () => {
    setConsent(false);
    expect(getConsent()).toBe(false);
    track({ name: 'cadastro_iniciado', params: {} });
    expect((globalThis as { dataLayer: unknown[] }).dataLayer).toHaveLength(0);
  });

  it('track nunca lança, mesmo com dataLayer quebrado', () => {
    setConsent(true);
    (globalThis as Record<string, unknown>).dataLayer = {
      push() { throw new Error('boom'); },
    };
    expect(() => track({ name: 'cadastro_iniciado', params: {} })).not.toThrow();
  });

  it('getGaClientId extrai o id do cookie _ga', () => {
    document.cookie = '_ga=GA1.1.1234567890.1700000000; path=/';
    expect(getGaClientId()).toBe('1234567890.1700000000');
  });

  it('getGaClientId devolve null sem cookie', () => {
    expect(getGaClientId()).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/analytics/client.test.ts`
Expected: FAIL — "Failed to resolve import ./client"

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/analytics/client.ts
import type { AnalyticsEvent } from './events';

const CONSENT_KEY = 'lp_consent_analytics';
const GA_ID = import.meta.env.VITE_GA4_ID as string | undefined;

type DataLayer = { push: (...args: unknown[]) => void };

function dl(): DataLayer | null {
  const g = globalThis as unknown as { dataLayer?: DataLayer };
  if (!g.dataLayer) g.dataLayer = [] as unknown as DataLayer;
  return g.dataLayer ?? null;
}

/**
 * Leitura defensiva: janela anônima e navegadores com site data bloqueado
 * lançam no acesso ao localStorage. Sem escolha registrada equivale a negado.
 */
export function getConsent(): boolean | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    if (v === 'granted') return true;
    if (v === 'denied') return false;
    return null;
  } catch {
    return null;
  }
}

export function setConsent(granted: boolean): void {
  try {
    localStorage.setItem(CONSENT_KEY, granted ? 'granted' : 'denied');
  } catch {
    /* sem persistência: vale só para esta sessão */
  }
  try {
    dl()?.push('consent', 'update', {
      analytics_storage: granted ? 'granted' : 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  } catch (e) {
    console.warn('[analytics] falha ao atualizar consentimento', e);
  }
}

/**
 * Injeta o gtag com Consent Mode v2 em estado negado por padrão. Chamado uma
 * única vez no boot do app. Sem VITE_GA4_ID, não faz nada — ambientes de dev
 * e preview ficam limpos sem configuração extra.
 */
export function initAnalytics(): void {
  if (!GA_ID) return;
  const g = globalThis as unknown as { __lpAnalyticsReady?: boolean; document?: Document };
  if (g.__lpAnalyticsReady) return;
  g.__lpAnalyticsReady = true;

  try {
    dl()?.push('consent', 'default', {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      wait_for_update: 500,
    });
    dl()?.push('js', new Date());
    dl()?.push('config', GA_ID, { send_page_view: false });

    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.appendChild(s);

    if (getConsent() === true) setConsent(true);
  } catch (e) {
    console.warn('[analytics] falha ao inicializar', e);
  }
}

/** Envia um evento do dicionário. No-op sem consentimento. Nunca lança. */
export function track(event: AnalyticsEvent): void {
  if (getConsent() !== true) return;
  try {
    dl()?.push('event', event.name, event.params);
  } catch (e) {
    console.warn('[analytics] falha ao enviar evento', event.name, e);
  }
}

/**
 * Lê o client_id do cookie `_ga` (formato GA1.1.<client_id>). É o que permite
 * costurar a venda, que nasce no servidor, à visita original da landing.
 */
export function getGaClientId(): string | null {
  try {
    const m = document.cookie.match(/_ga=GA\d\.\d\.(\d+\.\d+)/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/analytics/client.test.ts`
Expected: PASS — 7 testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/analytics/client.ts src/lib/analytics/client.test.ts
git commit -m "feat(analytics): transporte no cliente com Consent Mode v2"
```

---

### Task 3: Banner de consentimento e bootstrap

**Files:**
- Create: `src/components/ConsentBanner.tsx`
- Modify: `src/routes/__root.tsx` (função `RootComponent`, por volta da linha 156)

**Interfaces:**
- Consumes: `initAnalytics`, `getConsent`, `setConsent` da Task 2.
- Produces: componente `<ConsentBanner />`.

- [ ] **Step 1: Criar o banner**

```tsx
// src/components/ConsentBanner.tsx
import { useEffect, useState } from 'react';
import { getConsent, setConsent, initAnalytics } from '@/lib/analytics/client';

/**
 * Aparece só para quem ainda não escolheu. A escolha vive em localStorage —
 * não há cookie próprio antes do aceite, que é justamente o ponto.
 */
export function ConsentBanner() {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    initAnalytics();
    setVisivel(getConsent() === null);
  }, []);

  if (!visivel) return null;

  function decidir(granted: boolean) {
    setConsent(granted);
    setVisivel(false);
  }

  return (
    <div
      role="dialog"
      aria-label="Preferências de cookies"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 p-4 backdrop-blur"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Usamos cookies para entender como as pessoas usam o LaranjaPay e melhorar o
          cadastro. Nada disso identifica você pessoalmente.{' '}
          <a href="/privacidade" className="underline">
            Política de privacidade
          </a>
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => decidir(false)}
            className="rounded-lg border border-border px-4 py-2 text-sm"
          >
            Recusar
          </button>
          <button
            type="button"
            onClick={() => decidir(true)}
            className="rounded-lg bg-lp-orange px-4 py-2 text-sm font-semibold text-black"
          >
            Aceitar
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Montar no root**

Em `src/routes/__root.tsx`, importar no topo:

```tsx
import { ConsentBanner } from '@/components/ConsentBanner';
```

E dentro de `RootComponent`, renderizar o banner ao lado do conteúdo, **fora** do bloco de manutenção (o gate de manutenção troca a árvore inteira; o banner precisa sobreviver aos dois estados):

```tsx
  return (
    <QueryClientProvider client={queryClient}>
      {blocked ? (
        <MaintenanceScreen />
      ) : (
        /* ...conteúdo existente, inalterado... */
      )}
      <ConsentBanner />
    </QueryClientProvider>
  );
```

- [ ] **Step 3: Verificar que o app compila e o banner aparece**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 4: Commit**

```bash
git add src/components/ConsentBanner.tsx src/routes/__root.tsx
git commit -m "feat(analytics): banner de consentimento e bootstrap do gtag"
```

---

### Task 4: Coluna `ga_client_id`

**Files:**
- Modify: `src/db/schema/users.ts`
- Create: `migrations/0099_ga_client_id.sql`
- Modify: `migrations/meta/_journal.json`

**Interfaces:**
- Produces: `users.gaClientId` no schema Drizzle.

- [ ] **Step 1: Escrever a migration**

```sql
-- migrations/0099_ga_client_id.sql
-- client_id do GA4 capturado no cadastro. Permite atribuir a primeira venda
-- (que nasce no webhook, sem navegador) à visita original da landing.
ALTER TABLE users ADD COLUMN IF NOT EXISTS ga_client_id text;
```

- [ ] **Step 2: Registrar no journal**

Adicionar ao final do array `entries` em `migrations/meta/_journal.json`, depois da entrada `0098_cron_runs`:

```json
    {
      "idx": 99,
      "version": "7",
      "when": 1787980000000,
      "tag": "0099_ga_client_id",
      "breakpoints": true
    }
```

- [ ] **Step 3: Adicionar a coluna ao schema**

Em `src/db/schema/users.ts`, junto dos demais campos de texto opcionais (perto de `site`):

```ts
  gaClientId: text('ga_client_id'),
```

- [ ] **Step 4: Verificar tipagem**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 5: Commit**

```bash
git add migrations/0099_ga_client_id.sql migrations/meta/_journal.json src/db/schema/users.ts
git commit -m "feat(analytics): coluna users.ga_client_id"
```

---

### Task 5: Capturar o `client_id` no cadastro

**Files:**
- Modify: `src/lib/api/auth.functions.ts` (schema do `signupFn`, linhas ~5–35)
- Modify: `src/services/auth.ts` (`signup`, linha 56)
- Modify: `src/components/auth/RegisterWizard.tsx` (`submitStep1`, linha ~446)

**Interfaces:**
- Consumes: `getGaClientId()` da Task 2; coluna da Task 4.
- Produces: `users.ga_client_id` populado no cadastro.

- [ ] **Step 1: Aceitar o campo no server fn**

Em `src/lib/api/auth.functions.ts`, adicionar ao `z.object` do `signupFn`, junto de `standalone`:

```ts
      // client_id do GA4, lido do cookie _ga no navegador. Opcional: quem
      // recusou cookies ou usa bloqueador simplesmente não manda.
      gaClientId: z.string().max(64).optional(),
```

E no handler, incluir na desestruturação e repassar ao service:

```ts
    const { aceiteTermos, referralCode, standalone, gaClientId, ...signupData } = data;
    const u = await signup(getDb(), { ...signupData, gaClientId });
```

- [ ] **Step 2: Persistir no service**

Em `src/services/auth.ts`, adicionar `gaClientId` ao `signupSchema` e ao insert de `users`:

```ts
  gaClientId: z.string().max(64).optional(),
```

- [ ] **Step 3: Enviar do wizard**

Em `src/components/auth/RegisterWizard.tsx`, importar no topo:

```tsx
import { getGaClientId } from '@/lib/analytics/client';
```

E no objeto passado ao `signupFn` dentro de `submitStep1`, junto de `standalone`:

```tsx
          standalone: isStandalonePWA(),
          gaClientId: getGaClientId() ?? undefined,
```

- [ ] **Step 4: Verificar tipagem**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 5: Commit**

```bash
git add src/lib/api/auth.functions.ts src/services/auth.ts src/components/auth/RegisterWizard.tsx
git commit -m "feat(analytics): captura o client_id do GA4 no cadastro"
```

---

### Task 6: Instrumentar o RegisterWizard

**Files:**
- Modify: `src/components/auth/RegisterWizard.tsx`

**Interfaces:**
- Consumes: `track`, `PASSO_NOMES`, `motivoSlug` das Tasks 1 e 2.

- [ ] **Step 1: Importar**

```tsx
import { track } from '@/lib/analytics/client';
import { PASSO_NOMES, motivoSlug } from '@/lib/analytics/events';
```

- [ ] **Step 2: Centralizar o erro num helper**

O componente tem cinco `setError(...)` de submit e mais alguns de validação. Em vez de instrumentar cada chamada, criar um helper logo após a declaração de `const [step, setStep] = useState(1)`:

```tsx
  /** Registra o erro na tela e mede o abandono no passo em que ele ocorreu. */
  function falhar(passo: number, mensagem: string) {
    setError(mensagem);
    track({ name: 'cadastro_passo_erro', params: { passo, motivo: motivoSlug(mensagem) } });
  }

  /** Avança de passo medindo a conclusão do anterior. */
  function avancar(de: number) {
    track({
      name: 'cadastro_passo_concluido',
      params: { passo: de, passo_nome: PASSO_NOMES[de] },
    });
    setStep(de + 1);
  }
```

- [ ] **Step 3: Trocar as chamadas**

Substituir, em cada submit, `setError(x)` por `falhar(N, x)` e `setStep(N+1)` por `avancar(N)`, com N igual ao passo do submit. Mapa exato:

| Linha original | Vira |
|---|---|
| `setError("Usuário deve conter apenas letras, números e _.")` | `falhar(1, "Usuário deve conter apenas letras, números e _.")` |
| `setError("Preencha todos os campos obrigatórios corretamente.")` | `falhar(1, "Preencha todos os campos obrigatórios corretamente.")` |
| `setError(friendlyError(err))` em `submitStep1` | `falhar(1, friendlyError(err))` |
| `setStep(2)` | `avancar(1)` |
| `setError("Preencha o endereço completo.")` | `falhar(2, "Preencha o endereço completo.")` |
| `setError(friendlyError(err))` em `submitStep2` | `falhar(2, friendlyError(err))` |
| `setStep(3)` | `avancar(2)` |
| `setError("Digite o código de 6 dígitos.")` | `falhar(3, "Digite o código de 6 dígitos.")` |
| `setError("Código inválido ou expirado.")` | `falhar(3, "Código inválido ou expirado.")` |
| `setError(friendlyError(err))` em `submitStep3` | `falhar(3, friendlyError(err))` |

Os `setError(null)` de limpeza no início de cada submit **não** mudam.

- [ ] **Step 4: Eventos de marco**

Ao montar o componente:

```tsx
  useEffect(() => {
    track({ name: 'cadastro_iniciado', params: {} });
  }, []);
```

Dentro de `submitStep1`, logo após `if (res.ok) {`, antes do `avancar(1)`:

```tsx
        track({ name: 'conta_criada', params: { user_id: res.userId } });
```

(Se `signupFn` ainda não devolve o id no retorno, adicionar `userId: u.id` ao objeto de resposta em `src/lib/api/auth.functions.ts`.)

Após a verificação de e-mail bem-sucedida em `submitStep3`, antes de `avancar(3)`:

```tsx
        track({ name: 'email_verificado', params: { user_id: userId } });
```

No submit do passo 4 (envio de documentos), após sucesso:

```tsx
        track({ name: 'kyc_enviado', params: { user_id: userId } });
```

Ao entrar no passo 5:

```tsx
        track({ name: 'cadastro_concluido', params: { user_id: userId } });
```

- [ ] **Step 5: Verificar**

Run: `npx tsc --noEmit && npx vitest run src/lib/analytics`
Expected: sem erros de tipo; testes de analytics passando.

- [ ] **Step 6: Commit**

```bash
git add src/components/auth/RegisterWizard.tsx src/lib/api/auth.functions.ts
git commit -m "feat(analytics): mede conclusão e abandono por passo do cadastro"
```

---

### Task 7: Landing page

**Files:**
- Modify: `src/routes/index.tsx`
- Modify: `src/landing/sections/Hero.tsx`, `GetStarted.tsx`, `FinalCTA.tsx`, `Navbar.tsx`

**Interfaces:**
- Consumes: `track` da Task 2.

- [ ] **Step 1: Evento de visita com origem**

Em `src/routes/index.tsx`, dentro do componente `Index`:

```tsx
import { useEffect } from 'react';
import { track } from '@/lib/analytics/client';

// dentro do componente:
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    track({
      name: 'landing_view',
      params: {
        utm_source: q.get('utm_source') ?? undefined,
        utm_medium: q.get('utm_medium') ?? undefined,
        utm_campaign: q.get('utm_campaign') ?? undefined,
        ref: q.get('ref') ?? undefined,
      },
    });
  }, []);
```

- [ ] **Step 2: Clique nos CTAs**

Em cada seção que leva ao cadastro, adicionar ao handler do link/botão (o valor de `secao` identifica qual CTA converte):

```tsx
import { track } from '@/lib/analytics/client';

onClick={() => track({ name: 'cta_cadastro_click', params: { secao: 'hero' } })}
```

Valores de `secao` por arquivo: `Hero.tsx` → `'hero'`, `GetStarted.tsx` → `'get_started'`, `FinalCTA.tsx` → `'final_cta'`, `Navbar.tsx` → `'navbar'`.

- [ ] **Step 3: Verificar**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 4: Commit**

```bash
git add src/routes/index.tsx src/landing/sections
git commit -m "feat(analytics): mede visita e cliques de CTA na landing"
```

---

### Task 8: Retorno do KYC

**Files:**
- Modify: `src/routes/onboarding.retorno.tsx`

**Interfaces:**
- Consumes: `track` da Task 2.

- [ ] **Step 1: Medir o desfecho**

No componente, após resolver o status retornado pelo Didit:

```tsx
import { track } from '@/lib/analytics/client';

  useEffect(() => {
    if (!userId) return;
    if (status === 'approved') track({ name: 'kyc_aprovado', params: { user_id: userId } });
    if (status === 'rejected') track({ name: 'kyc_recusado', params: { user_id: userId } });
  }, [status, userId]);
```

Adaptar os nomes `status`/`userId` ao que a rota já expõe — não introduzir estado novo só para medir.

- [ ] **Step 2: Verificar e commitar**

Run: `npx tsc --noEmit`

```bash
git add src/routes/onboarding.retorno.tsx
git commit -m "feat(analytics): mede aprovação e recusa de KYC"
```

---

### Task 9: Measurement Protocol no servidor

**Files:**
- Create: `src/lib/analytics/server.ts`
- Test: `src/lib/analytics/server.test.ts`

**Interfaces:**
- Consumes: `AnalyticsEvent` da Task 1.
- Produces: `trackServer(clientId: string | null, event: AnalyticsEvent): Promise<void>`.

- [ ] **Step 1: Write the failing test**

```ts
// src/lib/analytics/server.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { trackServer } from './server';

describe('trackServer', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, status: 204, text: async () => '' });
    process.env.GA4_MEASUREMENT_ID = 'G-TESTE';
    process.env.GA4_API_SECRET = 'segredo';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GA4_MEASUREMENT_ID;
    delete process.env.GA4_API_SECRET;
  });

  it('monta o payload do Measurement Protocol', async () => {
    await trackServer('123.456', {
      name: 'primeira_venda',
      params: { user_id: 'u-1', value: 49.9, currency: 'BRL' },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('measurement_id=G-TESTE');
    expect(String(url)).toContain('api_secret=segredo');
    const body = JSON.parse((init as { body: string }).body);
    expect(body.client_id).toBe('123.456');
    expect(body.user_id).toBe('u-1');
    expect(body.events[0].name).toBe('primeira_venda');
    expect(body.events[0].params.value).toBe(49.9);
  });

  it('não envia sem GA4_API_SECRET', async () => {
    delete process.env.GA4_API_SECRET;
    await trackServer('123.456', { name: 'primeira_venda', params: { user_id: 'u-1', value: 1, currency: 'BRL' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('não envia sem client_id — o evento seria órfão no GA4', async () => {
    await trackServer(null, { name: 'primeira_venda', params: { user_id: 'u-1', value: 1, currency: 'BRL' } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('não lança quando a rede falha', async () => {
    fetchMock.mockRejectedValue(new Error('rede fora'));
    await expect(
      trackServer('123.456', { name: 'primeira_venda', params: { user_id: 'u-1', value: 1, currency: 'BRL' } }),
    ).resolves.toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/analytics/server.test.ts`
Expected: FAIL — "Failed to resolve import ./server"

- [ ] **Step 3: Write minimal implementation**

```ts
// src/lib/analytics/server.ts
import type { AnalyticsEvent } from './events';

const ENDPOINT = 'https://www.google-analytics.com/mp/collect';

/**
 * Envia ao GA4 um evento que nasceu no servidor — a venda chega por webhook,
 * sem navegador para disparar gtag. O client_id vem de users.ga_client_id e é
 * o que costura a venda à visita original da landing.
 *
 * Nunca lança: analytics não pode derrubar o processamento de um pagamento.
 * Nunca deve ser chamado dentro de transação — é I/O externo.
 */
export async function trackServer(
  clientId: string | null,
  event: AnalyticsEvent,
): Promise<void> {
  const measurementId = process.env.GA4_MEASUREMENT_ID;
  const apiSecret = process.env.GA4_API_SECRET;
  if (!measurementId || !apiSecret) return;
  // Sem client_id o GA4 cria uma sessão órfã, que não se liga a jornada
  // nenhuma — pior que não medir, porque infla o topo do funil.
  if (!clientId) return;

  const userId = 'user_id' in event.params ? String(event.params.user_id) : undefined;

  try {
    const url = `${ENDPOINT}?measurement_id=${encodeURIComponent(measurementId)}&api_secret=${encodeURIComponent(apiSecret)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_id: clientId,
        ...(userId ? { user_id: userId } : {}),
        non_personalized_ads: true,
        events: [{ name: event.name, params: event.params }],
      }),
    });
    if (!res.ok) {
      console.warn('[analytics] MP respondeu', res.status, await res.text().catch(() => ''));
    }
  } catch (e) {
    console.warn('[analytics] falha no Measurement Protocol', e);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/analytics/server.test.ts`
Expected: PASS — 4 testes.

- [ ] **Step 5: Commit**

```bash
git add src/lib/analytics/server.ts src/lib/analytics/server.test.ts
git commit -m "feat(analytics): Measurement Protocol para eventos de servidor"
```

---

### Task 10: Primeira cobrança e primeira venda

**Files:**
- Modify: `src/services/cobranca.ts` (`processCobrancaWebhook`, linhas ~242–300)

**Interfaces:**
- Consumes: `trackServer` da Task 9; `users.gaClientId` da Task 4.

- [ ] **Step 1: Detectar a primeira venda dentro da transação**

`processCobrancaWebhook` já roda em `db.transaction`. Logo após o `update` que marca a cobrança como `paid`, descobrir se esta foi a primeira — e **apenas registrar o dado**, sem disparar nada:

```ts
    // "Primeira venda" = esta cobrança é a mais antiga paga deste usuário.
    // Contar dentro da transação garante leitura consistente; o disparo
    // acontece depois do commit, porque é I/O externo.
    const [{ pagas }] = await tx
      .select({ pagas: sql<number>`count(*)::int` })
      .from(cobrancas)
      .where(and(eq(cobrancas.userId, cob.userId), eq(cobrancas.status, 'paid')));

    const [dono] = await tx
      .select({ gaClientId: users.gaClientId })
      .from(users)
      .where(eq(users.id, cob.userId));

    primeiraVenda = pagas === 1
      ? { clientId: dono?.gaClientId ?? null, userId: cob.userId, valorCents: cob.valorBaseCents }
      : null;
```

Declarar `let primeiraVenda: { clientId: string | null; userId: string; valorCents: number } | null = null;` antes do `db.transaction`, e devolvê-lo no retorno da função junto de `creditedUserId`.

- [ ] **Step 2: Disparar após o commit**

No chamador — `src/lib/payments/onlyup/webhook-handler.ts`, logo após o bloco que trata `r.creditedUserId` — adicionar:

```ts
        if (r.primeiraVenda) {
          const { trackServer } = await import('@/lib/analytics/server');
          await trackServer(r.primeiraVenda.clientId, {
            name: 'primeira_venda',
            params: {
              user_id: r.primeiraVenda.userId,
              value: r.primeiraVenda.valorCents / 100,
              currency: 'BRL',
            },
          });
        }
```

- [ ] **Step 3: Primeira cobrança criada**

No service que cria cobrança (`criarCobranca` em `src/services/cobranca.ts`), aplicar o mesmo padrão: contar cobranças do usuário; se for a primeira, devolver o dado e disparar `primeira_cobranca_criada` fora da transação.

- [ ] **Step 4: Verificar**

Run: `npx tsc --noEmit && npx vitest run src/lib/analytics`
Expected: sem erros de tipo; testes passando.

- [ ] **Step 5: Commit**

```bash
git add src/services/cobranca.ts src/lib/payments/onlyup/webhook-handler.ts
git commit -m "feat(analytics): eventos de primeira cobrança e primeira venda"
```

---

### Task 11: Configuração e documentação

**Files:**
- Modify: `CLAUDE.md`
- Modify: `.env.example` (se existir)

- [ ] **Step 1: Variáveis na Vercel**

```bash
# no navegador (público, entra no bundle):
npx vercel env add VITE_GA4_ID production
# no servidor (Sensitive):
npx vercel env add GA4_MEASUREMENT_ID production
npx vercel env add GA4_API_SECRET production
```

`GA4_API_SECRET` sai de GA4 → Admin → Fluxos de dados → Measurement Protocol API secrets.

- [ ] **Step 2: Documentar no CLAUDE.md**

Adicionar uma seção "Feature: Analytics do funil (GA4)" registrando: os três módulos e suas fronteiras; que a conta nasce no passo 1 e por isso o funil separa pré-conta de pós-conta; que o `client_id` vive em `users.ga_client_id` e é o que costura a venda à landing; que eventos de servidor não passam pelo banner; e que nenhum `gtag` deve aparecer fora de `client.ts`.

- [ ] **Step 3: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: registra a instrumentação de analytics do funil"
```

---

## Self-Review

**Cobertura da spec:** os 11 eventos do dicionário estão cobertos — 1–2 na Task 7, 3–7 e 9 na Task 6, 8 nas Tasks 6 e 8, 10–11 na Task 10. Consent Mode na Task 3, identidade nas Tasks 4 e 5, testes nas Tasks 1, 2 e 9.

**Placeholders:** nenhum "TBD"/"TODO". As Tasks 6, 8 e 10 pedem adaptação a nomes de variáveis existentes (`status`, `userId`, `criarCobranca`) — o mapa de substituições da Task 6 é explícito, e as demais indicam o padrão exato a seguir.

**Consistência de tipos:** `track` (cliente) e `trackServer` (servidor) consomem o mesmo `AnalyticsEvent`. `PASSO_NOMES` mapeia número → `PassoNome`, usado em `cadastro_passo_concluido`. `getGaClientId()` devolve `string | null`, casando com o `z.string().optional()` do `signupFn` via `?? undefined`.
