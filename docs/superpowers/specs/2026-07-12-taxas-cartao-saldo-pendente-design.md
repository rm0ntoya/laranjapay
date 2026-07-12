# Taxas de Cartão por Parcela + Saldo Pendente + Juros Repassados — Design

**Data:** 2026-07-12
**Contexto:** O checkout de cartão de crédito (Asaas) já funciona ponta a ponta (schema `card_cobrancas`, client `createAsaasCard`, webhook `processCardWebhook`, server fn `criarCheckoutCartaoFn`, form em `pay.$slug.tsx`). Hoje ele cobra uma taxa FIXA (reusa `resolveFeeConfig(tx, userId, 'asaas')`, a mesma de PIX/boleto) e credita o saldo do vendedor IMEDIATAMENTE no evento `RECEIVED`. Esta spec cobre três melhorias acopladas ao fluxo de cartão.

## Problema

1. **Taxa não reflete o custo real por parcela.** Nosso custo na Asaas varia com o número de parcelas (2,99% à vista → 4,29% em 13-21x). Cobrar taxa fixa faz margem negativa em parcelamento alto.
2. **Sem hold pós-liquidação.** Asaas libera o dinheiro em D+32; queremos segurar +2 dias como "Saldo Pendente" antes de liberar pro saque.
3. **Juros não são repassáveis por faixa.** Hoje `feeMode` é fixo por link inteiro. O vendedor quer definir "sem juros até Nx" — abaixo do limite ele absorve a taxa, acima o comprador paga.

## Custos reais da Asaas (cartão de crédito, cobrança online)

| Faixa | Parcelas | Custo Asaas |
|---|---|---|
| À vista | 1 | 2,99% + R$ 0,49 |
| Baixo | 2 a 6 | 3,49% + R$ 0,49 |
| Médio | 7 a 12 | 3,99% + R$ 0,49 |
| Alto | 13 a 21 | 4,29% + R$ 0,49 |

Limite atual de parcelamento no sistema é 12x (`link.maxInstallments`), então a faixa 13-21 é seedada mas não alcançável hoje — fica pronta pra quando/se subirmos o limite.

## Decisões

- **Taxa cobrada = custo + margem única global.** Admin edita os 4 custos + UMA margem (%+fixo). Ao salvar, `charged = cost + margin` por faixa é recalculado e gravado explícito. Runtime só lê `charged` (cobrado do vendedor) e `cost` (nosso custo → `custoGatewayCents`), sem recalcular nada.
- **Sem override por usuário** (só global por enquanto — dá pra adicionar depois, padrão `user_fees`).
- **Hold conta a partir do RECEIVED.** Não muda QUANDO a Asaas confirma; muda que, ao receber, o valor entra em "Saldo Pendente" por `hold_days` (default 2) antes de virar saldo disponível. Total desde a compra ≈ D+32 (Asaas) + 2 = ~D+34.
- **Saldo Pendente é calculado por consulta**, não um contador solto (evita divergência). `SUM(liquido_cents)` das cobranças de cartão recebidas mas não liberadas.
- **Estorno/chargeback já tratado** — reaproveita a lógica existente sem duplicar, porque o crédito (`cardcob:<id>`) só passa a existir na liberação: chargeback antes de liberar não acha crédito pra reverter (nada creditado ainda); depois de liberar reverte normal (saldo pode ficar negativo, já é assim).
- **Juros repassados por faixa via `maxInstallmentsNoInterest` no link.** `installments <= limite → absorb` (vendedor absorve, comprador paga face); `> limite → pass` (comprador paga face + taxa, vendedor recebe face cheio). Reusa `cashInFace`/`cashInNet` existentes.
- **Cartão de débito fica FORA desta spec** (produto Asaas diferente, sem parcelamento, fluxo próprio — vira spec separada).

## Arquitetura

### 1. Config de taxa de cartão

Duas tabelas novas:

- `card_settings` (1 linha, `id='global'`): `margin_percent_bps`, `margin_fixed_cents`, `hold_days` (default 2), `min_amount_cents` (default 500), `updated_at`.
- `card_fee_tiers` (4 linhas fixas): `id` (tier key), `min_installments`, `max_installments`, `cost_percent_bps`, `cost_fixed_cents`, `charged_percent_bps`, `charged_fixed_cents`, `updated_at`.

Serviço `card-fee.ts`:
- `getCardSettings(db)` → `{ marginPercentBps, marginFixedCents, holdDays, minAmountCents }`.
- `getCardFeeTiers(db)` → 4 rows.
- `setCardFeeConfig(db, { tiers: [{id, costPercentBps, costFixedCents}], marginPercentBps, marginFixedCents, holdDays, minAmountCents })` — grava custos + margem + settings; recalcula `charged = cost + margin` por tier.
- `resolveCardFee(db, installmentCount)` → `{ charged: FeeSchedule, cost: FeeSchedule }` (faixa cujo `[min,max]` contém `installmentCount`; fallback à faixa à vista se não achar).

### 2. Saldo Pendente (hold)

Colunas novas em `card_cobrancas`: `available_at timestamptz` (NULL até RECEIVED), `released_at timestamptz` (NULL até o cron liberar).

Fluxo:
- **RECEIVED** (`processCardWebhook`): NÃO chama mais `creditCashIn`. Só marca `status='received'`, `receivedAt=now()`, `availableAt=now()+holdDays`. (O `confirmCardCobranca` pending→confirmed continua, pra entrega/usedCount.)
- **Cron `card-balance-release`** (novo, diário): para cada `card_cobrancas` com `status='received' AND released_at IS NULL AND available_at <= now()`, faz claim atômico (`UPDATE ... SET released_at=now() WHERE id=? AND status='received' AND released_at IS NULL RETURNING`) e, se claimado, chama `creditCashIn` com a MESMA `idempotencyKey='cardcob:<id>'`.
- **Saldo Pendente exibido**: `SUM(liquido_cents) WHERE user_id=? AND status='received' AND released_at IS NULL`. Substitui a fonte do `saldoALiberarCents` (coluna que hoje é sempre 0) no dashboard, balance API e admin.
- **Chargeback/refund**: lógica atual intacta. Antes de liberar, `cardcob:<id>` não existe → sem reversão (nada creditado). Depois de liberar → reverte normal.

Race chargeback×cron: o claim condicional (`WHERE status='received'`) garante que se o chargeback flipou o status primeiro, o cron não claima (nada creditado); se o cron claimou primeiro, o chargeback posterior acha o `cardcob:` e reverte.

### 3. Juros repassados

Campo novo no link: `max_installments_no_interest int default 1` (0..maxInstallments).

Checkout (`criarCardCheckout`):
```
const { charged, cost } = await resolveCardFee(tx, installmentCount);
const effectiveFeeMode = installmentCount <= link.maxInstallmentsNoInterest ? 'absorb' : 'pass';
const result = effectiveFeeMode === 'pass' ? cashInNet(base, charged) : cashInFace(base, charged);
const custoGatewayCents = fee(result.payerPaysCents, cost);
```
- `absorb`: comprador paga `base` (face); vendedor recebe `base − taxa`.
- `pass`: comprador paga `base + taxa`; vendedor recebe `base` cheio.

Preview no checkout: server fn `previewCardInstallmentsFn(slug, amountCents?, couponCode?)` retorna, pra 1..maxInstallments, `{ installments, buyerTotalCents, perInstallmentCents, noInterest }`. O `CardCheckoutForm` chama e mostra o valor real por parcela (hoje mostra `amount/n` sem taxa). Mantém a matemática de taxa server-side (fonte única), não vaza config de tier pro client.

Editor de link: campo "Sem juros até Nx" ao lado de "Parcelamento máximo" (não pode exceder o máximo).

### Validação de mínimo

`resolveCardFee`/checkout valida `base >= card_settings.min_amount_cents` (default R$5,00, mesmo do PIX), aplicado APÓS cupom, com erro `AMOUNT_BELOW_MIN`.

## Telas

- **Admin `/admin/taxas-cartao`** (padrão `/admin/taxas-whatsapp`): 4 linhas de custo editável (pré-seedadas), campo de margem única, campo hold_days, campo min_amount; preview "R$100 na faixa X → cobrado R$Y / custo R$Z". Salva via `setCardFeeConfigFn` (admin middleware + audit).
- **Dashboard**: card "Saldo Pendente" (fonte = query de card_cobrancas). UI já existe (`saldoALiberarCents`), só troca a fonte.
- **Editor de link**: campo "Sem juros até Nx".
- **Checkout**: select de parcelas com valores reais + rótulo "sem juros"/"com juros".

## Testes

- `card-fee.test.ts`: `resolveCardFee` retorna a faixa certa (1→à vista, 6→baixo, 7→médio, 12→médio, fallback); `setCardFeeConfig` recalcula charged=cost+margin; `getCardSettings` defaults.
- `card-checkout.test.ts` (novos casos): RECEIVED marca `available_at`, NÃO credita saldo; refund antes de liberar não mexe em saldo; refund depois de liberar debita; feeMode dinâmico (installments<=limite absorve, >limite repassa); mínimo pós-cupom rejeita.
- `card-balance-release.test.ts`: libera só `available_at <= now()`; idempotente (2 execuções não creditam 2x); claim condicional pula cobrança que virou chargeback; não credita `released_at` já preenchido.
- `preview-card-installments`: valores por parcela batem com absorb/pass conforme limite.
- Migration: `card_fee_tiers` seed com os 4 custos; `card_settings` seed com defaults; colunas `available_at`/`released_at`/`max_installments_no_interest`.

## Fora de escopo

- Cartão de débito (spec própria).
- Override de taxa de cartão por usuário.
- Antecipação de recebíveis (a Asaas oferece; não expomos).
