# UltraPay — Migração para frontend TanStack Start + religação do backend

> Spec de design. Sem implementação ainda — base para o plano (`writing-plans`) depois de aprovado.
> Data: 2026-06-15.

## 1. Objetivo

O frontend foi refeito do zero no Lovable usando **TanStack Start v1 + React 19 + Vite 7 + Tailwind v4** (rotas flat em `src/routes/`, repo `github.com/rm0ntoya/ultrapay`). Esse frontend é a verdade visual e estrutural a partir de agora. Hoje ele consome apenas dados mockados (`src/lib/mock-data.ts`).

A tarefa: **descartar 100% do frontend Next.js antigo** deste repositório e **religar o backend já existente** (auth, KYC, ledger, cobrança/PIX, envio, extrato, relatórios, contatos, notificações, segurança/PIN, suporte) ao novo frontend, trocando mocks por dados/ações reais via o padrão `createServerFn` / server routes do TanStack Start.

### Não-objetivos (v1)
- Não mudar visual/layout do frontend novo. Só conectar dados.
- Não converter pra Next.js, React Router DOM ou `src/pages/`. Mantém TanStack Start.
- Não editar `routeTree.gen.ts` à mão (é gerado).
- Não construir Payment Links, multi-moeda cripto nem 2FA reais (ver §6).

## 2. Estratégia de integração (onde o código vive)

O frontend novo vem **para este diretório**, preservando backend, `migrations/`, `.env.local` (creds BSPay/Didit reais), drizzle config, git history e os 253 testes.

**Apagar (frontend Next antigo):**
- `app/` inteiro (pages + `app/api/**/route.ts`)
- `next.config.ts`, `next-env.d.ts`
- `components/` baseados em Next (`app-shell/`, `dashboard/`, `ui/` do Next, `format.ts`, etc.)
- Dep `next` e correlatas no `package.json`

**Adicionar (do repo TanStack):**
- `src/routes/`, `src/components/` (app, auth, landing, terms, ui shadcn)
- `src/lib/` do novo front: `mock-data.ts`, `terms-data.ts`, `privacy-data.ts`, `config.server.ts`, `utils.ts`, `error-*`, `api/`
- `vite.config.ts`, `tsconfig.json` (mesclar paths), `components.json`, `eslint.config.js`, deps Vite/TanStack/Radix/React Query
- Runtime: **Bun** (o repo novo usa `bun.lock`/`bunfig.toml`). Confirmar bun instalado; senão usar npm.

**Manter intacto (backend agnóstico de framework):**
- `src/services/*`, `src/domain/*`, `src/db/*`, `migrations/`
- `src/lib/bspay/*`, `src/lib/didit/*`, `src/lib/errors.ts`
- `src/test/*`, `vitest.config.ts`, `drizzle.config.ts`, `.env.local`/`.env.test`

**Colisão de `src/`:** sem conflito real — o front novo ocupa `src/routes`, `src/components`, `src/lib/{mock-data,terms-data,privacy-data,config.server,utils,api}`; o backend ocupa `src/services`, `src/domain`, `src/db`, `src/lib/{bspay,didit,errors,session}`. Único arquivo a reescrever em `src/lib` é `session.ts` (ver §4.1).

## 3. Mapeamento: rota nova → server fn → serviço backend → mock substituído

| Rota | Server fn (`*.functions.ts`) | Serviço backend | Mock substituído | Estado |
|---|---|---|---|---|
| `/auth` | `signup`, `login`, `logout` | `services/auth.ts`, `domain/cpf`, `domain/username` | — (form) | religar |
| `/onboarding` | `kycStart` | `services/kyc.ts` (Didit) | — | religar |
| `/onboarding/retorno` | `kycStatus` | `services/kyc.ts` | — | religar |
| `/app` (dashboard) | `getDashboard` | `services/dashboard.ts` + `ledger.balance` + `extrato.listar` | `user`, `dashboardStats`, `reportData`, `saldoData`, `transacoes` (recentes), `onboardingSteps` | religar |
| `/app/receber` | `criarCobranca` | `services/cobranca.ts` (gera QR via BSPay) | — | religar |
| `/app/enviar` | `criarEnvio` | `services/envio.ts` + `security-key.verify` + `gating` | `contatos` (autocomplete) | religar |
| `/app/extrato` | `listarTransacoes` | `services/extrato.ts` | `transacoes` | religar |
| `/app/extrato/$id` | `obterTransacao` | `services/extrato.ts` | `transacoes` (find) | religar |
| `/app/relatorios` | `getRelatorios` | `services/relatorios.ts` | `reportData` | religar |
| `/app/contatos` | `listarContatos`, `criarContato`, `removerContato` | `services/contatos.ts` | `contatos` | religar |
| `/app/config/seguranca` | `definirPin`, `statusSeguranca` | `services/security-key.ts` + `kyc.status` | `onboardingSteps` (doc, PIN) | religar parcial |
| `/app/ajuda` | `criarTicket` | `services/suporte.ts`; `faqs`/`gerente` estáticos | `faqs`, `gerente` | religar parcial |
| `/app/links` | — | **— (em breve)** | `paymentLinks` (mantido, borrado) | §6 |
| dashboard `saldosMoeda` | — | **— (em breve)** | `saldosMoeda` (mantido, borrado) | §6 |
| `/`, `/termos`, `/privacidade`, `/sitemap.xml` | — | estático (`terms-data`, `privacy-data`) | — | sem mudança |
| Notificações (sino/top bar) | `listarNotificacoes`, `marcarLida` | `services/notificacoes.ts` | `notificacoes` | religar |

## 4. Adaptadores transversais

### 4.1 Sessão (iron-session sem Next)
`src/lib/session.ts` hoje depende de `next/headers` `cookies()`. Reescrever usando os helpers de cookie do TanStack Start (`getCookie`/`setCookie` de `@tanstack/react-start/server`) com `sealData`/`unsealData` do iron-session (mesma `SESSION_SECRET`, mesmo cookie `ultrapay_session`, `httpOnly`/`secure`/`sameSite=lax`, maxAge 8h). Expor:
- `getUserId(): Promise<string | undefined>`
- `requireUserId(): Promise<string>` (lança `UNAUTHENTICATED`)
- `setSession(userId)` / `clearSession()`

Middleware de `createServerFn` (`authedFn`) que injeta `userId` no contexto e centraliza o 401.

### 4.2 Dinheiro: centavos ↔ reais
Backend usa **inteiro em centavos** (`valorBaseCents`); telas usam **float em reais** (`184.9`). Adapter converte **na fronteira da server fn** (`cents/100` na saída, `Math.round(reais*100)` na entrada). Telas e formatadores (`formatBRL`) ficam intocados.

### 4.3 Shape de transação
Backend `direcao`(in/out) + `estado` + cents + `contraparte` + `createdAt` → mock `tipo`(recebido/enviado/taxa) + `status`(concluido/pendente/falhou) + `valor` + `data`(ISO). Mapa:
- `direcao=in` → `tipo=recebido`; `direcao=out` → `tipo=enviado`; entrada de taxa → `tipo=taxa`.
- `estado`: completed→concluido, processing/pending→pendente, failed/reversed→falhou.
- `banco`/`documento`/`descricao`: opcionais — backend não tem, ficam `undefined` (telas já tratam como opcional).
Centralizar num `adapters/transacao.ts` com testes.

### 4.4 Webhooks (BSPay / Didit)
Os route handlers Next (`app/api/webhook/bspay`, didit) viram **server routes do TanStack Start** em `src/routes/api/webhook/`. Preservar: validação de token/assinatura, dedupe idempotente (`webhook_eventos`), crédito só em `PAID`. Atualizar `APP_URL`/postback se a porta/rota mudar. Crítico para o fluxo de receber confirmar pagamento.

### 4.5 Versão do zod
Front novo usa zod **v3**; backend usa **v4**. Padronizar numa só versão no `package.json` (preferir v4, alinhando com os schemas já testados do backend) e validar que os componentes do front (`@hookform/resolvers`) funcionam com ela. Se houver incompatibilidade, fixar v3 e ajustar os schemas do backend.

## 5. Padrão de server function

Seguir `src/lib/api/example.functions.ts`: `createServerFn({ method })` + `.inputValidator(zodSchema)` + `.handler`. Dentro do handler: resolver `db` (cliente drizzle), `userId` (via middleware de sessão), chamar o serviço backend, aplicar adapters, retornar o shape que a tela já espera. Imports server-only (db, services, bspay) ficam dentro do handler / em `.server.ts` para serem tree-shaken do bundle client.

Organização: um `*.functions.ts` por domínio de tela (`auth.functions.ts`, `dashboard.functions.ts`, `cobranca.functions.ts`, `envio.functions.ts`, `extrato.functions.ts`, `contatos.functions.ts`, `relatorios.functions.ts`, `seguranca.functions.ts`, `notificacoes.functions.ts`, `suporte.functions.ts`, `kyc.functions.ts`).

## 6. Lacunas sem backend — tratamento "em breve" (decidido)

Payment Links (`/app/links`), multi-moeda cripto (`saldosMoeda`) e 2FA (passo de onboarding) **não têm backend** e não serão construídos no v1. Decisão do usuário: **não ocultar** — manter a tela/widget renderizando com o mock atual, aplicando **blur + selo "em breve"** (overlay). Componente reutilizável `<EmBreveOverlay>` (blur no conteúdo + badge/etiqueta "Em breve", `aria` apropriado, sem capturar foco/cliques nos controles borrados). Os dados reais que já existem (saldo BRL real no dashboard) continuam reais; só as partes sem backend ficam borradas.

## 7. Testes

- Backend (services/domain/db): suíte vitest atual (253 testes) deve continuar verde — não tocar na lógica.
- Server fns: testes de integração por handler (input → serviço → adapter → output) contra o Postgres de teste.
- Adapters (`money`, `transacao`): testes unitários puros.
- Smoke manual: cadastro → login → onboarding → dashboard com saldo real → gerar QR (receber) → enviar (com PIN) → ver no extrato.

## 8. Sequência de migração (alto nível; detalhe vai no plano)

1. Trazer o frontend TanStack pro repo; rodar dev limpo com mocks (baseline visual intacto).
2. Adicionar deps de backend (drizzle, postgres, argon2, iron-session, zod) e wiring de `src/db/client` no runtime Vite.
3. Reescrever `session.ts` + middleware `authedFn`.
4. Religar por fatia, na ordem: auth → dashboard → extrato → receber → enviar → contatos → relatorios → seguranca → notificacoes → ajuda → kyc/onboarding.
5. Webhooks como server routes.
6. `<EmBreveOverlay>` nas 3 lacunas.
7. Suíte verde + smoke manual ponta-a-ponta.

## 9. Riscos

- **Runtime de DB no Vite/TanStack**: garantir que `postgres`/drizzle e `@node-rs/argon2` (binário nativo) rodam no server runtime do TanStack (Node/Bun) — argon2 nativo não roda em edge. Manter funções server em runtime Node.
- **Sessão**: divergência sutil entre o cookie store do Next e o do TanStack pode quebrar login; testar cedo.
- **zod v3×v4**: risco de incompatibilidade de schema; resolver no passo 2.
- **Webhook/postback URL**: ambiente local usa ngrok (`APP_URL`); reconferir rota após migração.
