# Dossiê do Usuário — Rastreio de Login + Gestão de Usuários (Design)

**Data:** 2026-06-16
**Escopo:** Subsistema 2a (rastreio de login/dispositivo) + Subsistema 2b (gestão de usuários + dossiê).
**Pré-requisito:** Subsistema 0 (fundação admin) já entregue — `adminMiddleware`, `assertAdmin`, `adminAudit`, role.
**Branch:** `frontend-tanstack-migration`.

---

## 1. Objetivo

Dar ao admin a capacidade de **investigar e gerir** cada usuário: ver/buscar usuários,
abrir um detalhe com todo o histórico, executar ações (suspender/reativar, ajustar limite,
revisar KYC) e **exportar um dossiê** completo (PDF + JSON). Para isso, passar a **registrar
eventos de login** (hoje a sessão é cookie stateless, sem rastro).

Critério de sucesso:
- Todo login (sucesso e falha) gera um `login_event` com IP e user-agent.
- `/admin/usuarios` lista/busca; `/admin/usuarios/$id` mostra detalhe + ações + dossiê.
- Dossiê reúne cadastro, saldo, KYC, dispositivos, histórico de login e transações,
  exportável em **PDF** (jsPDF) e **JSON**.
- Toda ação admin é gated (`adminMiddleware`) e auditada (`adminAudit`).

## 2. Subsistema 2a — Rastreio de login/dispositivo

### 2.1 Tabela `login_events` (append-only)
- `id uuid pk`, `user_id uuid null` (FK users; null quando o login falha e o usuário não
  foi identificado), `identifier text` (email/username tentado — útil em falhas),
  `ip text`, `user_agent text`, `success boolean not null`, `created_at timestamptz`.
- Índices: `(user_id, created_at)` e `(created_at)`.

### 2.2 Registrar no login
- `recordLoginEvent(db, { userId, identifier, ip, userAgent, success })` (service).
- `loginFn` (já captura `ip` via `clientIpFrom(getRequestHeaders())`): após chamar `login()`,
  registra o evento — `success=true` com `userId` quando autentica; `success=false` com
  `userId=null` e o `identifier` tentado quando falha. Captura `user-agent` dos headers.
- Não bloquear o login se o registro falhar (best-effort; log de erro).

### 2.3 Derivação de dispositivos
- `listarDispositivos(db, userId)`: agrupa `login_events` de sucesso por `user_agent`,
  retornando por dispositivo: `userAgent`, `primeiroAcesso`, `ultimoAcesso`, `acessos`,
  `ips` (distintos). v1 não tem revogação de sessão (sessão é stateless) — fica como
  subsistema futuro.

## 3. Subsistema 2b — Gestão de usuários + dossiê

### 3.1 Listagem/busca
- `listarUsuarios(db, { q?, status?, kyc?, limit, offset })`: busca por `q` em
  email/username/fullName/cpf (ILIKE / igualdade no cpf normalizado); filtros opcionais por
  `status` e `kycStatus`. Retorna itens (id, nome, email, username, cpf mascarado, status,
  kycStatus, saldo, createdAt) + total.

### 3.2 Detalhe
- `detalheUsuario(db, userId)`: cadastro completo, saldo (`contas`), kyc (`kycSessions`),
  contadores de transações (qtd, total entradas/saídas), nº de dispositivos e último login.

### 3.3 Ações (todas auditadas + gated)
- `suspenderUsuario` / `reativarUsuario`: alterna `users.status` ('suspended'/'active').
  **`login()` hoje NÃO checa status** — esta fatia adiciona em `src/services/auth.ts`:
  após validar a senha, se `u.status === 'suspended'` retornar `null` (mesmo tratamento de
  credencial inválida, sem revelar o motivo). Assim suspender bloqueia o acesso de fato.
- `ajustarLimiteDiario(db, userId, cents)`: atualiza `contas.dailyLimitCents` (valida ≥ 0).
- `revisarKyc(db, userId, decisao: 'approved'|'rejected')`: força `users.kycStatus`.
- Cada ação grava `adminAudit` com a ação (`admin.user.suspend`, etc.), `resource=userId`.

### 3.4 Dossiê
- `montarDossie(db, userId)`: objeto único com `cadastro`, `saldo`, `kyc`, `dispositivos`
  (2a), `logins` (últimos N eventos), `transacoes` (lista) e `geradoEm`.
- **JSON**: o server fn retorna o dossiê; a UI baixa como `.json`.
- **PDF**: gerado **no cliente** com jsPDF (mesmo padrão de `src/lib/comprovante-pdf.ts`,
  que roda no browser) a partir do dossiê JSON. Função `dossiePdf(dossie)` em
  `src/lib/admin/dossie-pdf.ts` → dispara download.
- Gerar dossiê é auditado (`admin.user.dossie`).

## 4. Arquitetura / arquivos

- **DB**: `src/db/schema/login-events.ts` (nova tabela) + export no índice; migration.
- **Services**:
  - `src/services/admin/login-events.ts` — `recordLoginEvent`, `listarDispositivos`, `listarLogins`.
  - `src/services/admin/usuarios.ts` — `listarUsuarios`, `detalheUsuario`, `suspenderUsuario`,
    `reativarUsuario`, `ajustarLimiteDiario`, `revisarKyc`, `montarDossie`.
- **Login**: modificar `src/lib/api/auth.functions.ts` (`loginFn`) para registrar evento.
- **Server fns**: `src/lib/api/admin-usuarios.functions.ts` — todas com `adminMiddleware`:
  `listarUsuariosFn`, `detalheUsuarioFn`, `suspenderUsuarioFn`, `reativarUsuarioFn`,
  `ajustarLimiteFn`, `revisarKycFn`, `montarDossieFn`.
- **PDF cliente**: `src/lib/admin/dossie-pdf.ts`.
- **UI**: `src/routes/admin.usuarios.tsx` (lista/busca), `src/routes/admin.usuarios.$userId.tsx`
  (detalhe + ações + botões de export). Habilitar "Usuários" no `AdminShell` (link `/admin/usuarios`).

## 5. Segurança

- Todas as server fns de usuário usam `adminMiddleware` (gate server-side) + `adminAudit`.
- Ações sensíveis (suspender, KYC, limite) auditadas com ip/userAgent do admin.
- Dossiê expõe dados sensíveis (CPF, transações) — acesso só admin; CPF exibido na listagem
  **mascarado**, completo só no dossiê/detalhe.
- `login_events` nunca grava senha; em falha grava só o identifier tentado.

## 6. Testes

- **2a**: `recordLoginEvent` grava; `loginFn` gera evento em sucesso e falha;
  `listarDispositivos` agrupa por user_agent com primeiro/último acesso e ips.
- **2b**: `listarUsuarios` (busca por email/cpf/username, filtros, paginação);
  `detalheUsuario`; `suspenderUsuario`/`reativar` muda status; `ajustarLimiteDiario` valida;
  `revisarKyc` muda kycStatus; `montarDossie` reúne todas as seções; acesso negado a não-admin.

## 7. Fora de escopo

- Revogação de sessão / logout remoto (sessão é stateless) — subsistema futuro.
- Geolocalização de IP, fingerprint avançado de dispositivo.
- Edição de dados cadastrais do usuário pelo admin.
