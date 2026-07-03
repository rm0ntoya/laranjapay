# Plano 4 — App Mobile LaranjaPay (Play Store) Implementation Plan — v2 (revisado)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App Android (React Native + Expo) publicado na Play Store com paridade das funções centrais do site — criar conta, login, saldo (total + por carteira), receber (QR PIX), enviar PIX, cobrar por email/WhatsApp, extrato, push de pagamento recebido — consumindo exclusivamente a API v2 (`https://api.laranja.site/v2/*`).

**Architecture:** App 100% cliente da API. Repositório NOVO `laranjapay-app` (Expo managed + EAS Build). O backend ganha, na Fase 0, TODOS os endpoints que faltam (lista definitiva — auditada contra o codebase; nada de "se faltar"). Autenticação mobile: JWT de acesso 15min + refresh token 30d com rotação (contrato do Plano 3 Task 4, pré-requisito em prod). Estado: React Query (servidor) + Zustand (sessão). Navegação: Expo Router.

**Tech Stack:** Expo SDK — a versão estável mais recente na data de execução, PINADA no primeiro commit (anotar a exata no README do app); TypeScript strict; Expo Router; @tanstack/react-query; Zustand; expo-secure-store; expo-local-authentication; expo-camera; expo-clipboard; expo-notifications; expo-screen-capture; react-native-qrcode-svg; Maestro (E2E); EAS Build/Submit; GitHub Actions (CI).

## Glossário (pra ninguém se perder)

| Termo | O que é, em uma linha |
|---|---|
| Expo | Framework sobre React Native que elimina configuração nativa manual |
| EAS | Serviço de build da Expo na nuvem — gera o app assinado sem precisar de Android Studio |
| AAB | Android App Bundle — o formato de arquivo que a Play Store exige (não é APK) |
| APK | Formato instalável direto no aparelho — usamos só pra testar antes do submit |
| JWT de acesso | "Crachá" de 15 minutos que o app manda em cada request |
| Refresh token | "Chave reserva" de 30 dias que troca por um crachá novo quando ele vence |
| Rotação | Cada uso do refresh token o invalida e emite outro — roubo de token vira corrida |
| Keystore | Chave criptográfica que assina o app; PERDER = nunca mais atualizar o app |
| Track | "Faixa" de distribuição na Play: internal → closed → open → production |
| OTA (expo-updates) | Atualizar JS do app sem passar pela revisão da Play (só pra JS, não pra nativo) |
| FLAG_SECURE | Flag Android que bloqueia screenshot/gravação de tela em telas sensíveis |

## Global Constraints

- **API-first absoluto:** o app não tem backend próprio; funcionalidade faltante vira endpoint na Fase 0 (repo web), nunca lógica no app.
- **Pré-requisito duro:** Plano 3 Task 4 (`/v2/auth/login|refresh|logout`) EM PRODUÇÃO antes da Fase 1 começar.
- **Tokens:** somente `expo-secure-store`. Proibido AsyncStorage pra qualquer credencial.
- **PIN de 6 dígitos** (o mesmo `security_keys` do web) em TODA saída de dinheiro; o app nunca armazena o PIN.
- **Idioma:** 100% pt-BR. **Identidade:** laranja `#E25A12` / `#C24A0E` / ink `#16181D` (constantes de `src/lib/email/templates.ts` do web).
- **Play Store:** targetSdk = exigência vigente no submit (hoje 35); Data Safety completo; deleção de conta (tela no app + URL web); política de privacidade e termos públicos; declaração de features financeiras; sem anúncios; público 18+; distribuição inicial só Brasil.
- **Testes no repo web:** vitest + PG real (`DATABASE_URL_TEST=postgresql://postgres:postgres@localhost:5432/ultrapay_test`), única falha pré-existente tolerada: `getOnlyUpToken lança em resposta não-2xx`. Migrations manuais (padrão do repo — drizzle-kit generate quebrado). **Testes no repo app:** jest-expo (unit) + Maestro (E2E).
- **Deploy contínuo:** cada task verde do backend vai pra prod na hora (regras do Plano 6).

## Contratos de API que o app consome (fonte única da verdade)

Já existem (conferido no codebase): `GET /v2/balance` (com breakdown `wallets` após Plano 3 Task 3), `POST /v2/transactions/cashin` (com `wallet` após Plano 3 Task 1), `POST /v2/transactions/cashout` (com `wallet` após Task 2), `POST /v2/account/transactions/list`, `GET /v2/profile`. Auth do Plano 3 Task 4: `POST /v2/auth/login|refresh|logout`.

**NÃO existem e são criados na Fase 0 deste plano** (auditado: nada disso está em `src/routes/api/v2/`):

| Endpoint | Task |
|---|---|
| `POST /v2/auth/register` | 0.1 |
| `POST /v2/auth/verify-email` + `POST /v2/auth/resend-code` | 0.1 |
| `POST /v2/auth/forgot-password` + `POST /v2/auth/reset-password` | 0.1 |
| `POST /v2/auth/delete-account` | 0.2 |
| `GET /v2/security/pin-status` + `POST /v2/security/pin` | 0.3 |
| `GET /v2/transactions/:id/status` (polling do Receber) | 0.4 |
| `POST /v2/fees/preview` | 0.4 |
| `POST /v2/pix/decode` | 0.4 |
| `POST /v2/cobranca/email` + `/whatsapp` + `GET /v2/cobranca/list` | 0.5 |
| `POST /v2/devices` + `DELETE /v2/devices/:token` (push) | 0.6 |

## Tabela erro→mensagem (o app NUNCA mostra código de erro cru)

| Código da API | Mensagem no app |
|---|---|
| INVALID_CREDENTIALS | "Email ou senha incorretos." |
| TWO_FACTOR_REQUIRED | (revela o campo de código 2FA, sem toast de erro) |
| ACCOUNT_SUSPENDED | "Sua conta está suspensa. Fale com o suporte." |
| RATE_LIMITED | "Muitas tentativas. Aguarde alguns minutos." |
| INSUFFICIENT_FUNDS | "Saldo insuficiente na carteira selecionada." |
| INVALID_PIX_KEY | "Chave PIX inválida. Confira e tente de novo." |
| INVALID_SECURITY_KEY | "PIN incorreto." |
| KEY_NOT_SET | (redireciona pra tela de criar PIN) |
| DAILY_LIMIT_EXCEEDED | "Você atingiu o limite diário de envios." |
| PAYMENT_PROVIDER_ERROR | "Falha no provedor de pagamento — o valor voltou pro seu saldo." |
| SESSION_EXPIRED | "Sessão expirada. Entre novamente." |
| UNKNOWN / rede | "Algo deu errado. Verifique sua conexão e tente novamente." |

---

# FASE 0 — Backend (repo `ultrapay`; cada task = deploy próprio)

### Task 0.1: Registro, verificação de email e reset de senha na v2

**Files:**
- Create: `src/routes/api/v2/auth/register.ts`, `verify-email.ts`, `resend-code.ts`, `forgot-password.ts`, `reset-password.ts`
- Create: `src/services/mobile-auth-flows.ts` + `.test.ts` (orquestra reutilizando serviços web)
- **Ler primeiro (obrigatório):** onde o web registra/verifica — procurar `registerFn`/`verifyEmailFn` em `src/lib/api/auth.functions.ts` e os serviços que eles chamam (hash de senha, criação de `contas`, `verification_codes`, `sendVerificationEmail`, `passwordResetEmail`). REUTILIZAR os mesmos serviços; a rota v2 é só casca HTTP. Reutilizar também o comportamento do KYC-toggle (`platform_settings.kyc_enabled` — quando off, contas nascem aprovadas).

**Contratos:**
```
POST /v2/auth/register        { email, password, fullName, cpf }
  → 201 { success, user_id, verification_required: true }
  → 409 EMAIL_IN_USE | 409 CPF_IN_USE | 422 WEAK_PASSWORD (mesmas regras do web)
POST /v2/auth/verify-email    { email, code }  → 200 { success } | 401 INVALID_CODE
POST /v2/auth/resend-code     { email }        → 200 sempre (não vaza existência de conta)
POST /v2/auth/forgot-password { email }        → 200 sempre
POST /v2/auth/reset-password  { email, code, newPassword } → 200 | 401 INVALID_CODE
```
Rate limit: 5 req/15min por email nos endpoints de código (reusar a tabela `login_attempts` do Plano 3 Task 4, coluna extra `kind`).

- [x] **Step 1:** Testes do service (registro cria user+conta com kyc conforme toggle; verify marca `emailVerified`; reset troca hash e revoga refresh tokens do usuário).
- [x] **Step 2:** Implementar service + rotas (validação Zod, respostas via `apiError`/`apiSuccess`).
- [x] **Step 3:** Suite + typecheck + deploy + smoke com `curl` criando conta de teste real.

### Task 0.2: Deleção de conta (obrigatório Play)

**Files:** Create `src/routes/api/v2/auth/delete-account.ts`, `src/services/account-deletion.ts` + `.test.ts`.

**Regras (explícitas — dinheiro em jogo):**
1. Autenticado (JWT mobile), body `{ password }`, senha reconferida.
2. **Se `contas.saldo_disponivel_cents > 0` → 409 `BALANCE_NOT_ZERO`** com mensagem "Saque seu saldo antes de excluir a conta." (o app mostra o valor e um atalho pro Enviar).
3. Saldo zero → `users.status='suspended'`, `email` → `deleted+<userId>@laranja.site`, `fullName` → 'Conta excluída', revogar todos os `mobile_refresh_tokens`, desconectar sessão WhatsApp própria (Plano 1) se houver. **NUNCA apagar `transacoes`/`ledger_entries`/`cobrancas`** (retenção contábil/LGPD art. 16).
4. Página web `/privacidade` documenta esse processo (Task 0.7).

- [x] Testes (com saldo → 409; sem saldo → anonimiza + revoga), implementação, suite, deploy.

### Task 0.3: PIN pela API (sem isso, usuário criado no app não consegue enviar dinheiro)

**Files:** Create `src/routes/api/v2/security/pin-status.ts`, `pin.ts`. Reutilizar `src/services/security-key.ts` (`setSecurityKey`/`verifySecurityKey` — já existem; ler antes).

```
GET  /v2/security/pin-status → { success, pin_set: boolean }
POST /v2/security/pin        { pin: "6 dígitos", currentPin?: string }
  → cria se não existe; se existe, exige currentPin correto pra trocar
  → 422 INVALID_PIN_FORMAT | 401 INVALID_SECURITY_KEY
```

- [x] Testes, implementação, suite, deploy.

### Task 0.4: Status de transação, preview de taxa, decode de QR

**Files:** Create `src/routes/api/v2/transactions/$id.status.ts`, `src/routes/api/v2/fees/preview.ts`, `src/routes/api/v2/pix/decode.ts`.

```
GET /v2/transactions/:id/status   (dono apenas — cruza userId do token)
  → { success, status: 'pending'|'paid'|'expired'|'processing'|'completed'|'failed', paid_at? }
  -- cobre tanto cobrança (tabela cobrancas, criada no cashin) quanto envio (transacoes)
POST /v2/fees/preview   { amount, wallet, direction: 'cashin'|'cashout', fee_mode? }
  → { success, fee, net, payer_pays }   -- reutiliza resolveFeeConfig + fee-engine (cashInFace/cashInNet/cashOut)
POST /v2/pix/decode     { emv }
  → { success, key?, name?, amount?, description? }   -- via pix.decode do provider (DecodeResult de src/lib/payments/types.ts)
```

- [x] Testes por rota, implementação, suite, deploy.

### Task 0.5: Cobrança por email/WhatsApp na v2

**Files:** Create `src/routes/api/v2/cobranca/email.ts`, `whatsapp.ts`, `list.ts`. Extrair a lógica de `criarCobrancaEmailFn`/`criarCobrancaWhatsappFn` para funções puras compartilháveis em `src/services/cobranca-envio.ts` (server fn web e rota v2 chamam a MESMA função — zero duplicação; manter rate limit 5min e `wallet`).

- [x] Testes da extração (server fns web continuam idênticas — testes existentes não podem quebrar), rotas novas, suite, deploy.

### Task 0.6: Push tokens + disparo no pagamento

**Files:**
- Create: `migrations/0053_user_push_tokens.sql`, `src/db/schema/push-tokens.ts`, `src/services/push.ts` + `.test.ts`, `src/routes/api/v2/devices/index.ts`, `src/routes/api/v2/devices/$token.ts`
- Modify: o ponto de confirmação de pagamento (`processCobrancaWebhook` em `src/services/cobranca.ts` — onde `sendThankYouMessage` já é chamado) e a confirmação de cash-out (`completeCashOut` callers em webhook) para disparar push.

```sql
CREATE TABLE IF NOT EXISTS "user_push_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" uuid NOT NULL REFERENCES "users"("id"),
  "expo_token" text NOT NULL UNIQUE,
  "device_info" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
```

`src/services/push.ts`:
```ts
export async function registerPushToken(db: DB, userId: string, expoToken: string, deviceInfo?: string): Promise<void>; // upsert por expo_token
export async function removePushToken(db: DB, userId: string, expoToken: string): Promise<void>;
export async function sendPushToUser(db: DB, userId: string, title: string, body: string, data?: Record<string, string>): Promise<void>;
// POST https://exp.host/--/api/v2/push/send  body [{ to, title, body, data, sound: 'default' }]
// fire-and-forget com try/catch — push falho NUNCA quebra o fluxo de pagamento
// token com receipt DeviceNotRegistered → deletar da tabela
```
Disparos: PIX recebido → "Você recebeu R$ X,XX de <contraparte>"; envio confirmado → "Seu PIX de R$ X,XX foi concluído"; envio falhou → "Seu PIX falhou — valor devolvido ao saldo".

- [x] Testes (fetch do exp.host mockado), implementação, hook nos 2 pontos de confirmação, migration prod, suite, deploy.

### Task 0.7: Páginas públicas /privacidade e /termos

**Files:** Create `src/routes/privacidade.tsx`, `src/routes/termos.tsx`. Conteúdo: dados coletados (email, nome, CPF, telefone, transações), finalidades, compartilhamento com provedores (OnlyUp/GGPix), direitos LGPD, retenção contábil de transações, processo de deleção (referenciando o app e `suporte@laranja.site`), foro. Rodapé do site linka.

- [x] Implementar, deploy, conferir URLs públicas respondendo 200.

**GATE DE SAÍDA DA FASE 0:** todos os endpoints acima respondendo em prod via `curl` documentado em `docs/superpowers/fase0-smoke.md` (um comando por endpoint com output real colado).

---

# FASE 1 — Fundação do app (repo novo `laranjapay-app`)

> **⚠️ LOCALIZAÇÃO DA PASTA (obrigatório):** o app vive FORA da pasta do projeto web. NUNCA criar dentro de `/Users/r.montoya/projetos/ultrapay/` (nem como subpasta, nem como workspace do monorepo). Local correto: `/Users/r.montoya/projetos/laranjapay-app/` — pasta irmã, isolada, com git próprio. Motivos: toolchains conflitam (Vite/TanStack vs Metro/Expo), o tsconfig/eslint/node_modules do web não podem vazar pro app, e o deploy da Vercel não pode enxergar/buildar arquivos do app. Qualquer task deste plano que mexa em backend roda no repo `ultrapay`; qualquer task de app roda no repo `laranjapay-app` — nunca os dois no mesmo diff.

### Task 1: Scaffold + tema + navegação + CI

- [ ] **Step 1:** `cd /Users/r.montoya/projetos && npx create-expo-app@latest laranjapay-app` (template default com Expo Router + TS — repare: rodando a partir de `~/projetos`, NÃO de dentro de `ultrapay/`). `cd laranjapay-app && git init && git add -A && git commit -m "chore: scaffold expo"`. Anotar SDK exato no `README.md`. Conferir isolamento: `ls /Users/r.montoya/projetos/ultrapay/laranjapay-app` deve dar "No such file or directory".
- [ ] **Step 2:** Instalar: `npx expo install expo-secure-store expo-local-authentication expo-camera expo-clipboard expo-notifications expo-screen-capture` e `npm i @tanstack/react-query zustand react-native-qrcode-svg`.
- [ ] **Step 3:** Árvore de rotas (telas placeholder com o nome no centro):

```
app/_layout.tsx                 # QueryClientProvider + tema + gate de auth
app/(auth)/login.tsx
app/(auth)/criar-conta.tsx
app/(auth)/verificar-email.tsx
app/(auth)/esqueci-senha.tsx
app/(app)/_layout.tsx           # Tabs: Início | Extrato | (FAB Receber) | Cobrar | Perfil
app/(app)/index.tsx
app/(app)/receber.tsx
app/(app)/enviar/index.tsx
app/(app)/enviar/confirmar.tsx
app/(app)/cobrar/index.tsx      # escolhe canal
app/(app)/cobrar/email.tsx
app/(app)/cobrar/whatsapp.tsx
app/(app)/extrato/index.tsx
app/(app)/extrato/[id].tsx
app/(app)/scanner.tsx
app/(app)/criar-pin.tsx         # onboarding do PIN (novo — Task 0.3)
app/(app)/perfil/index.tsx
app/(app)/perfil/seguranca.tsx
app/(app)/perfil/excluir-conta.tsx
```

- [ ] **Step 4:** `src/ui/theme.ts` (exato):

```ts
export const colors = {
  orange: '#E25A12', orangeDark: '#C24A0E', ink: '#16181D',
  muted: '#6B7280', line: '#ECECEE', bg: '#F7F7F8', card: '#FFFFFF',
  success: '#16A34A', danger: '#DC2626', warning: '#D97706',
};
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { md: 12, lg: 18, xl: 24 } as const;
export const font = { title: 24, subtitle: 17, body: 15, caption: 12 } as const;
```

- [ ] **Step 5:** `app.json`:

```json
{
  "expo": {
    "name": "LaranjaPay",
    "slug": "laranjapay",
    "scheme": "laranjapay",
    "version": "1.0.0",
    "orientation": "portrait",
    "userInterfaceStyle": "automatic",
    "icon": "./assets/icon.png",
    "splash": { "image": "./assets/splash.png", "backgroundColor": "#E25A12" },
    "android": {
      "package": "com.laranjapay.app",
      "adaptiveIcon": { "foregroundImage": "./assets/adaptive-icon.png", "backgroundColor": "#E25A12" },
      "permissions": ["CAMERA"],
      "blockedPermissions": ["android.permission.RECORD_AUDIO"]
    },
    "plugins": ["expo-router", "expo-secure-store", ["expo-camera", { "cameraPermission": "Usamos a câmera apenas para ler QR codes PIX." }], "expo-notifications"]
  }
}
```

- [ ] **Step 6:** Assets: exportar da logo do repo web (`src/assets/laranajapay-icon.png`, 1000×1000) → `icon.png` 1024×1024, `adaptive-icon.png` (foreground com margem de segurança 25%), `splash.png` (logo centrada em fundo laranja).
- [ ] **Step 7:** CI — `.github/workflows/ci.yml`:

```yaml
name: ci
on: [push]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npx tsc --noEmit
      - run: npx jest --ci
```

- [ ] **Step 8:** `npx expo start` → navegar todas as placeholders no Expo Go. Commit `feat: navegação, tema, ci`.

### Task 2: Camada de API — client, tokens, tipos

**Files:** `src/api/client.ts`, `src/api/types.ts`, `src/auth/secure-tokens.ts` + testes jest (`src/api/__tests__/client.test.ts`).

**`src/auth/secure-tokens.ts` (exato):**
```ts
import * as SecureStore from 'expo-secure-store';
const ACCESS = 'lp_access'; const REFRESH = 'lp_refresh';
export async function getTokens() {
  const [access, refresh] = await Promise.all([SecureStore.getItemAsync(ACCESS), SecureStore.getItemAsync(REFRESH)]);
  return { access, refresh };
}
export async function setTokens(t: { access: string; refresh: string }) {
  await Promise.all([SecureStore.setItemAsync(ACCESS, t.access), SecureStore.setItemAsync(REFRESH, t.refresh)]);
}
export async function clearTokens() {
  await Promise.all([SecureStore.deleteItemAsync(ACCESS), SecureStore.deleteItemAsync(REFRESH)]);
}
```

**`src/api/client.ts` (exato — coração do app):**
```ts
import { getTokens, setTokens, clearTokens } from '@/auth/secure-tokens';
import { mensagemDoErro } from './erros';           // a tabela erro→mensagem deste plano, como Record
import { onSessionExpired } from '@/auth/session-events'; // callback registrado pelo store

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://api.laranja.site';

export class ApiError extends Error {
  constructor(public code: string, public status: number, message: string) { super(message); }
}

let refreshInFlight: Promise<boolean> | null = null;   // mutex: nunca 2 refresh paralelos
async function tryRefresh(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    try {
      const { refresh } = await getTokens();
      if (!refresh) return false;
      const res = await fetch(`${BASE_URL}/v2/auth/refresh`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refresh_token: refresh }),
      });
      if (!res.ok) return false;
      const j = await res.json();
      await setTokens({ access: j.access_token, refresh: j.refresh_token });
      return true;
    } catch { return false; }
  })();
  const ok = await refreshInFlight;
  refreshInFlight = null;
  return ok;
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const doFetch = async () => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (init.auth !== false) {
      const { access } = await getTokens();
      if (access) headers.authorization = `Bearer ${access}`;
    }
    return fetch(`${BASE_URL}${path}`, {
      method: init.method ?? 'GET', headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  };
  let res = await doFetch();
  if (res.status === 401 && init.auth !== false) {
    if (await tryRefresh()) res = await doFetch();
    else { await clearTokens(); onSessionExpired(); throw new ApiError('SESSION_EXPIRED', 401, mensagemDoErro('SESSION_EXPIRED')); }
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success === false) {
    const code: string = json?.error ?? 'UNKNOWN';
    throw new ApiError(code, res.status, mensagemDoErro(code, json?.message));
  }
  return json as T;
}
```

**`src/api/types.ts`:** interfaces espelhando cada contrato deste plano (Balance com `wallets`, Transaction, LoginResponse, etc.) — copiadas dos exemplos de `/docs`; comentário no topo: "fonte: https://api.laranja.site/docs — ao mudar a API, atualizar aqui".

- [ ] **Step 1:** Testes jest com `global.fetch` mockado: 200 ok; 401→refresh ok→retry; 401→refresh falha→SESSION_EXPIRED + clearTokens; erro da API vira ApiError com mensagem da tabela; 2 chamadas simultâneas com 401 disparam UM refresh só (mutex).
- [ ] **Step 2:** Implementar até verde. Commit.

### Task 3: Sessão + telas de auth completas

**Files:** `src/auth/session.ts` (Zustand), `src/auth/session-events.ts`, `src/auth/biometrics.ts`, telas `(auth)/*`, gate no `app/_layout.tsx`, `app/(app)/criar-pin.tsx`, `src/ui/` básicos (`Button`, `Input`, `AmountInput`, `PinPad`, `CodeInput`).

**Fluxos (nível macaco):**
1. **Login:** email+senha → `POST /v2/auth/login`. Se `TWO_FACTOR_REQUIRED`, o campo "Código do autenticador" aparece na MESMA tela e o botão vira "Confirmar". Sucesso → salvar tokens → `GET /v2/security/pin-status` → sem PIN? rota `criar-pin` obrigatória → home.
2. **Criar conta:** nome, CPF (máscara 000.000.000-00 + validação de dígito), email, senha (mín 8, barra de força) → `register` → tela `verificar-email` (6 dígitos, auto-submit, reenviar com countdown 60s) → login automático → criar-pin → home.
3. **Esqueci senha:** email → `forgot-password` → código+nova senha → `reset-password` → login.
4. **Gate:** boot → `hydrate()` lê tokens; sem tokens → `(auth)`; com tokens → se biometria habilitada, `LocalAuthentication.authenticateAsync({ promptMessage: 'Desbloqueie o LaranjaPay' })` antes de `(app)`.
5. **PinPad:** 6 dígitos, layout embaralhado a cada abertura (paridade com o web), feedback háptico por dígito.

- [ ] Steps: testes unit (store, validação CPF), telas, teste E2E manual contra prod (conta real de teste criada de ponta a ponta), commit.

### Task 4: FLAG_SECURE + higiene de segurança

- [ ] `expo-screen-capture`: `usePreventScreenCapture()` nas telas receber (QR), enviar/confirmar (PIN), extrato/[id].
- [ ] Grep no bundle: nenhum console.log de token; `EXPO_PUBLIC_*` só contém URL.
- [ ] Commit.

# FASE 2 — Dinheiro

### Task 5: Home
- [ ] Saldo (`GET /v2/balance`, React Query staleTime 15s, pull-to-refresh), toggle olho persistido, chips das 2 carteiras, ações rápidas, últimas 5 transações (`transactions/list` página 1), skeletons + EmptyState. Commit.

### Task 6: Receber
- [ ] AmountInput centavos-first → preview de taxa (`POST /v2/fees/preview` com debounce 400ms) → `POST /v2/transactions/cashin { amount, wallet, description }` → tela QR (`react-native-qrcode-svg` com `ecl="H"` + logo central 22% sobre fundo branco — paridade visual com o web), copiar copia-e-cola, polling `GET /v2/transactions/:id/status` 4s → `paid` → sucesso com haptics. Commit.

### Task 7: Enviar
- [ ] Form: chave (autodetect tipo — portar `detectPixKeyType` de `src/domain/pix.ts` do web para `src/lib/pix.ts` com os mesmos testes), valor, WalletPicker mostrando saldo por carteira e bloqueando se insuficiente, nome, documento condicional.
- [ ] Confirmar: resumo + taxa (preview) + PinPad → `POST /v2/transactions/cashout { external_id: <uuid gerado no client e mantido em state — retry reusa o MESMO>, amount, key, key_type, name, recipient_document?, wallet, security_key }`.
- [ ] Estados: 202→processando com polling; INSUFFICIENT_FUNDS→sugere outra carteira; INVALID_SECURITY_KEY→PIN de novo (3 erros→volta ao form); KEY_NOT_SET→rota criar-pin.
- [ ] Scanner (`expo-camera` + `POST /v2/pix/decode` → pré-preenche). Teste real R$1. Commit.

### Task 8: Cobrar (email/WhatsApp)
- [ ] Telas espelhando o web (valor, destinatário, descrição, wallet, cores preset), endpoints da Task 0.5, aviso se `emailSent/whatsappSent=false`, countdown do rate-limit 5min na UI, lista de enviadas com refetch 10s enquanto houver pending. Commit.

### Task 9: Extrato
- [ ] `useInfiniteQuery` sobre `transactions/list`, filtros (direção/status/período/carteira), agrupado por dia, busca. Detalhe com comprovante compartilhável (`react-native-view-shot` + `expo-sharing`). Commit.

# FASE 3 — Perfil, push, polimento

### Task 10: Push notifications
- [ ] `expo-notifications`: pedir permissão pós-login (não no boot), `getExpoPushTokenAsync` → `POST /v2/devices`; logout → `DELETE /v2/devices/:token`. Tap na notificação → deep link `laranjapay://extrato/<id>` (configurar handler no root). Testar recebendo PIX real com app em background. Commit.

### Task 11: Perfil + segurança + exclusão
- [ ] Perfil (`GET /v2/profile`), toggle biometria, trocar PIN (Task 0.3 com `currentPin`), sair (logout API + clear). Excluir conta: aviso → se `BALANCE_NOT_ZERO` mostra saldo e atalho pro Enviar → senha → confirmação final digitando "EXCLUIR" → sucesso → signed out. Commit.

### Task 12: Qualidade de release
- [ ] ErrorBoundary global, banner offline (NetInfo) + bloqueio de ações de dinheiro offline, revisão de loading/empty/erro em TODAS as telas, acessibilidade (labels nos touchables), OTA: `npx expo install expo-updates`, `runtimeVersion: { policy: 'appVersion' }`, canal por perfil de build; política: OTA só pra hotfix JS, mudança nativa = build novo.
- [ ] Maestro — `e2e/login.yaml` (exemplo do formato; criar também receber.yaml e enviar.yaml):

```yaml
appId: com.laranjapay.app
---
- launchApp
- tapOn: "Email"
- inputText: "teste-e2e@laranja.site"
- tapOn: "Senha"
- inputText: "${SENHA_TESTE}"
- tapOn: "Entrar"
- assertVisible: "Saldo disponível"
```
- [ ] Commit.

# FASE 4 — Play Store (nível macaco, click-by-click)

### Task 13: Contas e build

- [ ] **Step 1 (dono, semana 1 — verificação demora):** play.google.com/console → "Criar conta de desenvolvedor" → pagar US$25 → verificação de identidade (RG/CNH) e, se conta empresarial, CNPJ. Anotar: conta PESSOAL nova = obrigação de closed testing com 12+ testadores por 14 dias antes de produção.
- [ ] **Step 2:** `npm i -g eas-cli && eas login` (conta Expo) → `eas build:configure`. `eas.json`:

```json
{
  "cli": { "appVersionSource": "remote" },
  "build": {
    "preview":   { "distribution": "internal", "android": { "buildType": "apk" },
                   "env": { "EXPO_PUBLIC_API_URL": "https://api.laranja.site" } },
    "production": { "autoIncrement": true, "android": { "buildType": "app-bundle" },
                   "env": { "EXPO_PUBLIC_API_URL": "https://api.laranja.site" } }
  },
  "submit": { "production": { "android": { "track": "internal" } } }
}
```
- [ ] **Step 3:** `eas build -p android --profile preview` → instalar o APK num aparelho físico → passar TODOS os fluxos com dinheiro real de teste.
- [ ] **Step 4:** **Backup da keystore (inegociável):** `eas credentials -p android` → Download keystore → guardar em 2 lugares seguros fora do repo (gerenciador de senhas + drive). Perdeu = nunca mais atualiza o app.
- [ ] **Step 5:** `eas build -p android --profile production` → `.aab`.

### Task 14: Ficha da loja + formulários

- [ ] Play Console → Criar app → "LaranjaPay" → App → Finanças → Gratuito.
- [ ] **Ficha:** título "LaranjaPay — Conta PIX"; descrição curta (80 chars) "Receba, envie e cobre por PIX na hora."; descrição longa com bullets das funções; 6+ screenshots reais (Home, Receber com QR, Enviar, Cobrar, Extrato, Perfil) 1080×1920; feature graphic 1024×500 laranja com logo.
- [ ] **Data Safety:** coleta: email, nome, CPF (info financeira), telefone, transações → finalidade "funcionalidade do app" → criptografia em trânsito: sim → deleção solicitável: sim, URL `https://www.laranja.site/privacidade`.
- [ ] **Financial features declaration:** facilitador de pagamentos (não banco).
- [ ] **Content rating:** questionário → Finance → sem conteúdo sensível → 18+ (definir em Público-alvo).
- [ ] **Anúncios:** não contém. **Países:** somente Brasil.
- [ ] Privacy Policy URL: `https://www.laranja.site/privacidade`.
- [ ] Upload do `.aab` na track **Internal testing** → adicionar emails do time.

### Task 15: Rollout

- [ ] Internal: time valida tudo em prod (checklist: criar conta, PIN, receber R$1, enviar R$1, cobrar email+whats, push chegando, excluir conta de teste).
- [ ] **Closed testing:** 12+ testadores, 14 dias corridos (requisito Play pra contas novas). Durante a espera → executar Plano 5 (redesign) conforme Plano 6.
- [ ] Corrigir apontamentos do pre-launch report (Play roda o app em devices automáticos — ver crashes/ANRs no console).
- [ ] Production com rollout 20% → monitorar 48h (Play Console vitals + `vercel logs` dos endpoints v2) → 100%.

## Registro de riscos (com mitigação explícita)

| Risco | Mitigação |
|---|---|
| Review Google rígida pra fintech (pedem comprovação de vínculo/CNPJ) | Ter MEI/CNPJ + site institucional prontos; responder em <48h |
| 14 dias obrigatórios de closed testing | Já no cronograma (Plano 5 preenche a espera); recrutar 12 testadores na semana 3 |
| Perda de keystore | Task 13 Step 4 (backup duplo) |
| Bug no refresh/rotação desloga todo mundo | Testes do client.ts (Task 2) são gate; monitorar taxa de SESSION_EXPIRED nos logs |
| Drift entre types.ts do app e API real | Comentário-contrato + smoke da Fase 0; qualquer mudança de API atualiza `/docs` E `types.ts` no mesmo PR |
| Usuário deleta conta com saldo | 409 BALANCE_NOT_ZERO (Task 0.2) |
| Push permission negada | App funciona 100% sem push; pedir permissão em contexto (após 1º recebimento, não no boot) |
