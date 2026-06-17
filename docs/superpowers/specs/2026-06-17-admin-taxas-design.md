# Gestão de Taxas — Global + Por Usuário (Design)

**Data:** 2026-06-17
**Escopo:** Subsistema 3 — taxa global no banco (editável) + override por usuário (por direção).
**Pré-requisito:** Subsistema 0 (fundação admin).
**Branch:** `frontend-tanstack-migration`.

---

## 1. Objetivo

Tirar a taxa do código (`DEFAULT_FEE_CONFIG` hardcoded) e levar para o banco, editável pelo
admin: uma **taxa global** + **overrides por usuário** (cash-in e/ou cash-out independentes).
Os 3 fluxos de dinheiro (receber/cobrança, enviar/cashout, checkout de link) passam a usar a
taxa resolvida.

Critério de sucesso:
- Existe uma taxa global no banco (semeada com os valores atuais: 200 bps + R$0,50 por direção).
- Admin edita a global e define/limpa override por usuário (por direção).
- `resolveFeeConfig(db, userId)` retorna a config efetiva: global com overrides do usuário
  aplicados por campo (campo nulo = usa global).
- cobranca/envio/payment-link usam a taxa resolvida (não mais a constante).
- Mudanças de taxa são auditadas e gated por admin.

## 2. Modelo de dados

### 2.1 `fee_config` (global, linha única)
- `id text pk default 'global'` (singleton — sempre a linha `'global'`).
- `cash_in_percent_bps integer not null`, `cash_in_fixed_cents integer not null`,
  `cash_out_percent_bps integer not null`, `cash_out_fixed_cents integer not null`,
  `updated_at timestamptz`.
- Seed na migration: `('global', 200, 50, 200, 50)`.

### 2.2 `user_fees` (override por usuário, por direção, campos opcionais)
- `user_id uuid pk` (FK users), `cash_in_percent_bps integer null`,
  `cash_in_fixed_cents integer null`, `cash_out_percent_bps integer null`,
  `cash_out_fixed_cents integer null`, `updated_at timestamptz`.
- Campo nulo = herda a global. Linha ausente = sem override.

## 3. Resolução de taxa

Service `src/services/fee.ts`:
- `getGlobalFeeConfig(db): Promise<FeeConfig>` — lê a linha `'global'`; se ausente, retorna
  `DEFAULT_FEE_CONFIG` (fallback de segurança; nunca taxa zero por acidente).
- `setGlobalFeeConfig(db, config: FeeConfig)` — upsert da linha `'global'`.
- `getUserFees(db, userId)` — retorna a linha de override ou `null`.
- `setUserFees(db, userId, patch)` — upsert dos campos (cada campo pode ser número ou null).
- `clearUserFees(db, userId)` — remove a linha.
- `resolveFeeConfig(db, userId): Promise<FeeConfig>` — pega a global e, se houver `user_fees`,
  substitui cada campo não-nulo. Retorna `{ cashIn: FeeSchedule, cashOut: FeeSchedule }`.
- Validação: percentBps e fixedCents inteiros ≥ 0; percentBps < 10000 (100%).

`FeeConfig`/`FeeSchedule` continuam os de `@/domain/fee/fee-config`.

## 4. Wiring nos fluxos de dinheiro

Substituir `DEFAULT_FEE_CONFIG.cashIn/cashOut` por `resolveFeeConfig(db, userId)`:
- `src/services/cobranca.ts` (cash-in): resolve pela **conta que recebe** (`input.userId`).
  `cashInFace(input.valorCents, (await resolveFeeConfig(db, input.userId)).cashIn)`.
- `src/services/envio.ts` (cash-out): resolve pelo **remetente** (`input.userId`).
  `cashOut(input.amountCents, (await resolveFeeConfig(db, input.userId)).cashOut)`.
- `src/services/payment-link.ts` (cash-in do checkout): resolve pelo **dono do link**
  (`l.userId` / seller). Usar em `cashInFace`/`cashInNet`.
- Onde a chamada estiver dentro de `db.transaction(tx => ...)`, passar `tx` (não o `db` global)
  ao `resolveFeeConfig` para consistência transacional. Resolver a taxa ANTES de debitar/creditar.

## 5. Admin

- Server fns (gated `adminMiddleware`, auditadas):
  - `getTaxasFn` → `{ global: FeeConfig }`.
  - `setTaxaGlobalFn(config)` → audita `admin.fees.global`.
  - `getUserFeesFn(userId)` → override atual (ou null).
  - `setUserFeesFn(userId, patch)` → audita `admin.fees.user`.
  - `clearUserFeesFn(userId)` → audita `admin.fees.user.clear`.
- UI:
  - `src/routes/admin.taxas.tsx` — editar a taxa global (4 campos: % e fixo por direção;
    % exibido como porcentagem, convertendo de/para bps). Habilitar "Taxas" no `AdminShell`.
  - Seção de **override por usuário** na rota de detalhe `admin.usuarios.$userId.tsx`
    (mostrar override atual, formulário pra definir/limpar). Reaproveita server fns acima.

## 6. Segurança

- Toda leitura/escrita de taxa é admin-gated (server-side) e auditada com ip/userAgent.
- Fallback nunca-zero: sem linha global → `DEFAULT_FEE_CONFIG`.
- Validação server-side dos limites (bps ≥ 0 e < 10000; fixo ≥ 0).

## 7. Testes

- `resolveFeeConfig`: só global (sem override); override só cash-out (cash-in herda global);
  override parcial (um campo nulo herda); sem linha global → DEFAULT.
- `setGlobalFeeConfig`/`getGlobalFeeConfig` round-trip; `setUserFees`/`clearUserFees`.
- Regressão dos fluxos: cobranca/envio/payment-link continuam aplicando taxa correta
  (ajustar os testes existentes que assumem `DEFAULT_FEE_CONFIG` — o seed da global tem os
  mesmos valores, então o comportamento default não muda; testes que semeiam fee custom
  validam o override).

## 8. Fora de escopo

- Histórico/versionamento de taxas (auditoria já registra o evento).
- Taxa por faixa de valor (tiered). Moeda diferente de BRL.
