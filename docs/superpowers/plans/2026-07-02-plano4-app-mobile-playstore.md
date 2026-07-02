# Plano 4 — App Mobile LaranjaPay (Play Store) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App Android (React Native + Expo) publicado na Play Store, com paridade das funções centrais do site: criar conta, login, ver saldo (total + por carteira), receber (gerar QR PIX), enviar PIX, cobrar por email/WhatsApp, extrato, notificações — tudo consumindo exclusivamente a API v2 (`https://api.laranja.site/v2/*`).

**Architecture:** App 100% cliente da API pública v2 + endpoints mobile (`/api/v2/auth/*` do Plano 3 — PRÉ-REQUISITO OBRIGATÓRIO: Plano 3 Task 4 tem que estar em prod antes do app logar). Repositório NOVO e separado: `laranjapay-app` (não misturar com o monolito web — toolchains diferentes). Expo managed workflow + EAS Build para gerar o `.aab` da Play Store. Estado: React Query pra dados de servidor + Zustand pra sessão/UI. Navegação: Expo Router (file-based, familiar ao TanStack Router do web).

**Tech Stack:** Expo SDK 53+ (ou o mais recente estável na data de execução — checar `npx create-expo-app` default), TypeScript, Expo Router, @tanstack/react-query, Zustand, expo-secure-store (tokens), expo-local-authentication (biometria), react-native-qrcode-svg (QR), expo-clipboard, expo-notifications (push — fase 2), EAS Build/Submit.

## Global Constraints

- **API-first:** o app NÃO tem backend próprio. Toda funcionalidade nova que faltar na API vira task no Plano 3 (ou endpoint novo lá), nunca lógica embutida no app.
- **Tokens:** access JWT 15min + refresh 30d com rotação (contrato do Plano 3 Task 4). Refresh automático transparente no client HTTP. Tokens SEMPRE em `expo-secure-store`, NUNCA em AsyncStorage.
- **PIN:** toda ação de envio de dinheiro exige o `securityKey` de 6 dígitos (mesmo PIN do web) enviado no body — o app pede na hora, nunca armazena.
- **Play Store (normas obrigatórias — não negociáveis):**
  - Target API level: o mínimo exigido pela Play na data do submit (hoje: targetSdkVersion 35 / Android 15). EAS cuida disso com Expo atualizado.
  - Data Safety form: declarar coleta de email, nome, CPF (dados financeiros!), telefone — finalidade "app functionality", com criptografia em trânsito, com opção de deleção de conta.
  - **Deleção de conta obrigatória** (política Google para apps com criação de conta): app precisa de tela "Excluir conta" E URL web pública de deleção. Se a API não tiver endpoint de deleção → task no Plano 3 (adicionar `POST /api/v2/auth/delete-account` com confirmação por senha) ANTES do submit.
  - Política de privacidade: URL pública obrigatória (`https://www.laranja.site/privacidade` — criar página no site se não existir; task aqui).
  - App financeiro: Play exige o formulário "Financial features" declarado; como o app não é banco licenciado e sim intermediador, declarar como facilitador de pagamentos; ter Termos de Uso públicos.
  - Nada de permissões desnecessárias (sem CAMERA a menos que scanner de QR entre no escopo — está: leitura de QR pra pagar precisa de câmera via expo-camera, declarar).
- Idioma: 100% pt-BR.
- Design: seguir identidade LaranjaPay (laranja `#E25A12` primário, dark `#C24A0E`, ink `#16181D` — mesmas constantes de `src/lib/email/templates.ts` do web). Nada genérico.

## Estrutura do repositório novo `laranjapay-app`

```
laranjapay-app/
├── app/                          # Expo Router (file-based)
│   ├── _layout.tsx               # root: providers (QueryClient, tema), gate de auth
│   ├── (auth)/
│   │   ├── login.tsx
│   │   ├── criar-conta.tsx
│   │   ├── verificar-email.tsx   # código de verificação (fluxo igual ao web)
│   │   └── esqueci-senha.tsx
│   └── (app)/                    # protegido — só com sessão
│       ├── _layout.tsx           # tab bar: Início | Extrato | Receber(FAB) | Cobrar | Perfil
│       ├── index.tsx             # Home: saldo total + por carteira, ações rápidas, últimas transações
│       ├── receber.tsx           # valor → gera QR (cashin API) + copia-e-cola + status polling
│       ├── enviar/
│       │   ├── index.tsx         # chave PIX + valor + carteira de origem
│       │   └── confirmar.tsx     # resumo + PIN (6 dígitos) → cashout API
│       ├── cobrar/
│       │   ├── index.tsx         # escolher canal (email/whatsapp)
│       │   ├── email.tsx
│       │   └── whatsapp.tsx
│       ├── extrato/
│       │   ├── index.tsx         # lista paginada (transactions/list API) + filtros
│       │   └── [id].tsx          # detalhe
│       ├── scanner.tsx           # ler QR PIX de terceiro p/ pagar (expo-camera)
│       └── perfil/
│           ├── index.tsx         # dados, biometria on/off, sair
│           ├── seguranca.tsx     # trocar senha, 2FA info
│           └── excluir-conta.tsx # obrigatório Play Store
├── src/
│   ├── api/
│   │   ├── client.ts             # fetch wrapper: baseURL, bearer, auto-refresh, erros tipados
│   │   ├── auth.ts               # login/refresh/logout/registro/deleção
│   │   ├── balance.ts            # GET /v2/balance
│   │   ├── cashin.ts             # POST /v2/transactions/cashin
│   │   ├── cashout.ts            # POST /v2/transactions/cashout
│   │   ├── transactions.ts       # POST /v2/account/transactions/list
│   │   ├── cobranca.ts           # cobrar por email/whatsapp (endpoints v2 novos — ver Task 0)
│   │   └── types.ts              # tipos espelhando contratos da API (fonte: /docs)
│   ├── auth/
│   │   ├── session.ts            # Zustand: user, status; hidrata do secure-store no boot
│   │   ├── secure-tokens.ts      # get/set/clear no expo-secure-store
│   │   └── biometrics.ts         # gate opcional expo-local-authentication
│   ├── ui/                       # design system próprio
│   │   ├── theme.ts              # cores/spacing/typography LaranjaPay
│   │   ├── Button.tsx, Input.tsx, Card.tsx, AmountInput.tsx (máscara R$),
│   │   ├── PinPad.tsx            # teclado 6 dígitos embaralhado (igual web)
│   │   ├── QrView.tsx            # QR com logo central (mesma identidade do web)
│   │   ├── StatusBadge.tsx, TransactionRow.tsx, WalletPicker.tsx, EmptyState.tsx
│   └── lib/
│       ├── money.ts              # cents<->reais, formatBRL (portar de src/adapters/money.ts do web)
│       ├── pix.ts                # detectar tipo de chave (portar detectPixKeyType de src/domain/pix.ts)
│       └── validation.ts         # email/cpf/telefone
├── assets/                       # ícone 512px, splash, adaptive-icon (gerar da logo laranja)
├── app.json                      # config Expo (name, slug, package com.laranjapay.app, permissions)
├── eas.json                      # perfis build: development / preview / production
└── e2e/                          # Maestro flows (login, receber, enviar)
```

## Fase 0 — Pré-requisitos de API (executar ANTES de codar o app)

### Task 0.1: Endpoints v2 que faltam (executar no repo web)

**Files (repo `ultrapay`):**
- Create: `src/routes/api/v2/auth/register.ts` — `POST { email, password, fullName, cpf }` → cria conta reutilizando EXATAMENTE o serviço de registro do web (localizar em `src/lib/api/auth.functions.ts`/serviço equivalente; mesmo hash de senha, mesma criação de `contas`, mesmo fluxo de código de verificação por email). Resposta `{ success, user_id, verification_required: true }`.
- Create: `src/routes/api/v2/auth/verify-email.ts` — `POST { email, code }` → mesmo serviço de verificação do web.
- Create: `src/routes/api/v2/auth/delete-account.ts` — `POST` autenticado (JWT mobile) `{ password }` → verificação de senha + o que o produto define como deleção (mínimo viável compatível com LGPD/Play: `users.status='suspended'` + anonimizar email/nome + revogar tokens; NUNCA apagar linhas de `transacoes`/ledger — obrigação contábil). Documentar comportamento na resposta.
- Create: `src/routes/api/v2/cobranca/email.ts` e `src/routes/api/v2/cobranca/whatsapp.ts` — expõem `criarCobranca`+envio (mesma lógica de `criarCobrancaEmailFn`/`criarCobrancaWhatsappFn`, incluindo rate-limit 5min e wallet) para o JWT mobile.
- Create: `src/routes/api/v2/cobranca/list.ts` — lista as cobranças email/whatsapp do usuário (paridade com as tabelas das páginas web).
- Create: `src/routes/api/v2/pix/decode.ts` — `POST { emv }` → decodifica QR de terceiro pra tela de pagar (usar `pix.decode` do provider — `DecodeResult` já existe em `src/lib/payments/types.ts`).
- Modify: docs (`src/lib/api-docs/endpoints.ts`) com todos os novos.

- [ ] Testes de cada rota (auth mobile aceita, shapes correitos), suite, deploy. **Gate:** app não começa sem isso em prod.

### Task 0.2: Página web de privacidade + termos

**Files (repo `ultrapay`):** Create `src/routes/privacidade.tsx`, `src/routes/termos.tsx` (conteúdo jurídico: dados coletados — email, nome, CPF, telefone, transações; finalidade; compartilhamento com provedores de pagamento OnlyUp/GGPix; direitos LGPD; contato `suporte@laranja.site`; instruções de deleção de conta apontando pro app e pro suporte). Deploy. URLs entram no Play Console.

## Fase 1 — Fundação do app

### Task 1: Scaffold + tema + navegação

- [ ] **Step 1:** `npx create-expo-app@latest laranjapay-app --template tabs` (TypeScript). Repo git próprio, primeiro commit.
- [ ] **Step 2:** Limpar template, montar árvore `app/(auth)` + `app/(app)` conforme estrutura acima com telas placeholder. Instalar deps: `@tanstack/react-query zustand expo-secure-store expo-local-authentication expo-clipboard react-native-qrcode-svg expo-camera`.
- [ ] **Step 3:** `src/ui/theme.ts`:

```ts
export const colors = {
  orange: '#E25A12', orangeDark: '#C24A0E', ink: '#16181D',
  muted: '#6B7280', line: '#ECECEE', bg: '#F7F7F8', card: '#FFFFFF',
  success: '#16A34A', danger: '#DC2626', warning: '#D97706',
};
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
export const radius = { md: 12, lg: 18, xl: 24 };
```

- [ ] **Step 4:** `app.json`: `"name": "LaranjaPay"`, `"slug": "laranjapay"`, `"android": { "package": "com.laranjapay.app", "adaptiveIcon": {...}, "permissions": ["CAMERA"] }`, splash laranja com logo. Assets: exportar ícone 1024px da logo (`laranajapay-icon.png` do repo web, upscale limpo).
- [ ] **Step 5:** Rodar no Expo Go (`npx expo start`), navegar todas as telas placeholder. Commit.

### Task 2: Client HTTP + auth completa

**Interfaces (Produces):**
```ts
// src/api/client.ts
export class ApiError extends Error { code: string; status: number; }
export async function api<T>(path: string, init?: { method?; body?; auth?: boolean }): Promise<T>;
// - baseURL de process.env.EXPO_PUBLIC_API_URL (default https://api.laranja.site)
// - auth:true (default) injeta Bearer access; em 401 tenta refresh 1x (mutex — nunca 2 refresh paralelos) e repete; refresh falhou → limpa sessão → redirect login
// - erros da API ({success:false,error,message}) viram ApiError(code=error)

// src/auth/session.ts (Zustand)
type SessionState = { status: 'loading'|'signed_out'|'signed_in'; user: User|null;
  signIn(email,password,twoFactorCode?): Promise<void>; signOut(): Promise<void>; hydrate(): Promise<void>; };
```

- [ ] **Step 1:** `secure-tokens.ts` (SecureStore keys `lp_access`, `lp_refresh`). Testes unit com mock do SecureStore (jest-expo).
- [ ] **Step 2:** `client.ts` com auto-refresh + mutex. Teste: 401→refresh→retry ok; refresh 401→signed_out.
- [ ] **Step 3:** Telas login (email+senha+2FA condicional — quando API retorna `TWO_FACTOR_REQUIRED`, revela campo), criar-conta (nome, email, CPF com máscara, senha com barra de força), verificar-email (6 dígitos auto-advance), esqueci-senha (se a API web tiver reset por código — conferir; senão link pra web).
- [ ] **Step 4:** Gate no root `_layout.tsx`: `hydrate()` no boot; `signed_in` → `(app)`, senão `(auth)`. Biometria: se habilitada no perfil, `LocalAuthentication.authenticateAsync()` antes de liberar `(app)` num cold start com sessão válida.
- [ ] **Step 5:** E2E manual contra prod: criar conta real de teste, verificar email, logar, matar app, reabrir (sessão persiste), logout. Commit.

## Fase 2 — Dinheiro

### Task 3: Home (saldo + últimas transações)

- [ ] Saldo: `GET /v2/balance` via React Query (staleTime 15s, pull-to-refresh). Card grande com total + olhinho de ocultar (persistir preferência) + dois chips PIX Principal/PIX Plus com os saldos de `wallets`. Ações rápidas (Receber/Enviar/Cobrar/Extrato). Últimas 5 transações (`transactions/list` page 1) com `TransactionRow` (ícone direção, contraparte, valor colorido ±, status). Skeletons de loading, `EmptyState` sem transações. Commit.

### Task 4: Receber (gerar QR)

- [ ] `AmountInput` centavos-first (digita 1→R$0,01 — mesma UX do web), `WalletPicker` (Principal default), descrição opcional → `POST /v2/transactions/cashin { amount, wallet, description }` → tela de QR: `QrView` (qrcode-svg com logo central ~22% + error correction H — paridade visual com o web), botão copiar copia-e-cola (expo-clipboard + toast), preview de taxa (campo `fee` da resposta), polling do status a cada 4s (endpoint de status da cobrança — usar o público `getCobranca...StatusPublicFn`? NÃO: criar/usar rota v2 de status por transaction_id; se faltar, task no 0.1) até `paid` → tela de sucesso com confete/haptics. Commit.

### Task 5: Enviar PIX (a tela mais crítica)

- [ ] **Step 1:** Form: chave PIX (autodetect tipo via `pix.ts` portado: cpf/cnpj/email/telefone/aleatória — mostrar chip do tipo detectado), valor, `WalletPicker` origem (mostrando saldo disponível DE CADA carteira e bloqueando submit se valor > saldo da escolhida), nome do destinatário (obrigatório), documento quando a chave não for cpf/cnpj.
- [ ] **Step 2:** Confirmar: resumo (destinatário, valor, taxa da carteira via preview — endpoint de preview de taxa; se faltar na v2, task 0.1), `PinPad` embaralhado 6 dígitos → `POST /v2/transactions/cashout { external_id: uuid gerado no client, amount, key, key_type, name, recipient_document?, wallet, security_key }`.
- [ ] **Step 3:** Estados: 202 → "processando" com polling; recusado → erro claro com valor devolvido; `INSUFFICIENT_FUNDS` da carteira → mensagem citando a carteira e sugerindo a outra. Idempotência: reenvio com mesmo external_id não duplica (garantido pela API).
- [ ] **Step 4:** Scanner: `app/(app)/scanner.tsx` com expo-camera lendo QR EMV → `POST /v2/pix/decode` → pré-preenche o form de envio. Permissão de câmera com rationale.
- [ ] **Step 5:** Teste real com valor baixo (R$1) em conta de teste. Commit.

### Task 6: Cobrar (email + WhatsApp)

- [ ] Duas telas espelhando o web: valor, destinatário (email ou telefone com máscara BR), descrição, `WalletPicker`, cores (color picker simples — 6 presets + hex) → endpoints v2 da Task 0.1. Resultado com aviso se `emailSent/whatsappSent === false`. Lista "cobranças enviadas" com status ao vivo (query refetch 10s enquanto houver pending). Respeitar erro de rate-limit (5min) com countdown na UI. Commit.

### Task 7: Extrato completo

- [ ] Lista infinita (`useInfiniteQuery`) sobre `transactions/list` com filtros (tipo: entrada/saída; status; período; carteira), agrupamento por dia, busca por contraparte. Detalhe `[id]`: todos os campos, ID copiável, comprovante compartilhável (`react-native-view-shot` + `expo-sharing` — imagem do comprovante com logo). Commit.

## Fase 3 — Perfil e polimento

### Task 8: Perfil, segurança, exclusão

- [ ] Perfil: dados do `GET /v2/profile`, toggle biometria, sair. Segurança: trocar senha (endpoint v2 — se faltar, task 0.1), status 2FA (gerenciar só no web nesta versão — link). **Excluir conta:** fluxo com fricção (explicação → digitar senha → confirmação final) chamando `delete-account`; obrigatório pra Play. Commit.

### Task 9: Qualidade de release

- [ ] Tratamento global de erro (ErrorBoundary + toast padrão para ApiError), telas offline (NetInfo), loading states revisados em TODAS as telas, haptics nos sucessos/erros, acessibilidade básica (labels), `expo-updates` (OTA) configurado.
- [ ] E2E Maestro: `e2e/login.yaml`, `e2e/receber.yaml`, `e2e/enviar.yaml` (contra ambiente de teste), rodando local.
- [ ] Revisão de segurança: nenhum token em log; `EXPO_PUBLIC_*` só com URL pública; certificado pinning: NÃO nesta versão (documentar como melhoria).

## Fase 4 — Play Store

### Task 10: Build de produção

- [ ] **Step 1:** Conta Google Play Console (taxa única US$25 — ação do dono). Criar app "LaranjaPay", categoria Finanças.
- [ ] **Step 2:** `eas.json` production: `{"build":{"production":{"android":{"buildType":"app-bundle"}}}}`; `eas build --platform android --profile production` → `.aab`. Keystore gerenciada pelo EAS (padrão; anotar backup).
- [ ] **Step 3:** Testar o build em device físico via `eas build --profile preview` (apk) antes do submit.

### Task 11: Ficha da loja + compliance

- [ ] Listing: título "LaranjaPay — Conta PIX", descrição curta/longa (pt-BR, foco em receber/enviar/cobrar), screenshots reais de 6 telas (Home, Receber com QR, Enviar, Cobrar, Extrato, Perfil) em device frame, feature graphic 1024×500 com a identidade laranja.
- [ ] Data Safety form: coleta email/nome/CPF/telefone/dados financeiros; criptografia em trânsito: sim; deleção solicitável: sim (URL da página de privacidade com instruções).
- [ ] Financial features declaration + content rating questionnaire (Finance).
- [ ] Privacy Policy URL: `https://www.laranja.site/privacidade`. Termos: `/termos`.
- [ ] Público-alvo 18+.

### Task 12: Lançamento faseado

- [ ] Internal testing track primeiro (emails do time) → validar tudo em prod real → Closed testing (a Play frequentemente EXIGE 12+ testadores por 14 dias para contas pessoais novas — planejar isso no cronograma!) → Production com rollout 20% → 100%.
- [ ] Monitorar Play Console (ANRs/crashes) + `vercel logs` dos endpoints v2 na primeira semana.

## Riscos
- **Prazo de review Google:** apps financeiros passam por revisão mais rigorosa; prever 1-2 semanas e possíveis exigências extras (comprovação de vínculo com a empresa/CNPJ — ter o MEI/CNPJ da LaranjaPay em mãos).
- **Requisito de 12 testadores/14 dias** para contas novas de dev pessoal — se a conta Play for nova, esse é o caminho crítico do cronograma.
- Refresh token de 30d + rotação: bugs aqui deslogam todo mundo — cobertura de teste do client.ts é prioridade máxima.
