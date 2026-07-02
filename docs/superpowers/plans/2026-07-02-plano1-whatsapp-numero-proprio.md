# Plano 1 — WhatsApp com Número Próprio do Usuário (BYON) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Usuário conecta o PRÓPRIO número de WhatsApp (escaneando QR) e passa a enviar cobranças por ele, com taxa diferenciada (taxa X pelo número da plataforma, taxa Y pelo número próprio), tudo configurável no painel admin.

**Architecture:** O serviço Baileys que hoje roda no EC2 (`3.23.192.149:3000`, systemd `whatsapp-cobranca`, código-fonte espelhado em `scratchpad/whatsapp-service/index.js` — mover para o repo em `whatsapp-service/`) vira um gerenciador MULTI-SESSÃO: cada usuário tem uma sessão Baileys própria (pasta `auth_info/<sessionId>/`), com endpoints por sessão. O app LaranjaPay (Vercel) ganha tabela `user_whatsapp_numbers`, página de conexão com QR, e o fluxo "Cobrar por WhatsApp" passa a rotear pelo número do usuário quando conectado. Fees: nova tabela `whatsapp_fee_config` (admin-configurável) aplicada em cima do fee normal de cash-in.

**Tech Stack:** Node 20 + Baileys `^7.0.0-rc13` + Express (EC2), TanStack Start + Drizzle + Postgres (Vercel), migrations SQL manuais (drizzle-kit generate está quebrado — journal drift conhecido, NÃO tentar consertar).

## Global Constraints

- Migrations: SQL manual em `migrations/NNNN_*.sql` + entrada manual em `migrations/meta/_journal.json` (script python preservando indentação com tab). Padrão: ver `migrations/0045_cobranca_whatsapp.sql`.
- Testes: Vitest com Postgres real (`DATABASE_URL_TEST=postgresql://postgres:postgres@localhost:5432/ultrapay_test`, container docker `ultrapay-test-pg`). 1 falha pré-existente conhecida e aceitável: `getOnlyUpToken lança em resposta não-2xx`.
- Nunca chamar o serviço WhatsApp real em teste — mock de fetch.
- Env vars: `WHATSAPP_SERVICE_URL` e `WHATSAPP_SERVICE_API_KEY` já existem (prod + `.env.local`).
- Deploy contínuo: cada task que termina verde pode ir pra prod (`vercel --prod` + migration manual via script tsx). NÃO esperar o plano inteiro.
- Rate limit existente (1 cobrança/5min por usuário) permanece válido para ambos os modos.

## Estrutura de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `whatsapp-service/index.js` (NOVO no repo, deployado no EC2) | Serviço multi-sessão Baileys |
| `whatsapp-service/sessions.js` (NOVO) | Gerência de sessões (criar, restaurar no boot, destruir) |
| `migrations/0047_user_whatsapp_numbers.sql` | Tabela de números conectados + fee config |
| `src/db/schema/user-whatsapp.ts` (NOVO) | Schema Drizzle das 2 tabelas |
| `src/services/user-whatsapp.ts` (NOVO) | CRUD sessão do usuário + resolução de qual número usar |
| `src/services/whatsapp-fee.ts` (NOVO) | Resolução da taxa diferenciada |
| `src/lib/api/user-whatsapp.functions.ts` (NOVO) | Server functions (conectar, status, desconectar) |
| `src/routes/app.config.whatsapp.tsx` (NOVO) | Página de conexão do número próprio (QR + status) |
| `src/lib/api/cobranca-whatsapp.functions.ts` (MODIFICAR) | Roteia envio pela sessão do usuário quando conectada + aplica fee correto |
| `src/routes/admin.taxas-whatsapp.tsx` (NOVO) | Painel admin das duas taxas |
| `src/lib/api/admin-whatsapp-fee.functions.ts` (NOVO) | Server functions admin |

---

### Task 1: Serviço EC2 multi-sessão

**Files:**
- Create: `whatsapp-service/index.js`, `whatsapp-service/sessions.js`, `whatsapp-service/package.json`, `whatsapp-service/README.md`
- O código atual do serviço (single-session) está em produção no EC2 em `/home/ec2-user/whatsapp-service/index.js`. Copiá-lo para o repo primeiro (`scp`), commitar como baseline, depois refatorar.

**Interfaces (Produces):**
- `POST /sessions` body `{ sessionId: string }` → `{ ok: true }` (cria sessão; sessão `"platform"` é a default, restaurada no boot)
- `GET /sessions/:sessionId/status` → `{ status: 'connected'|'connecting'|'qr_pending'|'disconnected'|'not_found' }`
- `GET /sessions/:sessionId/qr` → PNG do QR (404 se não houver QR pendente)
- `DELETE /sessions/:sessionId` → `{ ok: true }` (logout + apaga `auth_info/<sessionId>/`)
- `POST /send` body `{ sessionId?: string, phone, message?, imageUrl?, caption? }` → default `sessionId: "platform"`. Mantém `resolveJid` via `onWhatsApp()` (fix do 9º dígito — NÃO regredir).
- Todos exceto `/health` exigem header `x-api-key`.

- [ ] **Step 1:** `scp` do `index.js` atual do EC2 pro repo, commit baseline `chore(whatsapp-service): importa serviço atual pro repo`.
- [ ] **Step 2:** Escrever `sessions.js`:

```js
// sessions.js — mapa sessionId -> { sock, status, latestQr }
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('baileys');
const pino = require('pino');
const fs = require('fs');
const path = require('path');

const AUTH_ROOT = process.env.AUTH_ROOT || './auth_sessions';
const sessions = new Map();
const logger = pino({ level: 'warn' });

async function startSession(sessionId) {
  const dir = path.join(AUTH_ROOT, sessionId);
  fs.mkdirSync(dir, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(dir);
  const sock = makeWASocket({ auth: state, logger, printQRInTerminal: false });
  const entry = { sock, status: 'connecting', latestQr: null };
  sessions.set(sessionId, entry);
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', (u) => {
    if (u.qr) { entry.latestQr = u.qr; entry.status = 'qr_pending'; }
    if (u.connection === 'open') { entry.latestQr = null; entry.status = 'connected'; }
    if (u.connection === 'close') {
      entry.status = 'disconnected';
      const code = u.lastDisconnect?.error?.output?.statusCode;
      if (code !== DisconnectReason.loggedOut) setTimeout(() => startSession(sessionId), 3000);
      else sessions.delete(sessionId); // deslogado: exige re-parear
    }
  });
  return entry;
}

async function destroySession(sessionId) {
  const entry = sessions.get(sessionId);
  if (entry) { try { await entry.sock.logout(); } catch {} sessions.delete(sessionId); }
  fs.rmSync(path.join(AUTH_ROOT, sessionId), { recursive: true, force: true });
}

function getSession(sessionId) { return sessions.get(sessionId) ?? null; }
function listPersistedSessions() {
  if (!fs.existsSync(AUTH_ROOT)) return [];
  return fs.readdirSync(AUTH_ROOT).filter((d) => fs.existsSync(path.join(AUTH_ROOT, d, 'creds.json')));
}
module.exports = { startSession, destroySession, getSession, listPersistedSessions };
```

- [ ] **Step 3:** Refatorar `index.js` para usar `sessions.js`: no boot, `listPersistedSessions().forEach(startSession)`; migrar a pasta antiga `auth_info/` → `auth_sessions/platform/` (script de migração one-shot no boot: `if exists auth_info && !exists auth_sessions/platform: rename`). Endpoints conforme Interfaces acima. `/send` sem `sessionId` usa `"platform"`.
- [ ] **Step 4:** Teste local do serviço (sem parear): `node index.js` com `API_KEY=test`, `curl localhost:3000/health` → `{"sessions":{"platform":"connecting"}}` (ou similar); `curl -X POST localhost:3000/sessions -H 'x-api-key: test' -d '{"sessionId":"u-teste"}'` → 200; `GET /sessions/u-teste/status` → `qr_pending` em ~5s.
- [ ] **Step 5:** Deploy no EC2: `scp` dos arquivos, `ssh` + `npm install` + `sudo systemctl restart whatsapp-cobranca`. Verificar `curl http://3.23.192.149:3000/health` e que a sessão `platform` reconectou (sessão persistida migrada). **Atenção:** cuidado com `pkill -f` no EC2 — usar padrão `'[n]ode index.js'` (auto-match mata a própria sessão SSH; bug já visto).
- [ ] **Step 6:** Testar envio real pela sessão platform (`POST /send` sem sessionId, phone `5511952029464`) — confirmar entrega antes de seguir.
- [ ] **Step 7:** Commit `feat(whatsapp-service): multi-sessão com sessão platform default`.

### Task 2: Schema + migration das tabelas

**Files:**
- Create: `migrations/0047_user_whatsapp_numbers.sql`, `src/db/schema/user-whatsapp.ts`
- Modify: `src/db/schema/index.ts` (exportar novo schema)

**Interfaces (Produces):** tabelas `user_whatsapp_numbers` e `whatsapp_fee_config`; tipos `UserWhatsappNumber`, `WhatsappFeeConfig`.

- [ ] **Step 1:** Migration:

```sql
CREATE TABLE IF NOT EXISTS "user_whatsapp_numbers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id") UNIQUE,
  "session_id" text NOT NULL UNIQUE,          -- ex.: 'u-<userId>'
  "phone_display" text,                       -- número detectado após parear (informativo)
  "status" text NOT NULL DEFAULT 'pending',   -- pending | connected | disconnected
  "connected_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

-- Taxa adicional (em bps + fixo) aplicada por cima do fee de cash-in normal,
-- diferenciada por origem do número. Linha única id='global'.
CREATE TABLE IF NOT EXISTS "whatsapp_fee_config" (
  "id" text PRIMARY KEY DEFAULT 'global',
  "platform_number_percent_bps" integer NOT NULL DEFAULT 0,
  "platform_number_fixed_cents" integer NOT NULL DEFAULT 0,
  "own_number_percent_bps" integer NOT NULL DEFAULT 0,
  "own_number_fixed_cents" integer NOT NULL DEFAULT 0,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
INSERT INTO "whatsapp_fee_config" ("id") VALUES ('global') ON CONFLICT DO NOTHING;
```

- [ ] **Step 2:** Schema Drizzle espelhando (bigint mode number não é preciso aqui — integer basta pra bps/cents de config). Journal: script python append `idx` seguinte, tag `0047_user_whatsapp_numbers`.
- [ ] **Step 3:** `DATABASE_URL_TEST=... npx vitest run src/test/db.smoke.test.ts` — migração aplica limpa no test DB.
- [ ] **Step 4:** Commit.

### Task 3: Serviço de sessão do usuário + fee

**Files:**
- Create: `src/services/user-whatsapp.ts`, `src/services/user-whatsapp.test.ts`, `src/services/whatsapp-fee.ts`, `src/services/whatsapp-fee.test.ts`

**Interfaces (Produces):**
```ts
// user-whatsapp.ts
export async function iniciarConexaoWhatsapp(db: DB, userId: string): Promise<{ sessionId: string }>;
// cria/atualiza linha em user_whatsapp_numbers (status pending) e POST /sessions no serviço EC2
export async function statusConexaoWhatsapp(db: DB, userId: string): Promise<{ status: string; phoneDisplay: string | null }>;
// GET /sessions/:id/status no EC2; sincroniza a coluna status; quando 'connected' pela 1ª vez grava connectedAt
export async function desconectarWhatsapp(db: DB, userId: string): Promise<void>;
// DELETE /sessions/:id + status='disconnected'
export async function resolverSessaoEnvio(db: DB, userId: string): Promise<{ sessionId: string; ownNumber: boolean }>;
// retorna { sessionId: 'u-<userId>', ownNumber: true } se conectado; senão { 'platform', false }

// whatsapp-fee.ts
export async function getWhatsappFeeConfig(db: DB): Promise<WhatsappFeeConfig>;
export async function setWhatsappFeeConfig(db: DB, cfg: {...4 campos}): Promise<void>;
export function aplicarFeeWhatsapp(baseCents: number, cfg: WhatsappFeeConfig, ownNumber: boolean): number;
// retorna cents de fee ADICIONAL: bps*base/10000 + fixed, usando o par platform_* ou own_* conforme ownNumber
```

- [ ] **Step 1:** Testes primeiro (fetch do EC2 mockado via `fetchImpl` injetável ou `vi.stubGlobal('fetch', ...)`): iniciar cria linha pending + chama POST /sessions; resolver retorna platform quando não conectado e u-<id> quando connected; `aplicarFeeWhatsapp(10000, {own 150bps+50c}, true)` → 200.
- [ ] **Step 2:** Implementar. HTTP pro EC2 com `AbortSignal.timeout(10000)` e `x-api-key` (padrão de `cobranca-whatsapp.functions.ts`).
- [ ] **Step 3:** `vitest run` verde. Commit.

### Task 4: Server functions + página de conexão

**Files:**
- Create: `src/lib/api/user-whatsapp.functions.ts`, `src/routes/app.config.whatsapp.tsx`
- Modify: `src/components/app/AppShell.tsx` (NAV + PAGE_TITLES: "Meu WhatsApp", ícone `Smartphone` de lucide-react)

**Interfaces:** `iniciarConexaoWhatsappFn` (POST, auth), `statusConexaoWhatsappFn` (GET, auth), `desconectarWhatsappFn` (POST, auth), `getQrWhatsappFn` — o QR: NÃO proxy via server function (imagem); criar rota `src/routes/api/user-whatsapp.qr.ts` GET autenticada por cookie de sessão que faz proxy do PNG `GET ${WHATSAPP_SERVICE_URL}/sessions/u-<userId>/qr` com o api-key server-side (nunca expor `WHATSAPP_SERVICE_API_KEY` ao browser).

- [ ] **Step 1:** Server functions padrão (`authMiddleware`, lazy imports).
- [ ] **Step 2:** Página: estado desconectado → botão "Conectar meu WhatsApp" → chama iniciar → mostra `<img src="/api/user-whatsapp/qr?t=<timestamp>">` com refresh a cada 20s + polling `statusConexaoWhatsappFn` a cada 4s → quando `connected`, mostra número + botão desconectar. Seguir estética das páginas `app.config.*` existentes.
- [ ] **Step 3:** Teste manual dev + typecheck. Commit + deploy (`vercel --prod`). Testar conexão real de um número.

### Task 5: Roteamento do envio + fee diferenciado no cobrar-por-whatsapp

**Files:**
- Modify: `src/lib/api/cobranca-whatsapp.functions.ts`, `src/services/cobranca.ts` (campo novo `whatsappOwnNumber?: boolean` em `CriarCobrancaInput` → coluna nova? NÃO — gravar o fee extra dentro de `taxaCents` já calculado; adicionar apenas registro em `descricao` interna não; decisão: somar o fee extra ao `taxaCents` na criação, transparente pro resto do ledger)
- Modify: `src/services/cobranca-reminders.ts` — `sendWhatsappMessage`/`sendWhatsappThankYou` também passam `sessionId` resolvido
- Test: ampliar `src/services/cobranca.test.ts`

**Comportamento:** no `criarCobrancaWhatsappFn`: (1) `resolverSessaoEnvio` → sessionId+ownNumber; (2) `aplicarFeeWhatsapp` soma fee extra ao fee normal (passar como override — `criarCobranca` ganha param opcional `extraFeeCents?: number` somado a `taxaCents` e subtraído de `liquidoCents`); (3) `POST /send` com `sessionId`. Fallback: se sessão própria cair no meio (send falha com 503/not_found), retry 1x pela `platform` com fee da platform NÃO recalculado (cobrança já criada — apenas logar a divergência).

- [ ] **Step 1:** Teste: cobrança com own-number soma fee extra; com platform soma fee platform; liquidoCents consistente (`valorBase - taxaTotal`).
- [ ] **Step 2:** Implementar. Typecheck + suite. Commit + deploy.

### Task 6: Painel admin das taxas

**Files:**
- Create: `src/lib/api/admin-whatsapp-fee.functions.ts`, `src/routes/admin.taxas-whatsapp.tsx`
- Referência de padrão: `src/routes/admin.configuracoes.tsx` e `src/lib/api/admin-platform.functions.ts` (toggle KYC — mesmo shape de página admin + server fn com verificação de role admin; copiar o guard de admin exato de lá).

- [ ] **Step 1:** Server fns `getWhatsappFeeConfigFn`/`setWhatsappFeeConfigFn` (admin-only).
- [ ] **Step 2:** Página com 4 campos (percent % e fixo R$ para cada modo), preview de exemplo ("cobrança de R$100 → taxa extra R$X,XX"), botão salvar.
- [ ] **Step 3:** Typecheck + suite + commit + deploy + migration 0047 na prod (script tsx padrão `scripts/run-migration-*.mjs`, deletar depois).

### Task 7: Verificação final E2E

- [ ] Conectar número real de teste na página nova; enviar cobrança por ele; confirmar que a mensagem sai DO número do usuário; conferir fee extra no extrato da cobrança; desconectar; enviar de novo → sai pelo número da plataforma com fee platform.
- [ ] `vercel logs` sem erros por 10min de uso.

## Riscos conhecidos (documentar no PR)
- Números de usuários podem ser banidos pelo WhatsApp (uso não-oficial). A página de conexão DEVE exibir aviso claro disso antes de conectar.
- EC2 t3.micro: ~1GB RAM; cada sessão Baileys ≈ 60-100MB. Limite prático ~6-8 sessões simultâneas. Adicionar `GET /health` retornando contagem de sessões + memória; monitorar. Escala futura = instância maior ou múltiplos workers (fora de escopo).
- 405/bloqueio de pareamento em IP datacenter NÃO se aplica a sessões já pareadas se o pareamento for feito via QR servido pelo EC2 (funcionou pro número platform) — mas se voltar a ocorrer, fallback é gerar QR localmente e copiar `auth_sessions/<id>` pro EC2 (processo manual documentado no README do serviço).
