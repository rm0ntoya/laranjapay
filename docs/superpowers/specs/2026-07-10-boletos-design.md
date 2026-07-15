# Sistema de Cobrança via Boleto — Design

> **Status:** aprovado em brainstorm (2026-07-10). Escopo: geração profissional de boletos
> bancários via Asaas, aba "Boletos" (gerar + listar/gerenciar), envio por email, lembretes
> automáticos fixos, entrega pós-pagamento opcional, e integração com Link de Pagamento
> (checkout público passa a aceitar boleto além de PIX). Sistema **separado** da infra de
> cobrança PIX existente (tabela/serviços/telas próprios), conforme decisão do usuário.

---

## 1. Contexto e motivação

Hoje o app recebe só por PIX (via `cobrancas` + `criarCobranca`). A carteira Asaas —
única das três (onlyup/ggpix/asaas) que suporta boleto bancário — abre a porta pra
cobrança por boleto usando o **mesmo endpoint** `POST /v3/payments`, trocando apenas
`billingType: 'PIX'` → `'BOLETO'` e adicionando `dueDate`, `discount`, `interest`,
`fine`. Confirmado na documentação oficial (docs.asaas.com/docs/cobrancas-via-boleto).

O pedido: um sistema de boleto **profissional**, com tudo que a Asaas oferece —
vencimento configurável, desconto para pagamento antecipado, juros + multa por atraso,
PDF do boleto (`bankSlipUrl`), linha digitável (`identificationField`), envio por email
ao cliente, acompanhamento (a vencer / vencidos / pagos), lembretes automáticos, e
cancelamento. Além disso: entrega de conteúdo digital opcional pós-pagamento (mesmo
conceito do Link de Pagamento), e o Link de Pagamento passa a poder aceitar boleto.

### Fatos técnicos confirmados (Asaas MCP + código atual)

| Fato | Fonte |
|---|---|
| Boleto = `POST /v3/payments` com `billingType: 'BOLETO'`, `dueDate` obrigatório | Asaas MCP `PaymentSaveRequestDTO` |
| Resposta traz `bankSlipUrl` (PDF), `invoiceUrl`, `nossoNumero`, `status`, `id` (`pay_...`) | Asaas MCP `PaymentGetResponseDTO` |
| Linha digitável: chamada **separada** `GET /v3/payments/{id}/identificationField` → `identificationField`, `barCode` | docs.asaas.com/docs/cobrancas-via-boleto |
| Desconto: `discount: { value, dueDateLimitDays, type: FIXED\|PERCENTAGE }` | `PaymentDiscountDTO` |
| Juros: `interest: { value }` (% ao mês); Multa: `fine: { value, type }` | `PaymentInterestRequestDTO` / `PaymentFineRequestDTO` |
| Cancelar: `DELETE /v3/payments/{id}` | Asaas MCP `search-endpoints` |
| Webhook é **billingType-agnóstico** — mesmo payload/eventos de PIX. Boleto pago em dia: `PAYMENT_CREATED → PAYMENT_CONFIRMED → PAYMENT_RECEIVED`. Pago atrasado: `... → PAYMENT_OVERDUE → PAYMENT_CONFIRMED → PAYMENT_RECEIVED` | docs.asaas.com/docs/payment-events |
| Webhook payload: `{ event, payment: { id, externalReference, ... } }` — mesmo shape já tratado em `webhook-handler.ts` | código atual |
| Cliente HTTP Asaas (`createAsaasHttp`) já existe, header `access_token`, sem proxy | `src/lib/payments/asaas/http.ts` |
| Resolução de customer Asaas (`resolveAsaasCustomerId`, cache local + grupo) já existe | `src/services/asaas-customer.ts` |
| Boleto pago **credita saldo** do usuário na carteira Asaas via `creditCashIn` (mesmo ledger do PIX) | design (§7) |

---

## 2. Decisões (resumo)

| Decisão | Escolha | Motivo |
|---|---|---|
| Reuso vs sistema novo | **Sistema separado** (tabela/serviços/telas próprios) | Escolha do usuário; boleto tem campos e ciclo de vida distintos do PIX (vencimento, juros/multa, sem QR) |
| Provedor | **Asaas apenas** (única carteira com boleto) | onlyup/ggpix não emitem boleto |
| Modelo de dinheiro | Boleto pago **credita saldo Asaas** via `creditCashIn` (ledger compartilhado) | Consistência: dinheiro recebido cai no mesmo saldo, aparece no extrato |
| Fee | `resolveFeeConfig(db, userId, 'asaas').cashIn` (mesma taxa de cash-in da carteira Asaas) | Boleto é um cash-in; sem taxa nova só pra boleto |
| Lembretes | **Fixos e automáticos** (3 dias antes / no dia / 3 dias após vencido), sem tela de config | Escolha do usuário |
| Entrega pós-pagamento | Opcional por boleto (conteúdo + email custom), mesmo conceito do Link de Pagamento | Pedido do usuário |
| Link de Pagamento | Ganha toggle "Aceitar boleto"; checkout público oferece PIX/Boleto quando ligado | Pedido do usuário |
| Roteamento de webhook | `externalReference` com prefixo `boleto:<id>` distingue boleto de cobrança PIX (`<id>` puro) | Um só endpoint, uma só busca, sem ambiguidade |
| Cancelamento | Permitido só enquanto `status='pending'`; chama `DELETE /v3/payments/{id}` + marca `canceled` | Não dá pra cancelar boleto pago/já creditado |
| Segredos de infra | Reusa `ASAAS_API_KEY`/`ASAAS_BASE_URL`/`ASAAS_WEBHOOK_TOKEN` (via `getCredential`) | Já configurados em `/admin/integracoes` |

---

## 3. Modelo de dados

### 3.1 Tabela nova `boleto_cobrancas`

```
id                          uuid PK default gen_random_uuid()
user_id                     uuid NOT NULL REFERENCES users(id)

-- Pagador (sempre informado explicitamente — boleto exige identificação)
payer_name                  text NOT NULL
payer_cpf_cnpj              text NOT NULL          -- só dígitos (11 ou 14)
payer_email                 text                   -- opcional; obrigatório se send_email_on_create
payer_phone                 text                   -- opcional; normalizado 55DDDNNNNNNNNN

-- Valor e descrição
valor_cents                 bigint NOT NULL        -- valor de face do boleto (o que o pagador paga na data)
taxa_cents                  bigint NOT NULL        -- taxa travada na criação (fee-engine cash-in asaas)
liquido_cents               bigint NOT NULL        -- preview do crédito líquido (valor - taxa)
custo_gateway_cents         bigint NOT NULL DEFAULT 0
descricao                   text

-- Vencimento e regras Asaas (opcionais)
due_date                    date NOT NULL          -- YYYY-MM-DD, >= hoje
discount_value              numeric                -- valor OU percentual do desconto (null = sem desconto)
discount_type               text                   -- 'FIXED' | 'PERCENTAGE' (null se sem desconto)
discount_due_date_limit_days integer               -- dias antes do venc. p/ aplicar desconto (0 = até o venc.)
interest_percent            numeric                -- % juros ao mês por atraso (null = sem juros)
fine_value                  numeric                -- valor/percentual da multa (null = sem multa)
fine_type                   text                   -- 'FIXED' | 'PERCENTAGE' (null se sem multa)

-- Estado
status                      text NOT NULL DEFAULT 'pending'  -- 'pending' | 'paid' | 'canceled'
                            -- "vencido" NÃO é um status persistido — é derivado:
                            -- (status='pending' AND due_date < CURRENT_DATE). Ver §8.

-- Dados retornados pela Asaas (cacheados)
asaas_payment_id            text                   -- pay_... (providerRef)
bank_slip_url               text                   -- URL do PDF do boleto
identification_field        text                   -- linha digitável (buscada sob demanda; cacheada)
invoice_url                 text                   -- fatura online Asaas (fallback de visualização)

-- Entrega pós-pagamento (mesmo conceito do payment_links)
has_delivery                boolean NOT NULL DEFAULT false
delivery_content            text
delivery_email_subject      text
delivery_email_body         text
delivery_sent_at            timestamptz

-- Envio por email na criação + reenvios
send_email_on_create        boolean NOT NULL DEFAULT false
email_sent_at               timestamptz            -- último envio do boleto por email (criação OU reenvio manual)

-- Lembretes fixos (trava anti-reenvio: NULL = ainda não enviado)
reminder_before_sent_at     timestamptz            -- lembrete "3 dias antes"
reminder_due_sent_at        timestamptz            -- lembrete "no dia do vencimento"
reminder_overdue_sent_at    timestamptz            -- lembrete "3 dias após vencido"

-- Vínculo de crédito quando pago
transacao_id                uuid REFERENCES transacoes(id)
paid_at                     timestamptz
canceled_at                 timestamptz
created_at                  timestamptz NOT NULL DEFAULT now()

INDEX boleto_cobrancas_user_idx (user_id, created_at)
INDEX boleto_cobrancas_due_idx (status, due_date)   -- alimenta cron de lembretes e filtros
INDEX boleto_cobrancas_asaas_id_idx (asaas_payment_id)
```

**Nota sobre tipos monetários:** `valor_cents`/`taxa_cents`/etc em **centavos** (bigint),
padrão do resto do código (`cobrancas`). Os campos de regra Asaas (`discount_value`,
`interest_percent`, `fine_value`) ficam em `numeric` porque a Asaas os recebe em reais/
percentual — a conversão acontece na borda do adapter (`toReais`).

### 3.2 Extensão de `payment_links`

```
+ accepts_boleto            boolean NOT NULL DEFAULT false
```

Só relevante quando `wallet = 'asaas'` (validado na server function: não deixa ligar
`accepts_boleto` se a carteira do link não for Asaas).

### 3.3 Extensão de `link_payments`

```
cobranca_id                 uuid REFERENCES cobrancas(id)          -- passa a ser NULLABLE
+ boleto_cobranca_id        uuid REFERENCES boleto_cobrancas(id)   -- NULLABLE
```

Invariante: **exatamente um** de (`cobranca_id`, `boleto_cobranca_id`) preenchido por
linha. A `unique` atual em `cobranca_id` continua (agora permite múltiplos NULL, que é
o comportamento correto do Postgres). Adicionar `unique` parcial em `boleto_cobranca_id`.

**Migração `NOT NULL` → NULLABLE de `cobranca_id`:** `ALTER COLUMN cobranca_id DROP NOT
NULL`. A unique constraint existente permanece válida (Postgres trata NULLs como
distintos numa unique index).

---

## 4. Camada de integração Asaas (boleto)

### 4.1 `src/lib/payments/asaas/boleto.ts` (novo)

Cliente dedicado a boleto — **não** entra na porta `PixProvider` (boleto não é PIX;
não tem `cashIn`/`cashOut`/`decode`). Reusa `createAsaasHttp` (`http.ts`).

```ts
export interface AsaasBoletoInput {
  asaasCustomerId: string;
  valueReais: number;          // valor de face
  dueDate: string;             // YYYY-MM-DD
  externalReference: string;   // SEMPRE prefixado: `boleto:<boletoCobrancaId>`
  description?: string;
  discount?: { value: number; dueDateLimitDays: number; type: 'FIXED' | 'PERCENTAGE' };
  interest?: { value: number };
  fine?: { value: number; type: 'FIXED' | 'PERCENTAGE' };
}

export interface AsaasBoletoResult {
  paymentId: string;           // pay_...
  bankSlipUrl: string;
  invoiceUrl: string;
  status: string;              // PENDING na criação
}

export interface AsaasBoletoClient {
  create(input: AsaasBoletoInput): Promise<AsaasBoletoResult>;
  /** GET /payments/{id}/identificationField → linha digitável. Chamada separada
   *  (Asaas não retorna na criação). Cacheada em boleto_cobrancas.identification_field. */
  getIdentificationField(paymentId: string): Promise<{ identificationField: string; barCode: string }>;
  /** DELETE /payments/{id}. Retorna { deleted: true } da Asaas. */
  cancel(paymentId: string): Promise<void>;
}

export function createAsaasBoleto(cfg: AsaasHttpConfig): AsaasBoletoClient
```

`create` monta o body:
```ts
{
  customer: input.asaasCustomerId,
  billingType: 'BOLETO',
  value: input.valueReais,
  dueDate: input.dueDate,
  externalReference: input.externalReference,  // "boleto:<id>"
  ...(input.description ? { description: input.description } : {}),
  ...(input.discount ? { discount: input.discount } : {}),
  ...(input.interest ? { interest: input.interest } : {}),
  ...(input.fine ? { fine: input.fine } : {}),
}
```

### 4.2 `src/lib/payments/asaas/boleto.mock.ts` (novo)

Mock determinístico pra testes/dev sem `ASAAS_API_KEY` (espelha o padrão de
`asaas/mock.ts`): `create` retorna `pay_mock_<uuid>` + `bankSlipUrl` fake;
`getIdentificationField` retorna linha digitável fixa; `cancel` no-op.

### 4.3 Instância memoizada em `src/lib/payments/instance.ts`

Adicionar `getAsaasBoleto(): Promise<AsaasBoletoClient>` — mesmo padrão de cache TTL 60s
de `getAsaasCustomers()`, lendo credenciais via `getCredential(db, 'asaas', 'API_KEY' |
'BASE_URL')`. Sem `ASAAS_API_KEY` resolvido → retorna o mock.

---

## 5. Serviços

### 5.1 `src/services/boleto.ts` (novo)

```ts
export interface CriarBoletoInput {
  userId: string;
  payerName: string;
  payerCpfCnpj: string;        // validado: 11 ou 14 dígitos
  payerEmail?: string;         // obrigatório se sendEmailOnCreate=true OU hasDelivery=true
  payerPhone?: string;
  valorCents: number;          // >= MIN_BOLETO_CENTS
  descricao?: string;
  dueDate: string;             // YYYY-MM-DD, >= hoje
  discount?: { valueReais: number; type: 'FIXED' | 'PERCENTAGE'; dueDateLimitDays: number };
  interestPercent?: number;    // % ao mês
  fine?: { valueReais: number; type: 'FIXED' | 'PERCENTAGE' };
  hasDelivery?: boolean;
  deliveryContent?: string;    // obrigatório se hasDelivery
  deliveryEmailSubject?: string;
  deliveryEmailBody?: string;
  sendEmailOnCreate?: boolean;
}

export async function criarBoleto(db, boletoClient, customersClient, input): Promise<BoletoCobranca>
export async function listBoletos(db, userId, filtro): Promise<BoletoListItem[]>
export async function getBoleto(db, { id, userId }): Promise<BoletoCobranca | null>
export async function cancelarBoleto(db, boletoClient, { id, userId }): Promise<void>
export async function getIdentificationField(db, boletoClient, { id, userId }): Promise<string>
export async function reenviarBoletoPorEmail(db, { id, userId }): Promise<void>
export async function processBoletoWebhook(db, ev): Promise<{ processed: boolean; creditedUserId?: string }>
export async function fulfillBoletoDelivery(db, boletoId): Promise<void>  // best-effort pós-pagamento
```

**`criarBoleto` — fluxo (ordem exata):**
1. Valida: `valorCents` inteiro ≥ `MIN_BOLETO_CENTS` (500); `payerCpfCnpj` normalizado 11/14 dígitos; `dueDate` parse válido e `>= hoje` (timezone America/Sao_Paulo); email presente se `sendEmailOnCreate` ou `hasDelivery`; `deliveryContent` presente se `hasDelivery`; desconto/juros/multa com percentuais em faixa sã (0 < pct ≤ 100).
2. `assertWalletEnabled(db, 'asaas')` — boleto exige a carteira Asaas ligada.
3. Resolve customer Asaas: `resolveAsaasCustomerId(db, customersClient, userId, { name, cpfCnpj, email, phone })` — payer sempre informado, então cai no branch `ensureAsaasCustomer` (cache/find/create).
4. Fee: `resolveFeeConfig(db, userId, 'asaas')`; `cashInFace(valorCents, feeCfg.cashIn)` (modo `absorb` — pagador paga o valor de face, taxa sai do recebível). Trava `taxaCents`, `liquidoCents`, `custoGatewayCents`.
5. INSERT em `boleto_cobrancas` com `status='pending'`, dados de pagador/valor/regras/entrega, `asaas_payment_id`/`bank_slip_url` ainda null.
6. `boletoClient.create({ externalReference: 'boleto:' + row.id, ... })` — converte centavos→reais e desconto (se `PERCENTAGE`, `value` é o %, se `FIXED`, converte reais).
7. UPDATE `boleto_cobrancas` com `asaas_payment_id`, `bank_slip_url`, `invoice_url`.
8. Se `sendEmailOnCreate`: `reenviarBoletoPorEmail` (best-effort — falha de email não desfaz o boleto já criado; loga e segue), grava `email_sent_at`.
9. Retorna a linha.

**Rollback:** se `boletoClient.create` lançar depois do INSERT (passo 6), deletar a linha
recém-criada (`DELETE ... WHERE id = row.id AND status='pending'`) e re-lançar — não deixa
boleto "fantasma" sem `asaas_payment_id`.

**`cancelarBoleto`:** carrega por (id, userId); se `status !== 'pending'` lança
`DomainError('INVALID_STATE')`; chama `boletoClient.cancel(asaas_payment_id)`; marca
`status='canceled'`, `canceled_at=now()`. Tolera 404 da Asaas (já deletado lá fora) —
marca canceled mesmo assim.

**`processBoletoWebhook`:** espelha `processCobrancaWebhook`, mas na tabela nova:
- Dedupe por `webhook_eventos.provider_event_id` (mesma tabela global).
- Eventos que confirmam pagamento: `PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED` → status PAID.
- `externalReference` chega como `boleto:<id>` — o **roteador** (§6) já removeu o prefixo antes de chamar; aqui `ev.externalId` é o UUID puro.
- Se pago: `creditCashIn(tx, { userId, idempotencyKey: boleto.id, valorBaseCents: valor_cents, taxaCents, custoGatewayCents, provider: 'asaas', providerRef: providerEventId })`; grava `transacao_id`, `status='paid'`, `paid_at`; bookkeeping de `link_payments` (se veio de checkout — via `boleto_cobranca_id`).
- `PAYMENT_DELETED` / `PAYMENT_BANK_SLIP_CANCELLED`: se ainda `pending`, marca `canceled` (cancelamento externo pelo painel Asaas). **Não** credita.
- Demais eventos (`PAYMENT_OVERDUE`, `PAYMENT_CREATED`, `PAYMENT_BANK_SLIP_VIEWED`, etc): ack silencioso (dedupe já registrado).

**`fulfillBoletoDelivery`:** chamado FORA da transação do webhook (best-effort). Carrega
boleto; se `has_delivery && delivery_content && payer_email && !delivery_sent_at`, envia
`sendDeliveryEmail(payer_email, { productName: descricao ?? 'Boleto', buyerName: payer_name,
deliveryContent, customSubject, customBody })`; grava `delivery_sent_at`.

### 5.2 `src/services/boleto-reminders.ts` (novo)

Lembretes **fixos**, sem configuração. Três gatilhos, cada um com sua coluna-trava:

| Gatilho | Condição (status='pending', não cancelado, não pago) | Coluna trava |
|---|---|---|
| Antes | `due_date = hoje + 3 dias` E `reminder_before_sent_at IS NULL` | `reminder_before_sent_at` |
| No dia | `due_date = hoje` E `reminder_due_sent_at IS NULL` | `reminder_due_sent_at` |
| Vencido | `due_date = hoje - 3 dias` E `reminder_overdue_sent_at IS NULL` | `reminder_overdue_sent_at` |

Só dispara pra boletos com `payer_email` preenchido (sem email não há canal). Datas
comparadas em America/Sao_Paulo (`(due_date)::date` vs `(now() AT TIME ZONE 'America/
Sao_Paulo')::date`).

```ts
export interface DueBoletoReminder {
  boleto: BoletoCobranca;
  kind: 'before' | 'due' | 'overdue';
}
export async function findDueBoletoReminders(db, now: Date): Promise<DueBoletoReminder[]>
export async function sendBoletoReminder(db, boleto, kind): Promise<{ sent: boolean }>
```

`sendBoletoReminder` monta o email por `kind` (assunto/corpo padrão — "Seu boleto vence
em 3 dias", "Seu boleto vence hoje", "Seu boleto está vencido") com valor, vencimento,
link do PDF (`bank_slip_url`) e linha digitável; envia via `sendBoletoReminderEmail`;
grava a coluna-trava correspondente com `now()`. Idempotente por construção (trava).

### 5.3 Emails novos — `src/lib/email/send.ts` + `templates.ts`

```ts
export async function sendBoletoEmail(to, args): Promise<void>          // envio do boleto (criação/reenvio)
export async function sendBoletoReminderEmail(to, args): Promise<void>  // lembrete before/due/overdue
```

Templates HTML profissionais (não texto cru), seguindo o padrão visual dos templates
existentes (`cobrancaEmailTemplate`): cabeçalho com marca LaranjaPay (laranja #FF6A00),
valor em destaque, data de vencimento, botão "Ver / pagar boleto" (link `bank_slip_url`),
linha digitável em bloco monospace copiável, e — no lembrete `overdue` — aviso de juros/
multa se configurados. `deliveryEmail` já existe e é reaproveitado pra entrega.

---

## 6. Roteamento do webhook

`src/lib/payments/asaas/webhook-handler.ts` (existente) hoje trata `payment.
externalReference` como o UUID de uma `cobranca` PIX. Passa a **inspecionar o prefixo**:

```ts
const ref = String(payment.externalReference ?? '');
if (ref.startsWith('boleto:')) {
  const boletoId = ref.slice('boleto:'.length);
  const r = await processBoletoWebhook(db, { providerEventId, externalId: boletoId, status: mappedStatus });
  if (r.creditedUserId) {
    // best-effort pós-pagamento (cada um em try/catch, nunca quebra o ack):
    await maybeAutoWithdraw(...)      // saque automático se configurado
    await fulfillBoletoDelivery(...)  // entrega digital
    // (sem resumeAfterPayment/funnel — esses são específicos de PIX/flows)
  }
  return OK();
}
// ... fluxo PIX atual (cobrança) inalterado
```

**Compatibilidade:** cobranças PIX existentes têm `externalReference = <uuid>` (sem
prefixo) — continuam caindo no branch atual. Zero migração de dados. A rota
`/api/webhook/asaas/$token` e a autenticação (token no path + header `asaas-access-token`)
não mudam.

**Fail-closed:** inalterado — token ausente/errado continua rejeitando (401/403) antes
de qualquer processamento.

---

## 7. Modelo de dinheiro e taxa

Boleto é um **cash-in** da carteira Asaas. Quando pago (webhook `PAYMENT_RECEIVED`):
- `creditCashIn` credita `liquido` no `saldo_disponivel` E `saldo_asaas` do usuário
  (mesma função/ledger do PIX Asaas), idempotente por `idempotencyKey = boleto.id`.
- Gera linha em `transacoes` (`direcao='cash_in'`, `provider='asaas'`) — aparece no
  extrato normalmente, com a carteira "PIX Turbo".
- Taxa: `resolveFeeConfig(db, userId, 'asaas').cashIn` — **mesma taxa de cash-in Asaas**
  já usada pelo PIX Asaas. Sem taxa nova exclusiva de boleto (YAGNI; admin pode
  diferenciar depois se quiser, via user-fees por carteira já existente).
- **Modo de taxa:** sempre `absorb` (pagador paga o valor de face do boleto; taxa sai do
  recebível). Boleto não tem "repassar taxa ao pagador" — o valor impresso no boleto é o
  que a Asaas registra. Juros/multa/desconto são aplicados pela Asaas por cima do face na
  liquidação; o `originalValue`/`interestValue` do webhook reconcilia (fase 2 — v1 credita
  o `valor_cents` de face travado; ver §10).

`MIN_BOLETO_CENTS = 500` (R$ 5,00 — mínimo prático da Asaas pra boleto).

---

## 8. Estados e derivação de "vencido"

`status` persiste só três valores: `pending | paid | canceled`. "Vencido" é **derivado**,
nunca gravado:

```
vencido  := status = 'pending' AND due_date < hoje(America/Sao_Paulo)
a_vencer := status = 'pending' AND due_date >= hoje
vencendo := status = 'pending' AND due_date IN [hoje, hoje+3]   (destaque na UI)
```

Motivo: um boleto "vencido" ainda pode ser pago (Asaas aceita pagamento após venc. com
juros/multa) — ele não muda de estado ao vencer, só ganha a marcação visual. Quando pago,
vira `paid` independentemente de ter vencido. Isso evita um job só pra "marcar vencido" e
mantém a verdade em uma única coluna (`due_date`) + relógio.

---

## 9. Server functions — `src/lib/api/boleto.functions.ts` (novo)

Todas com `authMiddleware`. Todas resolvem clients via `getAsaasBoleto()`/
`getAsaasCustomers()` (dynamic import, padrão do codebase).

```ts
criarBoletoFn         // POST: valida (zod) + criarBoleto; retorna { id, bankSlipUrl }
listBoletosFn         // GET: { filtro?: 'todos'|'pendente'|'vencendo'|'vencido'|'pago'|'cancelado' } → lista + resumo
getBoletoFn           // GET: { id } → detalhe (inclui identification_field, buscando sob demanda se null)
cancelarBoletoFn      // POST: { id } → cancelarBoleto
reenviarBoletoEmailFn // POST: { id } → reenviarBoletoPorEmail (exige payer_email)
```

`listBoletosFn` retorna também o **resumo** pro topo da tela (uma query agregada):
`{ pendenteTotalCents, pendenteCount, vencendoCount, vencidoTotalCents, vencidoCount,
pagoMesCents }`.

`getBoletoFn`: se `identification_field` está null e `status='pending'`, chama
`getIdentificationField` (Asaas), cacheia, retorna. (Linha digitável só existe após
registro do boleto, geralmente segundos após criação.)

### Zod (validação de borda) — `criarBoletoFn`

```ts
z.object({
  payerName: z.string().min(1).max(140),
  payerCpfCnpj: z.string().min(11),
  payerEmail: z.string().email().optional(),
  payerPhone: z.string().optional(),
  valorReais: z.number().positive(),
  descricao: z.string().max(500).optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  discount: z.object({ valueReais: z.number().positive(), type: z.enum(['FIXED','PERCENTAGE']), dueDateLimitDays: z.number().int().min(0) }).optional(),
  interestPercent: z.number().positive().max(100).optional(),
  fine: z.object({ valueReais: z.number().positive(), type: z.enum(['FIXED','PERCENTAGE']) }).optional(),
  hasDelivery: z.boolean().optional(),
  deliveryContent: z.string().optional(),
  deliveryEmailSubject: z.string().max(200).optional(),
  deliveryEmailBody: z.string().optional(),
  sendEmailOnCreate: z.boolean().optional(),
})
.refine(d => !(d.sendEmailOnCreate || d.hasDelivery) || !!d.payerEmail, 'email obrigatório')
.refine(d => !d.hasDelivery || !!d.deliveryContent, 'conteúdo de entrega obrigatório')
```

---

## 10. Cron de lembretes

`src/routes/api/cron/boleto-reminders.ts` (novo) — espelha `cobranca-reminders.ts`:
mesma `verifyQStashSignature` (QStash ou `CRON_SECRET` fallback), POST, chama
`findDueBoletoReminders(db, new Date())` e `sendBoletoReminder` por item, retorna
`{ ok, due, sent, failed }`.

`vercel.json` — nova entrada de cron (1x/dia de manhã, horário distinto dos outros pra
espalhar carga):
```json
{ "path": "/api/cron/boleto-reminders", "schedule": "0 9 * * *" }
```
(09:00 UTC ≈ 06:00 BRT — cedo o suficiente pra lembrete "no dia" chegar de manhã.)

---

## 11. Integração com Link de Pagamento

### 11.1 Criação/edição do link (`src/services/payment-link.ts`)
- `CreatePaymentLinkInput`/`UpdatePaymentLinkInput` ganham `acceptsBoleto?: boolean`.
- Validação: `acceptsBoleto=true` só permitido se `wallet === 'asaas'` — senão
  `DomainError('BOLETO_REQUIRES_ASAAS')`. UI esconde o toggle quando a carteira não é Asaas.
- Persiste em `payment_links.accepts_boleto`.
- Editor de link (`LinkEditor.tsx`): novo toggle "Aceitar pagamento por boleto" na seção
  de método de pagamento, visível só com carteira Asaas selecionada.

### 11.2 Checkout público (`src/routes/pay.$slug.tsx` + `services/payment-link.ts`)
- `PublicCheckout` DTO ganha `acceptsBoleto: boolean`.
- Quando `acceptsBoleto`, o checkout mostra um seletor **PIX | Boleto** (default PIX).
- Boleto no checkout exige mais dados do pagador que o PIX: **nome + CPF/CNPJ**
  obrigatórios (boleto não emite sem documento). Se o link já tem `cpfFieldMode`/
  `nameFieldMode`, força ambos como `required` quando o método escolhido é boleto.
- Boleto no checkout: **sem vencimento configurável pelo pagador** — usa `hoje + 3 dias`
  fixo (checkout é compra imediata; vencimento longo não faz sentido aqui). Sem juros/
  multa/desconto no checkout (v1).
- Nova função `criarBoletoCheckout(db, ...)`: análoga a `criarCheckoutCobranca` (a versão
  PIX), mas gera via `criarBoleto` + cria `link_payments` com `boleto_cobranca_id`. Herda
  a entrega do link (`has_delivery`/`delivery_content` do `payment_links`) — quando o
  boleto do checkout é pago, `fulfillBoletoDelivery` precisa buscar a entrega do **link**,
  não do boleto. → `fulfillBoletoDelivery` cobre os dois casos: entrega no próprio boleto
  (avulso) OU entrega herdada do link (via `link_payments` → `payment_links`).
- Página pós-criação do boleto no checkout: mostra o PDF/linha digitável (em vez do QR
  PIX), com polling de status igual ao PIX (reusa `getCheckoutStatus`, estendido pra
  aceitar boleto).

---

## 12. UI — telas (profissional, não amador)

Todas seguem o design system atual (`ui-pro/*`: `PageHeader`, `StatCard`, `SkeletonBlock`,
`EmptyState`), paleta laranja (#FF6A00), cards `rounded-3xl border border-border bg-card`,
layout desktop que **ocupa a largura** (grid 2 colunas com sidebar, `max-w-4xl`+) — nada
de card pequeno centralizado num viewport vazio.

### 12.1 Nova aba na sidebar
`AppShell.tsx`: entrada "Boletos" (ícone `FileText` ou `Barcode` do lucide) no grupo
"Vendas", rota `/app/boletos`. Registrar em `PAGE_TITLES`.

### 12.2 Rota `/app/boletos` — duas sub-abas internas: **"Gerar"** e **"Boletos"**

Tabs no topo (SegmentedControl `ui-pro`), default "Boletos" (a lista) quando já há
boletos; "Gerar" quando vazio.

### 12.3 Sub-aba "Gerar" (`/app/boletos`, tab=gerar)

Layout **grid 2 colunas** (`lg:grid-cols-[minmax(0,1fr)_360px]`):

**Coluna esquerda — formulário (card):**
- Seção "Dados do pagador": Nome completo, CPF/CNPJ (máscara), Email (com hint "necessário
  para envio e lembretes"), Telefone (opcional).
- Seção "Cobrança": Valor (input grande, R$), Descrição (opcional), Data de vencimento
  (date picker, default hoje+7, mínimo hoje).
- Seção colapsável "Desconto e encargos" (fechada por default): Desconto (valor/%, tipo,
  "até X dias antes do vencimento"), Juros ao mês (%), Multa (valor/%). Cada um com toggle
  liga/desliga.
- Seção "Entrega" (toggle "Entregar conteúdo após pagamento"): quando ligado, abre campos
  Conteúdo (textarea), Assunto do email, Corpo do email — mesmo componente/UX do Link de
  Pagamento.
- Toggle "Enviar boleto por email ao cliente agora".
- Botão "Gerar boleto" (gradient-brand, altura destacada).

**Coluna direita — prévia ao vivo (sidebar sticky):**
Card "Resumo do boleto" que atualiza conforme o form: pagador, valor, vencimento, desconto/
juros/multa resumidos, líquido estimado (valor − taxa), e os selos "Enviar por email" /
"Com entrega" quando ligados. Dá sensação de produto profissional (o usuário vê o que vai
gerar antes de gerar).

**Pós-geração:** modal/estado de sucesso com o boleto pronto — thumbnail do PDF, botão
"Baixar PDF", linha digitável copiável, "Enviar por email" (se não enviou), e "Ver em
Boletos".

### 12.4 Sub-aba "Boletos" (lista + gestão)

**Topo — dashboard de resumo:** 4 `StatCard` em linha:
`A receber (pendentes)` · `Vencendo (≤3 dias)` · `Vencidos` · `Recebido no mês`.
Cada card com valor + contagem + ícone temático; "Vencidos" em tom de alerta (amber/red).

**Filtros:** SegmentedControl `Todos | Pendentes | Vencendo | Vencidos | Pagos |
Cancelados`.

**Lista:** tabela/cards responsivos — cada linha: pagador (nome + doc mascarado), valor,
vencimento (com badge de status: "Pago" verde / "Vencendo" amber / "Vencido" red / "Pendente"
neutro / "Cancelado" cinza), e ações rápidas. Ordenada por vencimento (vencendo primeiro).
Mobile: cards empilhados; desktop: linhas de tabela com colunas alinhadas — ocupando a
largura toda.

**Detalhe (clique na linha → painel lateral ou modal):**
- Cabeçalho: valor grande, status, vencimento.
- Dados do pagador.
- Ações: "Baixar PDF", "Copiar linha digitável", "Reenviar por email" (se tem email),
  "Cancelar cobrança" (só se pending — com confirmação + aviso de irreversível).
- Se pago: data de pagamento, link pro extrato.
- Timeline de lembretes: quais já foram enviados (antes/no dia/vencido) com timestamp.

### 12.5 Empty states
"Gerar": nunca vazio (é um form). "Boletos" sem nenhum boleto: `EmptyState` com CTA
"Gerar seu primeiro boleto" → troca pra tab "Gerar".

---

## 13. Casos de borda

| Caso | Tratamento |
|---|---|
| Asaas desligada (toggle) na criação | `assertWalletEnabled('asaas')` lança → UI mostra "carteira indisponível" |
| `ASAAS_API_KEY` ausente | `getAsaasBoleto` retorna mock → em prod isso não acontece (key configurada); em dev/teste gera boleto fake |
| `boletoClient.create` falha após INSERT | rollback (DELETE da linha pending) + re-lança erro amigável |
| Linha digitável ainda não disponível | `getIdentificationField` pode 404 logo após criação; UI mostra "gerando linha digitável…" e tenta de novo |
| Cancelar boleto já pago | bloqueado (`INVALID_STATE`) — botão nem aparece se `status='paid'` |
| Cancelamento externo (painel Asaas) | webhook `PAYMENT_DELETED`/`PAYMENT_BANK_SLIP_CANCELLED` marca `canceled` |
| Boleto pago após vencimento (com juros/multa) | credita `valor_cents` de face (v1); `interestValue` do webhook é registrado mas não altera o crédito na v1 (ver §10 — reconciliação de `originalValue` é fase 2) |
| Webhook duplicado (retry Asaas) | dedupe por `webhook_eventos.provider_event_id` — idempotente |
| Email de lembrete sem `payer_email` | boleto sem email nunca entra em `findDueBoletoReminders` |
| Reenvio manual sem email | server function rejeita (`payer_email` obrigatório) |
| Entrega herdada de link vs avulsa | `fulfillBoletoDelivery` checa `link_payments.boleto_cobranca_id` → entrega do link; senão entrega do próprio boleto |
| Boleto do checkout: pagador sem CPF | checkout força nome+CPF `required` quando método=boleto |

---

## 14. Testes

- **`asaas/boleto.test.ts`**: `create` monta body correto (billingType BOLETO, externalReference `boleto:`, desconto/juros/multa presentes só quando informados); `cancel` chama DELETE; `getIdentificationField` parse.
- **`services/boleto.test.ts`**: `criarBoleto` happy path (mock) + validações (valor mínimo, doc inválido, dueDate no passado, email obrigatório quando sendEmail/hasDelivery, deliveryContent obrigatório); rollback ao falhar create; `cancelarBoleto` (bloqueia pago, tolera 404); `processBoletoWebhook` (credita saldo Asaas, idempotente, marca link_payment, PAYMENT_DELETED cancela sem creditar).
- **`services/boleto-reminders.test.ts`**: cada gatilho (before/due/overdue) dispara na janela certa; idempotência (coluna-trava evita 2º envio); boleto sem email ignorado; boleto pago/cancelado ignorado.
- **Webhook roteamento** (`webhook-handler.test.ts` — estender): `externalReference` com `boleto:` → `processBoletoWebhook`; sem prefixo → `processCobrancaWebhook` (regressão PIX).
- **Payment link**: `acceptsBoleto` rejeitado com carteira não-Asaas; checkout boleto cria `link_payments` com `boleto_cobranca_id`; `fulfillBoletoDelivery` entrega herdada do link.
- **Server functions**: zod refina email/deliveryContent obrigatórios.
- **Migração**: `cobranca_id` NULLABLE não quebra cobranças PIX existentes.

Baseline conhecido: 17 falhas pré-existentes por falta de Postgres local no sandbox — não
são regressão. Testes novos que exigem DB rodam com `DATABASE_URL_TEST`.

---

## 15. Fora de escopo (v1)

- Reconciliação de `originalValue`/`interestValue` (creditar valor pago com juros/multa em
  vez do face) — fase 2.
- Boleto parcelado / carnê (`installmentCount`) — a Asaas suporta, mas não pedido.
- Cartão de crédito/débito (a Asaas oferece no mesmo endpoint) — fora do pedido.
- Configuração de lembretes (textos/prazos editáveis) — decisão: fixos.
- Split de pagamento (`split`) — fora do pedido.
- Negativação Serasa (`paymentDunnings`) — fora do pedido.
- Boleto com vencimento configurável no checkout público (usa hoje+3 fixo).

---

## 16. Env / deploy checklist

1. `ASAAS_API_KEY`, `ASAAS_BASE_URL`, `ASAAS_WEBHOOK_TOKEN` — já configurados
   (`/admin/integracoes`, via `getCredential`). Boleto reusa os mesmos.
2. No painel Asaas → Webhooks: os eventos de cobrança já cadastrados
   (`PAYMENT_RECEIVED`, `PAYMENT_CONFIRMED`) cobrem boleto automaticamente (webhook
   billingType-agnóstico). Adicionar `PAYMENT_OVERDUE`, `PAYMENT_DELETED` e
   `PAYMENT_BANK_SLIP_CANCELLED` à seleção pra roteamento completo.
3. Pós-deploy: rodar migração nova manualmente (`DATABASE_URL=<prod> npx tsx
   src/db/migrate.ts` — prod não roda migration no deploy).
4. `vercel.json` cron novo (`/api/cron/boleto-reminders`) — deploy aplica automático.
5. Carteira Asaas (`wallet_asaas_enabled`) precisa estar ligada pra boleto funcionar.
