# Dashboard Administrativo — Fundação + Métricas (Design)

**Data:** 2026-06-16
**Escopo deste spec:** Subsistema 0 (Fundação admin) + Subsistema 1 (Métricas / Visão geral).
**Branch:** `frontend-tanstack-migration` (codebase oficial Lovable/TanStack).

> Este é o **primeiro** de uma série de specs do painel admin. Os demais subsistemas
> (rastreio de sessão/dispositivo, gestão de usuários + dossiê, gestão de taxas,
> notificações admin, segurança/2FA) terão specs e planos próprios. Ver §9 (Roadmap).

---

## 1. Objetivo

Entregar a base segura do painel administrativo e a tela de **Visão geral** com
métricas completas do negócio, calculadas a partir do nosso banco (`transacoes`,
`contas`) e do saldo real do BSPay.

Critério de sucesso:
- Apenas usuários com `role = 'admin'` acessam `/admin` (gate na rota **e** em toda server fn).
- A Visão geral mostra, por período (hoje / 7d / 30d / total): saldo BSPay, entradas,
  saques, receita de taxas, ticket médio, média de depósito, saldo total na plataforma,
  dias médios de retenção, e contadores de usuários/KYC — com gráficos.
- Toda ação/visão admin é registrada em `auditLog`.

## 2. Stack e convenções

- TanStack Start + Vite + Drizzle + Postgres. Rotas em `src/routes/*`, server fns em
  `src/lib/api/*.functions.ts` com `createServerFn().middleware([...])`.
- Dinheiro em centavos (bigint mode number). BSPay client em `@/lib/bspay/instance`
  (chamadas via node:https + proxy Fixie — ver memória `bspay-egress-fixie-proxy`).
- **Segurança (não-negociável):** toda decisão de acesso/saldo é server-side. `userId`
  e `role` SEMPRE resolvidos no servidor a partir da sessão; nunca confiar no cliente.

## 3. Subsistema 0 — Fundação admin

### 3.1 Role de admin
- Migration: adiciona enum `user_role = ('user','admin')` e coluna
  `users.role user_role NOT NULL DEFAULT 'user'`.
- Primeiro admin: marcado manualmente (`UPDATE users SET role='admin' WHERE email=...`),
  documentado no spec. Sem auto-promoção.

### 3.2 Decisão de arquitetura de acesso (avaliada)
Considerou-se **login admin separado** (tabela `admin_users` + página própria). Decisão:
usar **campo `role` em `users` + `/admin` gated + hardening**, porque o isolamento de
uma tabela separada não aumenta a segurança de forma relevante frente ao custo de
duplicação; a segurança real vem das proteções abaixo, aplicadas igualmente.

### 3.3 Gate duplo (server-side)
- `getAdminFn` (server fn): lê `userId` da sessão, busca `role` no banco, retorna
  `{ userId, role }`. Nunca recebe role do cliente.
- `adminMiddleware` (TanStack middleware): roda em **toda** server fn admin; resolve
  `userId` da sessão, valida `role==='admin'`; senão lança `ForbiddenError`. Disponibiliza
  `context.adminUserId`.
- Rota `src/routes/admin.tsx` (layout): `beforeLoad` chama `getAdminFn`; se não-admin,
  **redireciona/responde como 404** (não revela a existência do painel). Sessão ausente → `/auth`.

### 3.4 Auditoria
- Reusa a tabela `auditLog` existente (`actorUserId, action, resource, ip, userAgent, result`).
- Helper `adminAudit(db, { actorUserId, action, resource, ip, userAgent, result })`.
- O `adminMiddleware` captura `ip`/`userAgent` do request e registra um evento
  `admin.access` por requisição de mutação (views podem registrar de forma agregada para
  não inflar a tabela — decisão: registrar apenas ações de escrita + um `admin.login`).

### 3.5 Hooks para o futuro (subsistema 5)
- O `adminMiddleware` é o ponto único onde 2FA admin, cookie admin de TTL curto e
  allowlist de IP serão plugados depois — sem reescrever rotas.

### 3.6 Shell do painel
- `AdminShell` (layout) com sidebar: **Visão geral**, Usuários, Taxas, Notificações,
  Auditoria. Itens ainda-não-implementados aparecem desabilitados/"em breve".
- Reaproveita design system atual (tokens, glass, lucide-react). Header com período global.

## 4. Subsistema 1 — Métricas / Visão geral

### 4.1 Seletor de período
- `hoje | 7d | 30d | total`. Estado no client; passado como argumento às server fns.
- Cada métrica de período também calcula o **período anterior equivalente** para a
  variação percentual (ex.: 7d vs 7d anteriores). `total` não mostra variação.

### 4.2 Métricas (fonte e definição)
Todas restritas a transações `estado = 'completed'`, salvo indicado.

| Métrica | Definição |
|---|---|
| **Saldo BSPay** | `available` BRL via `GET /v2/account/balance` (§5). Não tem "período"; mostra snapshot + `blocked`/`pending`. |
| **Entradas** | Σ `valorBaseCents` de `direcao='cash_in'` no período. |
| **Saques** | Σ `valorBaseCents` de `direcao='cash_out'` no período. |
| **Receita de taxas** | Σ `taxaCents` (ambas direções) no período. |
| **Ticket médio** | média de `valorBaseCents` por transação no período (geral). |
| **Média de depósito** | média de `valorBaseCents` de `cash_in` no período. |
| **Saldo total na plataforma** | Σ (`contas.saldoDisponivelCents + saldoALiberarCents`). Snapshot. |
| **Dias médios de retenção** | ver §4.3. |
| **Usuários** | total, ativos (`status='active'`), KYC pendente (`kycStatus in ('pending','in_review')`). Snapshots. |

### 4.3 Dias médios de retenção (v1 = aproximação simples)
- **v1:** para cada `cash_out` completed no período, `retencao = createdAt(cash_out) −
  createdAt(último cash_in completed do mesmo usuário anterior ao saque)`. Média simples
  dessas durações, em dias. Saques sem depósito anterior são ignorados.
- **Evolução futura (documentada, fora do v1):** matching **FIFO ponderado por valor**
  (cada saque consome os depósitos mais antigos; média ponderada por valor). Vai para o
  spec de melhorias, não implementado agora.

### 4.4 Gráficos (dashboard cheio)
- **Linha**: entradas × saídas ao longo do período (buckets diários para 7d/30d, horários
  para hoje).
- **Barra**: receita de taxas por dia.
- **Pizza/rosca**: transações por `estado` e por `direcao`.
- **Cards** com sparkline pequeno por métrica (valor + variação % vs período anterior).
- Lib de gráficos: **recharts** (já instalado, `^2.15.4`), via o wrapper existente
  `src/components/ui/chart.tsx`.

### 4.5 Performance
- Agregações via SQL (`sum`/`avg`/`count`/`date_trunc`) em uma ou poucas queries, não em
  JS sobre linhas. Índices existentes em `transacoes (user_id, created_at)`; avaliar índice
  por `(created_at)` global no plano.
- Saldo BSPay: cache em memória ~30s (rate-limit 120/min). Falha do BSPay não derruba a
  página — card mostra "indisponível".

## 5. BSPay `getBalance()`

- Novo método no contrato `BspayClient`: `getBalance(): Promise<BalanceResult>`.
- `BalanceResult`: `{ availableCents, blockedCents, pendingCents, totalCents }` (BRL).
- `real.ts`: `GET {baseUrl}/account/balance` (Bearer, via o mesmo caminho node:https+proxy
  Fixie). Extrai `data.balances[]` onde `currency==='BRL'`, converte reais→centavos.
- `mock.ts`: retorna saldo fixo para dev/testes.

## 6. Arquitetura / arquivos

- **DB**: migration `users.role` (+ enum). `src/db/schema/users.ts` atualizado.
- **Domínio/serviço**:
  - `src/services/admin/access.ts` — `getAdminRole(db, userId)`, `assertAdmin`, `adminAudit`.
  - `src/services/admin/metrics.ts` — funções puras de agregação (recebem `db` + janela),
    cada métrica testável isoladamente.
- **BSPay**: `getBalance` em `types.ts`, `real.ts`, `mock.ts`.
- **Server fns**: `src/lib/api/admin.functions.ts` — `adminMiddleware`, `getAdminFn`,
  `getAdminMetricsFn(period)`, `getAdminBalanceFn`.
- **Rotas**: `src/routes/admin.tsx` (layout+gate), `src/routes/admin.index.tsx` (visão geral).
- **Componentes**: `src/components/admin/AdminShell.tsx`, `MetricCard.tsx`, gráficos.

## 7. Tratamento de erro

- Não-admin: rota responde 404; server fns lançam `ForbiddenError` (401/403 no client).
- BSPay indisponível: card de saldo degrada graciosamente; resto da página funciona.
- Sessão expirada: redireciona `/auth`.

## 8. Testes

- **Acesso**: usuário comum bloqueado na rota E em cada server fn admin; admin passa.
- **Métricas**: seed de `transacoes`/`contas` cobrindo cash-in/out, estados, períodos;
  assert de entradas, saques, taxas, ticket médio, média de depósito, saldo total,
  retenção (aproximação) e contadores. Casos de borda: zero transações, saque sem depósito.
- **BSPay getBalance**: mock de resposta `data.balances` com BRL e outras moedas; extrai BRL.
- **Auditoria**: ação admin grava linha em `auditLog` com ip/userAgent.

## 9. Roadmap (próximos specs — fora deste)

1. **2a — Rastreio sessão/dispositivo + histórico de login** (tabelas novas; login passa a
   registrar). Pré-requisito do dossiê.
2. **2b — Gestão de usuários + Dossiê** (lista/busca/detalhe, suspender/ativar, revisar KYC,
   export do dossiê: cadastro, dispositivos, logins, transações, saldo).
3. **3 — Gestão de taxas** (taxa global no banco + override por usuário; fee-engine lê do banco).
4. **4 — Notificações admin** (enviar para 1 / segmento / todos).
5. **5 — Segurança admin** (2FA admin, cookie admin TTL curto, allowlist de IP, viewer de auditoria).

## 10. Fora de escopo (deste spec)

- Qualquer item do §9.
- Edição de taxas (só leitura/receita aqui).
- Ações sobre usuários (só contadores aqui).
