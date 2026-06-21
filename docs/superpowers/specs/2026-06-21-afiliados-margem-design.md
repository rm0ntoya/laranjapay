# Sistema de Afiliados + Fundação de Margem — Design

> Spec único e completo. Cobre a fundação financeira (margem real por transação a partir do custo BSPay) e o módulo de afiliados de ponta a ponta (indicação, comissão sobre margem, saques, antifraude, painel admin, área do afiliado, conta demo). Tudo no padrão financeiro/seguro/auditável do projeto (centavos inteiros, cálculo no backend, trilha de auditoria imutável). Construído sobre a infra existente: `fee_config`/`user_fees`, `cobrancas`/`transacoes`, ledger, `users` (role user/admin), admin panel, cliente BSPay (OAuth+Bearer).

## Princípios inegociáveis

1. **Cálculo financeiro só no backend.** Frontend exibe; nunca é fonte de verdade de taxa, margem, comissão, saldo ou status.
2. **Comissão só sobre a margem real da plataforma.** Nunca sobre volume bruto nem sobre a taxa cheia cobrada do cliente. Margem = taxa cobrada do cliente − custo do fornecedor (BSPay).
3. **Nada financeiro é apagado.** Comissão/saque cancelado ou bloqueado muda de status e guarda o motivo; registro permanece.
4. **Toda ação de admin é auditada.** Quem, quando, o quê, valor antigo, valor novo, motivo.
5. **Permissão validada no backend em toda rota de afiliado/admin.** Conhecer a URL não dá acesso.
6. **Saldo demo é 100% separado do real.** Nunca saca, nunca transfere, nunca vira comissão, nunca entra em relatório financeiro real.
7. **Dinheiro em centavos inteiros.** Percentuais em basis points (1% = 100 bps). Arredondamento de taxa para cima (favorece a casa), reusando o motor de taxa existente.

---

## MÓDULO 0 — Fundação de Margem (pré-requisito de tudo)

### Problema

Hoje `cobrancas.custoBspayCents`/`transacoes.custoBspayCents` existem mas ficam sempre `0` — o fluxo de cobrança nunca calcula o custo do fornecedor. O `fee_config`/`user_fees` só modela a taxa que a plataforma cobra do cliente, não o que a BSPay cobra da plataforma. Logo a margem real é desconhecida, e qualquer comissão calculada hoje sairia sobre a taxa cheia (prejuízo).

### Decisão: taxa do fornecedor = config manual + sugestão da API BSPay

- A taxa que a BSPay cobra **não vem na resposta do PIX** (`createQrCode` retorna só `bspayRef`/`qrCode`/`copyPaste`). É contratual.
- Fonte de verdade do cálculo: **valor salvo pelo admin**. A API BSPay `/payments/fees` é usada apenas para **sugerir/pré-preencher** o valor quando o admin abre a aba de taxas. Se a API falhar, a aba abre com o último valor salvo — nada trava.

### Schema (estende o existente, não cria tabela paralela)

`fee_config` (global) ganha:
- `supplier_cash_in_percent_bps` (int), `supplier_cash_in_fixed_cents` (int)
- `supplier_cash_out_percent_bps` (int), `supplier_cash_out_fixed_cents` (int)
- `supplier_synced_at` (timestamp, nullable) — quando foi sugerido pela API BSPay pela última vez.

`user_fees` (override por usuário) ganha os mesmos 4 campos (nullable) — permite custo de fornecedor diferente por cliente.

Resolução de taxa (igual hoje): override do usuário → fallback global. Agora resolve **dois** schedules por direção: o do cliente (existe) e o do fornecedor (novo).

### Cálculo por transação

Na criação da cobrança (cash-in) e no débito (cash-out), além da taxa do cliente já calculada:
- `custoBspayCents = fee(valorBaseCents, supplierSchedule)` — mesma função `fee()` (ceil + fixo).
- Grava `custoBspayCents` em `cobrancas` e propaga para `transacoes` no ledger (hoje passa 0; passa a passar o valor real).
- **Margem = `taxaCents − custoBspayCents`** — derivada na leitura (query), sem coluna nova denormalizada.
- Invariante: `custoBspayCents <= taxaCents` deve valer (custo nunca maior que o que cobramos); se config inverter (custo > taxa), o sistema rejeita salvar a config com erro claro (margem negativa não é permitida).

### Cliente BSPay

Novo método `getFees()` no cliente BSPay (`real.ts` + mock + interface): GET `/payments/fees` com o mesmo Bearer/OAuth já usado. Retorna o que a BSPay cobra (percentual/fixo por direção). Usado só pela aba de taxas para sugestão. O mock retorna valores fixos plausíveis para teste.

### UI admin

- **Aba "Personalizar taxas"** (`admin.taxas.tsx`, já existe): adiciona seção "Custo do fornecedor (BSPay)" com os campos de entrada/saída. Ao abrir, chama `getFees()` e mostra "BSPay cobra X% — usar este valor?" ao lado de cada campo (botão que preenche). O salvo é o que vale.
- **Dashboard admin** (`admin.index.tsx`): a métrica de receita passa a mostrar a quebra: **receita bruta** (Σ taxaCents), **custo BSPay** (Σ custoBspayCents), **margem real** (diferença). Esse é o número-base do sistema de afiliados.

### Migração

Backfill não reescreve histórico: transações anteriores ficam `custoBspayCents = 0` e a UI as exibe como "custo não registrado (pré-cálculo)". Apenas adiciona as colunas de supplier fee ao `fee_config`/`user_fees` (default = mesmos valores da taxa atual? Não — default supplier = 0 até o admin configurar, e a UI sinaliza "configure o custo do fornecedor para ver a margem real").

---

## MÓDULO 1 — Núcleo de Afiliados (indicação)

### Conceito de afiliado

Afiliado é uma **capacidade** sobre um usuário, não um terceiro role. `users.role` continua `user|admin`. Um usuário vira afiliado ao existir uma linha em `affiliates` com `status = 'active'`. Permissão de acessar área de afiliado = "tem `affiliates` ativo". Admin acessa tudo. Usuário comum sem `affiliates` não vê nem acessa nada de afiliado (validado no backend).

### Schema

`affiliates`:
- `id` (uuid pk), `user_id` (uuid, fk users, unique — um afiliado por usuário)
- `code` (text, unique) — código de indicação (gerado, editável pelo admin)
- `status` (enum: `active|blocked|suspended`)
- `commission_rate_bps` (int) — % da margem que o afiliado leva (default 2000 = 20%)
- `cookie_days` (int, default 30)
- `demo_balance_cents` (bigint, default 0) — saldo demonstrativo, editável pelo admin
- `can_withdraw_demo_balance` (boolean, **sempre false**, imutável — guard no backend)
- `debt_cents` (bigint, default 0) — débito por estorno pós-pagamento (ver Módulo 2)
- `created_at`, `updated_at`

`users` ganha: `referred_by_affiliate_id` (uuid, nullable, fk affiliates) — quem indicou este usuário (set uma vez, no cadastro; imutável depois sem ação de admin auditada).

`affiliate_clicks`:
- `id`, `affiliate_id` (fk), `ip_hash` (text — hash do IP, não o IP cru), `user_agent` (text), `landing_page` (text), `cookie_id` (text — id anônimo do cookie), `created_at`

`affiliate_conversions`:
- `id`, `affiliate_id` (fk), `referred_user_id` (fk users, unique — uma conversão por usuário indicado), `source_click_id` (fk affiliate_clicks, nullable), `created_at`

### Fluxo de indicação (link → cookie → código manual)

1. **Link:** `/r/:code` (ou `?ref=code` em qualquer rota pública). Ao acessar: registra `affiliate_clicks`, grava cookie `lp_ref` = `{ code, cookieId }` com validade `cookie_days` do afiliado, e redireciona pro destino. Cookie é httpOnly não (precisa ser lido no cadastro client-side? não — lido no servidor no cadastro). Decisão: cookie httpOnly lido server-side no submit do cadastro.
2. **Cookie:** persiste o código do afiliado no navegador pelo prazo configurado.
3. **Código manual:** o formulário de cadastro tem campo opcional "Código de indicação".

**Resolução da atribuição no cadastro (backend):**
- Se o usuário **digitou** um código válido → vence o cookie (intenção explícita).
- Senão, se há cookie com código válido → usa o do cookie.
- Senão → sem indicação.
- Resolvido o afiliado: cria `affiliate_conversions`, seta `users.referred_by_affiliate_id`.

**Antifraude na atribuição (backend, antes de gravar):**
- **Autoindicação bloqueada:** afiliado não pode indicar a si mesmo — mesmo `user_id`, mesmo email, mesmo CPF do dono do código → indicação recusada (cadastro segue sem afiliado).
- **Multi-conta suspeita → "em análise":** se o CPF/IP-hash/dispositivo do indicado bate com o do próprio afiliado (ou com outro indicado do mesmo afiliado de forma suspeita), a conversão é criada mas marcada para revisão; comissões desse indicado nascem `em_analise` e não liberam até o admin aprovar.

---

## MÓDULO 2 — Motor de Comissão

### Quando gera

Toda transação **confirmada** (status pago/concluído) de um usuário com `referred_by_affiliate_id` setado gera **um** registro de comissão para o afiliado responsável — **vitalício** (toda transação, enquanto a conta existir) e sobre **toda transação com margem** (cash-in PIX recebido **e** cash-out envios/saques — qualquer movimento onde a plataforma lucra margem).

### Fórmula (backend, em centavos)

```
margemCents      = taxaCents − custoBspayCents        (da transação)
commissionCents  = floor(margemCents × commission_rate_bps / 10000)
```

Arredonda **para baixo** na comissão (favorece a plataforma — nunca paga mais que a margem). Se `margemCents <= 0` (custo ≥ taxa), nenhuma comissão é gerada. A comissão usa a `commission_rate_bps` vigente do afiliado **no momento da transação** (travada no registro, não recalcula se mudar depois).

### Schema

`affiliate_commissions`:
- `id`, `affiliate_id` (fk), `referred_user_id` (fk users), `transaction_id` (fk transacoes, unique — uma comissão por transação)
- `transaction_amount_cents` (bigint), `client_fee_cents` (bigint), `supplier_cost_cents` (bigint), `platform_margin_cents` (bigint) — snapshot dos valores no momento (auditável)
- `commission_rate_bps` (int — travada), `commission_cents` (bigint)
- `status` (enum: `pendente|disponivel|paga|cancelada|bloqueada|em_analise`)
- `available_at` (timestamp, nullable — quando vira sacável), `paid_at` (nullable)
- `cancel_reason` (text, nullable)
- `created_at`, `updated_at`

### Ciclo de status

- Nasce **`pendente`** (ou `em_analise` se o indicado é suspeito, Módulo 1).
- **`pendente → disponivel`**: automático após o **prazo de liberação** configurável (global, default 30 dias) contado da confirmação da transação, **desde que** a transação não tenha sido estornada/cancelada e o indicado não esteja bloqueado. Implementado por um job/cron que varre comissões `pendente` vencidas e libera as limpas. Se houver flag (estorno/bloqueio), fica retida (`em_analise`) para o admin.
- **`disponivel → paga`**: quando incluída num saque aprovado e pago.
- **`em_analise`**: admin decide → `disponivel` ou `cancelada`/`bloqueada`.
- **`cancelada`/`bloqueada`**: admin, ou cascata de estorno; guarda `cancel_reason`; nunca apagada.

### Estorno / cancelamento (clawback)

- O admin marca a transação como estornada/cancelada (estrutura pronta para, no futuro, a BSPay enviar webhook de estorno/MED e automatizar).
- Cascata:
  - Comissão **ainda não paga** (`pendente`/`disponivel`/`em_analise`) → vira `cancelada` (com motivo). Some do saldo disponível.
  - Comissão **já paga** → vira `cancelada` e o valor é **adicionado ao `debt_cents` do afiliado**. Esse débito é **descontado das próximas comissões** antes de qualquer novo saque (saldo disponível efetivo = Σ disponíveis − `debt_cents`). Protege a plataforma de pagar sobre dinheiro que voltou. Registro permanece.

### Saldos do afiliado (todos derivados/segregados)

- **Comissão pendente** = Σ `pendente`.
- **Comissão disponível (bruta)** = Σ `disponivel`.
- **Disponível sacável (líquida)** = max(0, Σ disponivel − `debt_cents`).
- **Comissão paga** = Σ `paga`.
- **Saldo demo** = `affiliates.demo_balance_cents` (separado, nunca entra aqui).

---

## MÓDULO 3 — Saques

### Schema

`affiliate_withdrawals`:
- `id`, `affiliate_id` (fk), `amount_cents` (bigint), `pix_key` (text)
- `status` (enum: `solicitado|aprovado|pago|recusado`)
- `requested_at`, `approved_at` (nullable), `paid_at` (nullable), `rejected_reason` (text, nullable)
- `created_at`

### Fluxo

- Afiliado solicita saque informando valor + chave Pix. **Backend valida**: valor ≤ disponível sacável (líquida), valor ≥ **saque mínimo** configurável (global, default R$50), afiliado `active` (não `blocked`/`suspended`).
- Ao solicitar: as comissões `disponivel` que compõem o valor são "reservadas" (vinculadas ao saque) para não serem sacadas duas vezes.
- **Aprovação manual** pelo admin no início (reduz risco). Estrutura pronta para, no futuro, disparar o Pix automático via BSPay (mesmo motor de cashout existente).
- Admin **aprova** → status `aprovado`; admin **paga** (Pix por fora agora) → status `pago`, comissões vinculadas viram `paga` com `paid_at`. Admin **recusa** → status `recusado` com motivo, comissões voltam a `disponivel`.

---

## MÓDULO 4 — Painel Admin + Auditoria

### Auditoria (imutável)

`audit_logs`:
- `id`, `admin_user_id` (fk users), `action` (text), `entity_type` (text), `entity_id` (text), `old_value` (jsonb, nullable), `new_value` (jsonb, nullable), `reason` (text, nullable), `created_at`

Toda mutação sensível de admin grava um log: alterar taxa, alterar comissão/rate de afiliado, ativar/bloquear afiliado, aprovar/recusar saque, cancelar/bloquear comissão, editar saldo demo, marcar transação estornada. **Append-only** — sem update/delete (garantido na camada de service; não há rota que edite/remova log).

### Gestão de afiliados (admin)

- Ativar/desativar/suspender usuário como afiliado; gerar/editar `code`; definir `commission_rate_bps`, `cookie_days`; editar `demo_balance_cents`; alterar taxas (cliente e fornecedor) por escopo (global/usuário).
- Ver por afiliado: indicados, volume movimentado, margem gerada, comissão pendente/disponível/paga, saques (solicitados/aprovados/recusados), `debt_cents`, histórico completo.
- Marcar transação como estornada (dispara clawback); colocar comissão em análise; cancelar/bloquear comissão com motivo; suspender saque.

### Dashboard admin (afiliados)

Total de afiliados, ativos, bloqueados; clientes indicados; volume movimentado por afiliados; receita bruta cobrada dos clientes; custo BSPay; **margem real**; comissões pendentes/disponíveis/pagas; saques solicitados/aprovados/recusados; ranking de afiliados; análise por período; filtros por afiliado/cliente/status. (Campanha fica para v2.)

---

## MÓDULO 5 — Área do Afiliado + Conta Demo

### Área real (privada, permission-gated)

Rota de afiliado (ex. `/app/afiliado`) — backend valida `affiliates` ativo do usuário logado antes de retornar qualquer dado; usuário comum recebe 403 mesmo sabendo a URL.

Mostra: link de indicação, código, nº de cliques, nº de cadastros, nº de indicados aprovados, volume movimentado pelos indicados, margem líquida gerada para a plataforma, percentual de comissão, comissão pendente/disponível/paga, `debt_cents` (se houver), histórico de transações comissionadas (com a quebra valor/taxa/custo/margem/comissão por linha — transparência total), histórico de saques, botão "Solicitar saque" habilitado quando a disponível líquida ≥ mínimo.

UI sobre os primitivos já criados (`PageHeader`, `StatCard`, `Field`, `Button`, `Badge`, `EmptyState`).

### Conta demo (gravação de vídeo)

- O afiliado vê o **app real** (dashboard, extrato, etc.) mas com um **saldo/números demonstrativos** definidos pelo admin (`demo_balance_cents`) — em vez do saldo real, quando em "modo demo".
- O modo demo é um estado de visualização: nada nele é sacável/transferível/movimentável; não gera comissão; não entra em relatório real. Backend **bloqueia** qualquer operação financeira real enquanto em modo demo (guard explícito), e `can_withdraw_demo_balance` é sempre false.
- **Atalho discreto:** na conta demo, um gesto não-óbvio (default: **3 cliques no logo** em ~1,5s) abre a área real de afiliado. Não há botão visível "área de afiliado" na tela principal durante a gravação. O gesto/rota só funciona para usuários com `affiliates` ativo (validado no backend ao abrir a área real); para os demais, o gesto não faz nada.
- Nenhum dado sensível real (saldo real, CPF, etc.) aparece na tela enquanto em modo demo.

### Segurança da separação demo/real

- Saldo demo mora só em `affiliates.demo_balance_cents`, nunca no ledger/`contas`.
- Toda rota que move dinheiro real checa: usuário não está em modo demo **e** tem saldo real suficiente. Modo demo nunca toca o ledger.
- Relatórios financeiros e dashboards reais filtram explicitamente qualquer coisa demo.

---

## Controle de acesso (resumo)

| Papel | Acessa |
|---|---|
| **admin** (`users.role='admin'`) | Painel completo, configs, todos os afiliados, auditoria |
| **afiliado** (`affiliates` ativo) | Própria área real + própria conta demo; nada de outro afiliado; nada de admin |
| **usuário comum** | App normal; nenhuma rota/dado de afiliado (403 no backend) |

Toda rota de afiliado/admin valida permissão no servidor. URL conhecida não vaza dado.

## Testes (foco em dinheiro e segurança)

Por ser financeiro, testes de service contra Postgres real (padrão do projeto), cobrindo:
- **Margem:** custoBspayCents calculado e gravado; margem = taxa − custo; rejeita config com custo > taxa.
- **Comissão:** fórmula `floor(margem × rate/10000)`; rate travada no momento; margem ≤ 0 não gera; vitalício (várias transações do mesmo indicado geram várias comissões); cash-in e cash-out.
- **Atribuição:** código manual vence cookie; cookie quando sem código; autoindicação bloqueada; multi-conta suspeita → em_analise.
- **Liberação:** pendente→disponível após prazo só se sem estorno/bloqueio; retida se flag.
- **Clawback:** estorno antes do pagamento → cancelada; estorno depois → cancelada + debt_cents; disponível líquida desconta debt; nunca apaga registro.
- **Saque:** valida mínimo, disponível líquida, status afiliado; reserva comissões; aprovar→pago vira paga; recusar volta a disponível.
- **Permissão:** usuário comum 403 em rota de afiliado; afiliado não vê dados de outro; demo nunca toca ledger; `can_withdraw_demo_balance` sempre false.
- **Auditoria:** toda mutação de admin gera log; log é append-only (sem rota de update/delete).

## Fora de escopo (v2)

Campanhas (escopo/link/métrica por campanha — o campo de escopo já fica previsto no schema de taxas). Estorno automático via webhook BSPay (estrutura preparada; gatilho manual no v1). Pix de saque automático via BSPay (manual no v1). Detecção antifraude avançada por ML/device-fingerprint além de CPF/IP-hash.
