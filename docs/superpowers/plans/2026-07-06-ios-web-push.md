# Web Push (iOS Safari / PWA) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Disparar uma notificação push de verdade (iOS lock screen / banner) quando um PIX é confirmado, pra quem instalou a LaranjaPay na tela de início do iPhone (PWA) e concedeu permissão — sistema paralelo ao push nativo (Expo) que já existe pro app mobile.

**Architecture:** Web Push é um sistema PARALELO ao Expo push existente (`src/services/push.ts`) — não substitui nada, os dois disparam juntos no mesmo ponto de gatilho. Backend novo: tabela `web_push_subscriptions` + `src/services/web-push.ts` (usa a lib `web-push`, protocolo padrão do browser, chaves VAPID) + duas server functions (`registerWebPushFn`/`unregisterWebPushFn`) autenticadas pela sessão web normal do app (não pelo bearer token de API v2, que é só pra mobile/terceiros). Frontend novo: `manifest.webmanifest` + service worker (`public/sw.js`) + componente `WebPushOptIn` que faz feature-detect e conduz o fluxo de assinatura. Gatilho: `notifyCobrancaPaid` (`src/services/cobranca.ts`), mesmo lugar que já dispara o Expo push hoje.

**Tech Stack:** `web-push` (npm, protocolo Web Push padrão + VAPID, tipos TS inclusos), Service Worker API + Push API (nativos do browser, sem lib client-side), Drizzle/Postgres, TanStack Start `createServerFn`.

## Global Constraints

- **Sistema aditivo, não substitutivo.** O Expo push (`sendPushToUser`, `src/services/push.ts`) continua exatamente como está. Web Push é um canal a mais, pro caso de o usuário estar usando o site como PWA instalado em vez do app nativo.
- **Tudo best-effort.** Toda chamada de envio de Web Push (`sendWebPushToUser`) é envolvida em `try/catch` no ponto de disparo — uma falha (subscription expirada, VAPID mal configurado, rede) nunca pode derrubar o processamento de um webhook de pagamento. Mesmo padrão já usado pro Expo push em `notifyCobrancaPaid` (`src/services/cobranca.ts`, bloco `try { ... sendPushToUser ... } catch (e) { console.error(...) }`).
- **Limites reais da plataforma (documentar, não tentar contornar):** Web Push em iOS só funciona (a) Safari 16.4+, (b) site adicionado à tela de início e rodando em modo standalone (`display-mode: standalone`), (c) usuário concedeu permissão de notificação explicitamente após uma ação de clique (não dá pra pedir permissão automaticamente ao carregar a página). Nenhuma dessas três condições é testável em CI/jsdom — os testes automatizados cobrem só backend (schema/service/serverFn) e a lógica de feature-detect do componente React; o fluxo real (instalar no iPhone, permitir notificação, receber push) é smoke test manual, explicitamente marcado como tal na Task 6.
- **Reaproveitar o ícone já existente.** `public/apple-touch-icon.png` (180×180, já existe) é o ícone usado no manifest — não gerar assets novos pra este plano.
- **Migração de banco não roda sozinha no deploy.** O Vercel deste projeto não aplica migrations do Drizzle automaticamente — depois do deploy é preciso rodar `DATABASE_URL=<url de prod> npx tsx src/db/migrate.ts` manualmente (mesma pegadinha documentada em memória do projeto: coluna/tabela ausente = 500 em produção até rodar a migration).
- Testes de service usam Postgres de teste real (`ensureMigrated`/`truncateAll`/`testDb` de `src/test/db.ts`, `createUser` de `src/test/factories.ts`). Testes de componente React usam `@vitest-environment jsdom` + `@testing-library/react`. Testes de wiring usam `vi.mock('@/services/web-push', ...)` — mesmo padrão de `vi.mock('@/lib/email/send', ...)` já usado em `src/services/cobranca-envio.test.ts`.

---

### Task 1: Schema `web_push_subscriptions`

**Files:**
- Create: `src/db/schema/web-push-subscriptions.ts`
- Modify: `src/db/schema/index.ts`

**Interfaces:**
- Produces: `export const webPushSubscriptions` (tabela Drizzle), `export type WebPushSubscription = typeof webPushSubscriptions.$inferSelect` — usados pela Task 2.

- [ ] **Step 1: Criar o schema**

Criar `src/db/schema/web-push-subscriptions.ts`:

```ts
// src/db/schema/web-push-subscriptions.ts
import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core';
import { users } from './users';

/** Assinatura de Web Push (protocolo padrão do browser, RFC 8030) por usuário — um
 *  usuário pode ter N assinaturas (uma por aparelho/instalação de PWA). `endpoint` é
 *  único porque `saveSubscription` faz upsert por ele (reinstalar o PWA ou reconceder
 *  permissão no mesmo aparelho reaproveita a linha, nunca duplica). `p256dh`/`auth` são
 *  as chaves de criptografia da assinatura, exigidas pelo protocolo Web Push. */
export const webPushSubscriptions = pgTable('web_push_subscriptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type WebPushSubscription = typeof webPushSubscriptions.$inferSelect;
```

- [ ] **Step 2: Exportar no barrel de schema**

Em `src/db/schema/index.ts`, adicionar (mesma linha de padrão de `export * from './push-tokens';`, linha 48):

```ts
export * from './web-push-subscriptions';
```

- [ ] **Step 3: Gerar a migration**

Run: `npm run generate`
Expected: gera um arquivo novo em `drizzle/` (ou pasta de migrations do projeto) criando a tabela `web_push_subscriptions` com as colunas acima.

- [ ] **Step 4: Aplicar a migration no banco de teste/dev local**

Run: `npm run migrate`
Expected: roda sem erro, tabela `web_push_subscriptions` criada.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 6: Commit**

```bash
git add src/db/schema/web-push-subscriptions.ts src/db/schema/index.ts drizzle/
git commit -m "feat(web-push): adiciona schema web_push_subscriptions"
```

---

### Task 2: Service `src/services/web-push.ts`

**Files:**
- Create: `src/services/web-push.ts`
- Test: `src/services/web-push.test.ts`
- Modify: `package.json` (dependência `web-push`)

**Interfaces:**
- Consumes: `webPushSubscriptions` (Task 1).
- Produces: `export interface WebPushSubscriptionInput { endpoint: string; keys: { p256dh: string; auth: string } }`, `export async function saveSubscription(db: DB, userId: string, sub: WebPushSubscriptionInput): Promise<void>`, `export async function removeSubscription(db: DB, userId: string, endpoint: string): Promise<void>`, `export async function sendWebPushToUser(db: DB, userId: string, title: string, body: string, data?: Record<string, string>): Promise<void>` — usados pelas Tasks 3 e 6.

- [ ] **Step 1: Instalar a dependência**

Run: `npm install web-push`
Expected: `web-push` aparece em `package.json` (`dependencies`). A lib já inclui seus próprios tipos TypeScript — não é preciso instalar `@types/web-push`.

- [ ] **Step 2: Escrever os testes de `saveSubscription`/`removeSubscription` (falhando — módulo não existe)**

Criar `src/services/web-push.test.ts`:

```ts
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { webPushSubscriptions } from '@/db/schema';
import { saveSubscription, removeSubscription, sendWebPushToUser } from './web-push';

describe('web-push service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('saveSubscription insere uma assinatura nova', async () => {
    const { user } = await createUser({});
    await saveSubscription(testDb, user.id, {
      endpoint: 'https://web.push.apple.com/abc123',
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
    });
    const rows = await testDb.select().from(webPushSubscriptions).where(eq(webPushSubscriptions.userId, user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].endpoint).toBe('https://web.push.apple.com/abc123');
  });

  it('saveSubscription faz upsert por endpoint (reinstalar não duplica)', async () => {
    const { user } = await createUser({});
    const sub = { endpoint: 'https://web.push.apple.com/dup', keys: { p256dh: 'k1', auth: 'a1' } };
    await saveSubscription(testDb, user.id, sub);
    await saveSubscription(testDb, user.id, { ...sub, keys: { p256dh: 'k2', auth: 'a2' } });
    const rows = await testDb.select().from(webPushSubscriptions).where(eq(webPushSubscriptions.endpoint, sub.endpoint));
    expect(rows).toHaveLength(1);
    expect(rows[0].p256dh).toBe('k2');
  });

  it('removeSubscription remove só a assinatura do próprio usuário', async () => {
    const { user: userA } = await createUser({});
    const { user: userB } = await createUser({});
    await saveSubscription(testDb, userA.id, { endpoint: 'https://x/a', keys: { p256dh: 'p', auth: 'a' } });
    await saveSubscription(testDb, userB.id, { endpoint: 'https://x/b', keys: { p256dh: 'p', auth: 'a' } });

    await removeSubscription(testDb, userA.id, 'https://x/a');

    const remaining = await testDb.select().from(webPushSubscriptions);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].userId).toBe(userB.id);
  });
});
```

- [ ] **Step 3: Rodar e confirmar que falha**

Run: `npx vitest run src/services/web-push.test.ts`
Expected: FAIL — `Cannot find module './web-push'`.

- [ ] **Step 4: Implementar `saveSubscription`/`removeSubscription`**

Criar `src/services/web-push.ts` (início do arquivo, sem a parte de envio ainda):

```ts
import { eq, and } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { webPushSubscriptions } from '@/db/schema';

export interface WebPushSubscriptionInput {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Registra (ou atualiza) uma assinatura de Web Push pro usuário. Upsert por
 *  `endpoint` — reinstalar o PWA ou reconceder permissão no mesmo aparelho reaproveita
 *  a linha em vez de duplicar (mesmo raciocínio de `registerPushToken` pro Expo). */
export async function saveSubscription(db: DB, userId: string, sub: WebPushSubscriptionInput): Promise<void> {
  await db
    .insert(webPushSubscriptions)
    .values({ userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth })
    .onConflictDoUpdate({
      target: webPushSubscriptions.endpoint,
      set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
    });
}

/** Remove uma assinatura do usuário (ex.: usuário desativou notificações no navegador). */
export async function removeSubscription(db: DB, userId: string, endpoint: string): Promise<void> {
  await db
    .delete(webPushSubscriptions)
    .where(and(eq(webPushSubscriptions.userId, userId), eq(webPushSubscriptions.endpoint, endpoint)));
}
```

- [ ] **Step 5: Rodar e confirmar que os 3 testes de save/remove passam**

Run: `npx vitest run src/services/web-push.test.ts`
Expected: 3 PASS, 1 FAIL (o teste de `sendWebPushToUser`, ainda não implementado — se você já colocou esse teste no Step 2, pule pro Step 6; senão adicione-o agora antes de prosseguir).

- [ ] **Step 6: Escrever o teste de `sendWebPushToUser` (falhando)**

Adicionar a `src/services/web-push.test.ts`, no topo do arquivo (mock do módulo `web-push` — sem bater na API real do navegador/Apple):

```ts
vi.mock('web-push', () => ({
  default: {
    setVapidDetails: vi.fn(),
    sendNotification: vi.fn().mockResolvedValue(undefined),
  },
}));
```

E os testes (dentro do `describe` já existente):

```ts
it('sendWebPushToUser não faz nada se o usuário não tem assinatura', async () => {
  const { user } = await createUser({});
  const webpush = await import('web-push');
  await sendWebPushToUser(testDb, user.id, 'Título', 'Corpo');
  expect(webpush.default.sendNotification).not.toHaveBeenCalled();
});

it('sendWebPushToUser envia pra todas as assinaturas do usuário', async () => {
  const { user } = await createUser({});
  await saveSubscription(testDb, user.id, { endpoint: 'https://x/1', keys: { p256dh: 'p1', auth: 'a1' } });
  await saveSubscription(testDb, user.id, { endpoint: 'https://x/2', keys: { p256dh: 'p2', auth: 'a2' } });

  const webpush = await import('web-push');
  vi.mocked(webpush.default.sendNotification).mockClear();
  await sendWebPushToUser(testDb, user.id, 'PIX recebido', 'Você recebeu R$ 50,00');

  expect(webpush.default.sendNotification).toHaveBeenCalledTimes(2);
});

it('sendWebPushToUser remove a assinatura quando o provedor retorna 410 (expirada)', async () => {
  const { user } = await createUser({});
  await saveSubscription(testDb, user.id, { endpoint: 'https://x/dead', keys: { p256dh: 'p', auth: 'a' } });

  const webpush = await import('web-push');
  vi.mocked(webpush.default.sendNotification).mockRejectedValueOnce({ statusCode: 410 });

  await sendWebPushToUser(testDb, user.id, 'Título', 'Corpo');

  const rows = await testDb.select().from(webPushSubscriptions).where(eq(webPushSubscriptions.userId, user.id));
  expect(rows).toHaveLength(0);
});

it('sendWebPushToUser nunca lança mesmo se o envio falhar por outro motivo', async () => {
  const { user } = await createUser({});
  await saveSubscription(testDb, user.id, { endpoint: 'https://x/err', keys: { p256dh: 'p', auth: 'a' } });

  const webpush = await import('web-push');
  vi.mocked(webpush.default.sendNotification).mockRejectedValueOnce(new Error('rede fora'));

  await expect(sendWebPushToUser(testDb, user.id, 'Título', 'Corpo')).resolves.toBeUndefined();
});
```

- [ ] **Step 7: Rodar e confirmar que falha**

Run: `npx vitest run src/services/web-push.test.ts`
Expected: FAIL — `sendWebPushToUser is not exported`.

- [ ] **Step 8: Implementar `sendWebPushToUser`**

Adicionar ao final de `src/services/web-push.ts`:

```ts
function getVapidDetails() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT ?? 'mailto:suporte@laranja.site';
  if (!publicKey || !privateKey) return null;
  return { subject, publicKey, privateKey };
}

/** Dispara uma push notification pra TODOS os aparelhos com Web Push registrados do
 *  usuário (protocolo Web Push padrão — cobre PWA instalado no iOS/Android/desktop).
 *  Best-effort: chamadores nos pontos de confirmação de pagamento envolvem esta função
 *  em try/catch pra garantir que uma falha (subscription expirada, VAPID ausente, rede)
 *  NUNCA derruba o fluxo de pagamento. Limpeza automática: quando o provedor responde
 *  404 ou 410 (subscription expirada/revogada — contrato do protocolo Web Push, RFC
 *  8030), a linha correspondente é deletada da tabela. */
export async function sendWebPushToUser(
  db: DB,
  userId: string,
  title: string,
  body: string,
  data?: Record<string, string>,
): Promise<void> {
  const vapid = getVapidDetails();
  if (!vapid) {
    console.warn('[web-push] VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY ausentes — envio pulado');
    return;
  }

  const subs = await db.select().from(webPushSubscriptions).where(eq(webPushSubscriptions.userId, userId));
  if (subs.length === 0) return;

  const webpush = (await import('web-push')).default;
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const payload = JSON.stringify({ title, body, ...(data ? { data } : {}) });

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload,
      );
    } catch (err) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await db.delete(webPushSubscriptions).where(eq(webPushSubscriptions.endpoint, sub.endpoint));
      } else {
        console.error('[web-push] falha ao enviar', { endpoint: sub.endpoint, erro: String(err) });
      }
    }
  }
}
```

- [ ] **Step 9: Rodar e confirmar que todos os testes passam**

Run: `npx vitest run src/services/web-push.test.ts`
Expected: PASS (7 testes no total).

- [ ] **Step 10: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 11: Commit**

```bash
git add package.json package-lock.json src/services/web-push.ts src/services/web-push.test.ts
git commit -m "feat(web-push): adiciona service de assinatura e envio via VAPID"
```

---

### Task 3: Server functions `registerWebPushFn`/`unregisterWebPushFn`

**Files:**
- Create: `src/lib/api/web-push.functions.ts`

**Interfaces:**
- Consumes: `saveSubscription`, `removeSubscription` (Task 2), `authMiddleware` (`src/lib/auth-middleware.ts`, já existe — injeta `context.userId`).
- Produces: `export const registerWebPushFn`, `export const unregisterWebPushFn` (TanStack Start server functions) — usados pela Task 5.

Nota: server functions do TanStack Start (`createServerFn`) não são chamáveis diretamente em teste Node sem a transformação babel do framework (mesmo motivo documentado em `src/lib/api/envio.functions.test.ts:15-19` e replicado no plano de email, `docs/superpowers/plans/2026-07-06-email-system.md`). Por isso esta task não tem teste próprio de arquivo — a lógica de negócio real (`saveSubscription`/`removeSubscription`) já foi testada na Task 2; aqui só existe roteamento fino.

- [ ] **Step 1: Implementar as duas server functions**

Criar `src/lib/api/web-push.functions.ts`:

```ts
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { authMiddleware } from '@/lib/auth-middleware';

export const registerWebPushFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { saveSubscription } = await import('@/services/web-push');
    await saveSubscription(getDb(), context.userId, data);
    return { registered: true };
  });

export const unregisterWebPushFn = createServerFn({ method: 'POST' })
  .middleware([authMiddleware])
  .inputValidator(z.object({ endpoint: z.string().url() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import('@/lib/server/db.server');
    const { removeSubscription } = await import('@/services/web-push');
    await removeSubscription(getDb(), context.userId, data.endpoint);
    return { removed: true };
  });
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 3: Commit**

```bash
git add src/lib/api/web-push.functions.ts
git commit -m "feat(web-push): adiciona server functions de registro/remoção de assinatura"
```

---

### Task 4: Manifest + Service Worker + tags no `<head>`

**Files:**
- Create: `public/manifest.webmanifest`
- Create: `public/sw.js`
- Modify: `src/routes/__root.tsx`

**Interfaces:**
- Nenhuma interface de código — só arquivos estáticos servidos por `public/` e tags de `head()` já usadas por `src/routes/__root.tsx:76-107`.

- [ ] **Step 1: Criar o manifest**

Criar `public/manifest.webmanifest`:

```json
{
  "name": "LaranjaPay",
  "short_name": "LaranjaPay",
  "start_url": "/app",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#E25A12",
  "icons": [
    {
      "src": "/apple-touch-icon.png",
      "sizes": "180x180",
      "type": "image/png",
      "purpose": "any"
    }
  ]
}
```

- [ ] **Step 2: Criar o service worker**

Criar `public/sw.js`:

```js
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'LaranjaPay', body: event.data.text() };
  }
  const title = payload.title || 'LaranjaPay';
  const options = {
    body: payload.body || '',
    icon: '/apple-touch-icon.png',
    badge: '/apple-touch-icon.png',
    data: payload.data || {},
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes('/app') && 'focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('/app');
    }),
  );
});
```

- [ ] **Step 3: Adicionar as tags no `<head>`**

Em `src/routes/__root.tsx`, dentro de `head: () => ({ meta: [...], links: [...] })` (linhas 76-107):

Adicionar ao array `meta` (depois de `{ name: "viewport", ... }`):

```ts
{ name: "apple-mobile-web-app-capable", content: "yes" },
{ name: "apple-mobile-web-app-status-bar-style", content: "default" },
{ name: "apple-mobile-web-app-title", content: "LaranjaPay" },
{ name: "theme-color", content: "#E25A12" },
```

Adicionar ao array `links` (depois de `{ rel: "apple-touch-icon", href: "/apple-touch-icon.png" }`):

```ts
{ rel: "manifest", href: "/manifest.webmanifest" },
```

- [ ] **Step 4: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 5: Confirmar visualmente com o app rodando**

Run: `npm run dev` (comando de dev do projeto), abrir `/app` no browser, inspecionar o `<head>` renderizado e confirmar a presença de `<link rel="manifest" href="/manifest.webmanifest">` e das metas apple. Acessar `http://localhost:<porta>/manifest.webmanifest` diretamente e confirmar que retorna o JSON válido; acessar `/sw.js` e confirmar que retorna o JS.

- [ ] **Step 6: Commit**

```bash
git add public/manifest.webmanifest public/sw.js src/routes/__root.tsx
git commit -m "feat(web-push): adiciona manifest, service worker e tags de PWA no head"
```

---

### Task 5: Componente `WebPushOptIn`

**Files:**
- Create: `src/components/app/WebPushOptIn.tsx`
- Test: `src/components/app/WebPushOptIn.test.tsx`

**Interfaces:**
- Consumes: `registerWebPushFn`, `unregisterWebPushFn` (Task 3).
- Produces: `export function WebPushOptIn(): JSX.Element | null` — componente autocontido, pronto pra ser incluído em qualquer página do app (ex.: `/app` ou uma página de configurações).

- [ ] **Step 1: Escrever os testes de feature-detect (falhando — componente não existe)**

Criar `src/components/app/WebPushOptIn.test.tsx`:

```tsx
// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { WebPushOptIn } from './WebPushOptIn';

vi.mock('@/lib/api/web-push.functions', () => ({
  registerWebPushFn: vi.fn().mockResolvedValue({ registered: true }),
  unregisterWebPushFn: vi.fn().mockResolvedValue({ removed: true }),
}));

afterEach(() => cleanup());

function mockMatchMedia(standalone: boolean) {
  vi.stubGlobal('matchMedia', vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('standalone') ? standalone : false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
}

describe('WebPushOptIn', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('não renderiza nada se o browser não suporta Service Worker/Push', () => {
    mockMatchMedia(true);
    // @ts-expect-error simula browser sem suporte, removendo a API do objeto global de teste
    delete (globalThis.navigator as { serviceWorker?: unknown }).serviceWorker;
    const { container } = render(<WebPushOptIn />);
    expect(container.firstChild).toBeNull();
  });

  it('mostra instrução de instalar na tela de início quando não está em modo standalone', () => {
    mockMatchMedia(false);
    Object.defineProperty(globalThis.navigator, 'serviceWorker', { value: {}, configurable: true });
    (globalThis as unknown as { PushManager: unknown }).PushManager = function () {};
    render(<WebPushOptIn />);
    expect(screen.getByText(/adicione.*tela de início/i)).toBeTruthy();
  });

  it('mostra o botão de ativar notificações quando standalone + suporte presente', () => {
    mockMatchMedia(true);
    Object.defineProperty(globalThis.navigator, 'serviceWorker', { value: {}, configurable: true });
    (globalThis as unknown as { PushManager: unknown }).PushManager = function () {};
    render(<WebPushOptIn />);
    expect(screen.getByRole('button', { name: /ativar notificações/i })).toBeTruthy();
  });
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/components/app/WebPushOptIn.test.tsx`
Expected: FAIL — `Cannot find module './WebPushOptIn'`.

- [ ] **Step 3: Implementar o componente**

Criar `src/components/app/WebPushOptIn.tsx`:

```tsx
import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { registerWebPushFn, unregisterWebPushFn } from "@/lib/api/web-push.functions";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

type Support = "unsupported" | "not-installed" | "ready" | "subscribed";

export function WebPushOptIn() {
  const [state, setState] = useState<Support>("unsupported");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hasApis = "serviceWorker" in navigator && "PushManager" in window;
    if (!hasApis) {
      setState("unsupported");
      return;
    }
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches;
    if (!isStandalone) {
      setState("not-installed");
      return;
    }
    setState("ready");
  }, []);

  const handleEnable = async () => {
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setBusy(false);
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
      const json = subscription.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      await registerWebPushFn({ data: { endpoint: json.endpoint, keys: json.keys } });
      setState("subscribed");
    } finally {
      setBusy(false);
    }
  };

  if (state === "unsupported") return null;

  if (state === "not-installed") {
    return (
      <div className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
        Para receber notificações de PIX no iPhone, adicione a LaranjaPay à tela de início
        (Compartilhar → Adicionar à Tela de Início) e abra por lá.
      </div>
    );
  }

  if (state === "subscribed") {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-4 text-sm text-foreground">
        <BellRing className="h-4 w-4 text-lp-orange-deep" /> Notificações ativadas.
      </div>
    );
  }

  return (
    <button
      onClick={handleEnable}
      disabled={busy}
      className="flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50"
    >
      <BellRing className="h-4 w-4 text-lp-orange-deep" /> Ativar notificações
    </button>
  );
}
```

Nota: `import.meta.env.VITE_VAPID_PUBLIC_KEY` exige que a chave pública VAPID também seja exposta como env var prefixada `VITE_` (Vite só expõe ao client vars com esse prefixo) — ver Task 7, que configura tanto `VAPID_PUBLIC_KEY` (server) quanto `VITE_VAPID_PUBLIC_KEY` (client, mesmo valor).

- [ ] **Step 4: Rodar e confirmar que os 3 testes passam**

Run: `npx vitest run src/components/app/WebPushOptIn.test.tsx`
Expected: PASS.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 6: Encaixar o componente em alguma página do app (ex.: `/app`, perto do fim da home)**

Em `src/routes/app.index.tsx`, importar e renderizar `<WebPushOptIn />` em algum ponto razoável do JSX (ex.: logo abaixo do bloco de "Atividade recente" — não precisa ser um lugar de destaque, é uma opção discreta de ativar notificação).

- [ ] **Step 7: Commit**

```bash
git add src/components/app/WebPushOptIn.tsx src/components/app/WebPushOptIn.test.tsx src/routes/app.index.tsx
git commit -m "feat(web-push): adiciona componente de opt-in de notificacoes"
```

---

### Task 6: Wiring do gatilho — disparar Web Push junto do Expo push

**Files:**
- Modify: `src/services/cobranca.ts`
- Modify: `src/services/cobranca.test.ts`

**Interfaces:**
- Consumes: `sendWebPushToUser` (Task 2).

- [ ] **Step 1: Escrever o teste de wiring (falhando)**

Em `src/services/cobranca.test.ts`, adicionar ao `vi.mock` já existente de push (se `@/services/push` já estiver mockado no arquivo, adicionar `@/services/web-push` como um mock separado; senão criar):

```ts
vi.mock('@/services/web-push', () => ({
  sendWebPushToUser: vi.fn().mockResolvedValue(undefined),
}));
```

Teste (no `describe` de `notifyCobrancaPaid`, seguindo o mesmo setup do teste existente que verifica o Expo push — cobrança já paga, `notifyCobrancaPaid(testDb, cob.id)`):

```ts
it('dispara sendWebPushToUser best-effort junto do Expo push', async () => {
  vi.clearAllMocks();
  const { sendWebPushToUser } = await import('@/services/web-push');
  const { user } = await createUser({ saldo: 0 });
  const bspay = createMockGgpix();
  const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });
  await processCobrancaWebhook(testDb, {
    providerEventId: 'evt-webpush-1', externalId: cob.id, status: 'PAID', contraparte: 'Pagador Y',
  });

  await notifyCobrancaPaid(testDb, cob.id);

  expect(sendWebPushToUser).toHaveBeenCalledWith(testDb, user.id, 'PIX recebido', expect.stringContaining('Pagador Y'));
});
```

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npx vitest run src/services/cobranca.test.ts`
Expected: FAIL — `sendWebPushToUser` nunca chamado.

- [ ] **Step 3: Ligar `sendWebPushToUser` em `notifyCobrancaPaid`**

Em `src/services/cobranca.ts`, dentro do bloco try/catch que já chama `sendPushToUser` (função `notifyCobrancaPaid`):

```ts
  try {
    const { sendPushToUser } = await import('@/services/push');
    let contraparte = 'alguém';
    if (cob.transacaoId) {
      const [tx] = await db
        .select({ contraparte: transacoes.contraparte })
        .from(transacoes)
        .where(eq(transacoes.id, cob.transacaoId));
      if (tx?.contraparte) contraparte = tx.contraparte;
    }
    const titulo = 'PIX recebido';
    const mensagem = `Você recebeu ${formatBRL(cob.valorBaseCents)} de ${contraparte}`;
    await sendPushToUser(db, cob.userId, titulo, mensagem);
    const { sendWebPushToUser } = await import('@/services/web-push');
    await sendWebPushToUser(db, cob.userId, titulo, mensagem);
  } catch (e) {
    console.error('[notifyCobrancaPaid] push falhou', e);
  }
```

(A mudança real: extrair `titulo`/`mensagem` pra variáveis reaproveitadas pelos dois envios, e adicionar a chamada de `sendWebPushToUser` logo depois de `sendPushToUser`, dentro do mesmo try/catch.)

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run src/services/cobranca.test.ts`
Expected: PASS (incluindo o teste pré-existente do Expo push, que não deve quebrar).

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 6: Commit**

```bash
git add src/services/cobranca.ts src/services/cobranca.test.ts
git commit -m "feat(web-push): dispara Web Push junto do Expo push ao confirmar PIX"
```

---

### Task 7: VAPID keys + Deploy

**Files:** nenhum arquivo de código — configuração de ambiente + operação de deploy.

- [ ] **Step 1: Gerar o par de chaves VAPID**

Run: `npx web-push generate-vapid-keys`
Expected: imprime `Public Key` e `Private Key` (strings base64url).

- [ ] **Step 2: Configurar as env vars em produção**

Run (substituindo pelos valores gerados no Step 1):
```bash
vercel env add VAPID_PUBLIC_KEY production
vercel env add VAPID_PRIVATE_KEY production
vercel env add VAPID_SUBJECT production   # valor: mailto:suporte@laranja.site
vercel env add VITE_VAPID_PUBLIC_KEY production   # MESMO valor da public key acima — client precisa do prefixo VITE_
```

- [ ] **Step 3: Rodar a suíte completa antes de subir**

Run: `npx tsc --noEmit && npx vitest run`
Expected: sem erros de tipo, todos os testes com DB disponível passando.

- [ ] **Step 4: Deploy**

Run: `vercel --prod --yes --archive=tgz`

- [ ] **Step 5: Rodar a migration em produção**

Run: `DATABASE_URL=<connection string de produção, ver painel Neon/Vercel> npx tsx src/db/migrate.ts`
Expected: roda sem erro — cria a tabela `web_push_subscriptions` em produção (o deploy do Vercel NÃO faz isso sozinho).

- [ ] **Step 6: Smoke test manual (não automatizável)**

Num iPhone real: abrir `https://api.laranja.site` (ou domínio do app) no Safari, tocar em Compartilhar → Adicionar à Tela de Início, abrir pelo ícone instalado, tocar em "Ativar notificações" no widget novo, conceder permissão quando o Safari perguntar. Fazer um PIX de teste pra essa conta e confirmar que a notificação chega no aparelho (banner/lock screen).
