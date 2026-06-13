# Plano 3: Receber — Cobrança PIX (QR + status) — Design

**Goal:** Usuário cria uma cobrança PIX (valor + descrição opcional), recebe um QR code / código copia-e-cola gerado pela bspay, acompanha o status em tempo quase real, e — quando o pagador paga — o webhook da bspay credita automaticamente o saldo via ledger já existente (Plano 1).

**Architecture:** Nova tabela `cobrancas` representa o ciclo de vida de uma cobrança (pending → paid/expired), com taxa travada no momento da criação (fee-engine `cashInFace`). Adapter real da bspay (`src/lib/bspay/real.ts`) implementa `BspayClient` (interface do Plano 1) contra a API real (`https://api.bspay.co`), com fallback automático para o mock (`createMockBspay`) enquanto a conta bspay não está aprovada. Webhook da bspay (sem assinatura documentada) é protegido por um token no path da URL + dedupe por `transactionId` em `webhookEventos` (mesmo padrão do Plano 1/2). Crédito de saldo reaproveita `creditCashIn` (Plano 1) sem alterações.

**Tech Stack:** Next.js App Router, Drizzle ORM, Postgres, lib `qrcode` (renderização client-side do QR a partir do payload copia-e-cola), Vitest.

---

## 1. bspay — o que sabemos da API real (via https://bspay.readme.io)

| Operação | Endpoint | Método | Auth |
|---|---|---|---|
| Token de acesso | `/v2/oauth/token` | POST | `Authorization: Basic base64(client_id:client_secret)` |
| Gerar QR Code (cash-in) | `/v2/pix/qrcode` | POST | `Authorization: Bearer {token}` |
| Fazer pagamento (cash-out) | `/v2/pix/payment` | POST | `Authorization: Bearer {token}` |
| Consultar transação | `/v2/consult-transaction` | POST | `Authorization: Bearer {token}` |
| Consultar saldo | `/v2/balance` | POST | `Authorization: Bearer {token}` |
| Webhook pagamento (cash-in) | (configurado via `postbackUrl`) | POST recebido | — sem assinatura documentada |

**Token**: assumimos OAuth2 `client_credentials` (padrão de mercado, não 100% confirmado pela doc). Response esperado: `{ access_token, expires_in, token_type }`. Adapter cacheia o token em memória e renova quando `expires_in` expira (margem de 30s).

**Criar QR code** — request:
```json
{ "amount": "15.00", "external_id": "<cobranca-id>", "postbackUrl": "https://APP_URL/api/webhooks/bspay/<token>", "payerQuestion": "<descricao>" }
```
`amount` é string/float em **reais** (não centavos) — adapter converte `cents / 100`.

Response: schema exato não documentado pela bspay. Adapter faz parsing defensivo, tentando nesta ordem:
- `bspayRef`: `body.transactionId ?? body.transaction_id ?? body.idTransaction`
- `qrCode`/`copyPaste` (string copia-e-cola EMV): `body.qrcode ?? body.qr_code ?? body.copy_paste ?? body.pix_copy_paste`

Se nenhum campo de QR for encontrado na resposta, o adapter lança `Error('bspay: resposta de createQrCode sem campo de QR code reconhecido')` — erro de integração genuíno (não um "caso que não pode acontecer"), fica visível em logs/Sentry até validarmos contra sandbox real.

**Webhook de pagamento** — payload (confirmado pela doc):
```json
{
  "requestBody": {
    "transactionType": "RECEIVEPIX",
    "transactionId": "c327ce8bee2a18565ec2m1zdu6px2keu",
    "external_id": "<cobranca-id>",
    "amount": 15.00,
    "paymentType": "PIX",
    "status": "PAID",
    "dateApproval": "2024-10-07 16:07:10",
    "creditParty": { "name": "...", "email": "...", "taxId": "..." },
    "debitParty": { "bank": "...", "taxId": "..." }
  }
}
```

**Segurança do webhook**: bspay não documenta header de assinatura. Mitigação: a `postbackUrl` registrada inclui um token secreto gerado por nós (`BSPAY_WEBHOOK_TOKEN`) no path — `POST /api/webhooks/bspay/[token]`. Requests com token incorreto retornam 404. Dedupe adicional por `webhookEventos.providerEventId = transactionId` (mesma técnica do Plano 1/2) cobre retries.

## 2. Esquema: nova tabela `cobrancas`

```ts
// src/db/schema/cobrancas.ts
export const cobrancaStatus = pgEnum('cobranca_status', ['pending', 'paid', 'expired']);

export const cobrancas = pgTable('cobrancas', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id),
  valorBaseCents: bigint('valor_base_cents', { mode: 'number' }).notNull(), // valor que o pagador paga
  taxaCents: bigint('taxa_cents', { mode: 'number' }).notNull(),            // travada na criação (fee-engine)
  liquidoCents: bigint('liquido_cents', { mode: 'number' }).notNull(),      // preview do crédito líquido
  custoBspayCents: bigint('custo_bspay_cents', { mode: 'number' }).notNull().default(0),
  descricao: text('descricao'),
  bspayRef: text('bspay_ref'),
  qrCode: text('qr_code'),          // payload copia-e-cola (EMV) retornado pela bspay
  status: cobrancaStatus('status').notNull().default('pending'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  transacaoId: uuid('transacao_id').references(() => transacoes.id),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => ({
  byUser: index('cobrancas_user_idx').on(t.userId, t.createdAt),
}));
```

`valorBaseCents`/`taxaCents`/`liquidoCents` calculados na criação via `cashInFace(valorCents, DEFAULT_FEE_CONFIG.cashIn)` e travados — garante que o crédito no pagamento usa exatamente os números mostrados ao usuário, mesmo que a config de taxa mude depois.

Expiração: `expiresAt = now + 30min` (PIX QR estático típico). Expiração só afeta UI/polling (para de mostrar QR ativo); se um webhook de pagamento chegar depois do `expiresAt`, ainda creditamos (dinheiro já entrou — não tem como "rejeitar" um PIX recebido).

## 3. Serviço `src/services/cobranca.ts`

```ts
export async function criarCobranca(db, bspay, input: { userId, valorCents, descricao?, postbackUrl }): Promise<Cobranca>
```
- Valida `valorCents > 0`.
- `cashInFace(valorCents, DEFAULT_FEE_CONFIG.cashIn)` → `{ feeCents, netCreditCents }`.
- INSERT em `cobrancas` (status `pending`, `expiresAt = now()+30min`) para obter o `id`.
- `bspay.createQrCode({ amountCents: valorCents, externalId: cobranca.id, description: descricao })`.
- UPDATE `cobrancas` com `bspayRef`, `qrCode`.
- Retorna a linha completa.

Se `createQrCode` falhar, a cobrança fica `pending` sem `qrCode` — UI mostra erro e oferece "tentar novamente" (reemitir QR via novo endpoint `POST /api/cobrancas/[id]/retry` que apenas re-chama `createQrCode` para a cobrança existente).

```ts
export async function processCobrancaWebhook(db: DB, ev: { providerEventId, externalId, status, contraparte? }): Promise<{ processed: boolean }>
```
Tudo em **uma única transação**:
1. INSERT em `webhookEventos` com `onConflictDoNothing(providerEventId)` — se 0 linhas, já processado, retorna `{processed:false}`.
2. Se `status !== 'PAID'`, retorna `{processed:true}` (ack, sem ação — só tratamos confirmação de pagamento neste plano).
3. SELECT `cobrancas WHERE id = externalId`. Se não encontrar, `throw NotFoundError`.
4. Se `cobranca.status === 'paid'`, retorna `{processed:true}` (defesa extra, não deveria ocorrer dado o dedupe).
5. `creditCashIn(tx, { userId: cobranca.userId, idempotencyKey: cobranca.id, valorBaseCents: cobranca.valorBaseCents, taxaCents: cobranca.taxaCents, custoBspayCents: cobranca.custoBspayCents, contraparte: ev.contraparte, bspayRef: ev.providerEventId })`.
6. UPDATE `cobrancas SET status='paid', paidAt=now(), transacaoId=<id da transação criada>`.

```ts
export async function getCobranca(db, { id, userId }): Promise<Cobranca | null>
```
Para o endpoint de status — filtra por `userId` (ownership).

## 4. Adapter real bspay — `src/lib/bspay/real.ts`

```ts
export function createRealBspay(cfg: { baseUrl: string; clientId: string; clientSecret: string; postbackUrl: string; fetchImpl?: typeof fetch }): BspayClient
```
- `getToken()`: cache `{ token, expiresAt }` em closure. Se `Date.now() >= expiresAt - 30_000`, refaz `POST {baseUrl}/oauth/token` com header `Authorization: Basic base64(clientId:clientSecret)`, body `{ grant_type: 'client_credentials' }`. Lança erro se a resposta não tiver `access_token`.
- `createQrCode(input)`: `POST {baseUrl}/pix/qrcode` com Bearer token, body `{ amount: (input.amountCents/100).toFixed(2), external_id: input.externalId, postbackUrl: cfg.postbackUrl, payerQuestion: input.description }`. Parsing defensivo de resposta (seção 1).
- `makePayment(input)`: `POST {baseUrl}/pix/payment`, body `{ amount: (input.amountCents/100).toFixed(2), external_id: input.externalId, description: input.description, creditParty: { key: input.creditParty.pixKey, keyType: input.creditParty.pixKeyType, name: input.creditParty.name } }`. Resposta mapeada: `status: body.status === 'PAID' || body.status === 'COMPLETED' ? 'accepted' : 'rejected'`, `bspayRef: body.transactionId ?? body.transaction_id`.

`makePayment` é construído agora (interface completa, usado pelo Plano 4) mas sem UI neste plano — Plano 4 (cash-out) consome o adapter já pronto.

## 5. Seleção do client — `src/lib/bspay/instance.ts`

```ts
import { createMockBspay } from './mock';
import { createRealBspay } from './real';

const hasRealCreds = !!(process.env.BSPAY_CLIENT_ID && process.env.BSPAY_CLIENT_SECRET);

export const bspay = hasRealCreds
  ? createRealBspay({
      baseUrl: process.env.BSPAY_BASE_URL ?? 'https://api.bspay.co/v2',
      clientId: process.env.BSPAY_CLIENT_ID!,
      clientSecret: process.env.BSPAY_CLIENT_SECRET!,
      postbackUrl: `${process.env.APP_URL}/api/webhooks/bspay/${process.env.BSPAY_WEBHOOK_TOKEN}`,
    })
  : createMockBspay();
```
Enquanto a conta bspay não é aprovada, `BSPAY_CLIENT_ID`/`BSPAY_CLIENT_SECRET` ficam ausentes → mock automático, app continua funcional. Quando as credenciais chegarem, basta setar as env vars (sem mudança de código).

Novas env vars (`.env.example` + `.env.local`):
```
BSPAY_BASE_URL=https://api.bspay.co/v2
BSPAY_CLIENT_ID=
BSPAY_CLIENT_SECRET=
BSPAY_WEBHOOK_TOKEN=<random string gerado por nós>
```

## 6. Rotas API

- **`POST /api/cobrancas`** — `requireUserId()`. Body `{ valorCents: number, descricao?: string }`. `valorCents` deve ser inteiro > 0 (mín. R$1,00 — abaixo disso `cashInFace` pode dar líquido ≤ 0, erro tratado como 400). Chama `criarCobranca`. Retorna `201 { id, valorBaseCents, taxaCents, liquidoCents, qrCode, status, expiresAt }`.
- **`GET /api/cobrancas/[id]`** — `requireUserId()`. `getCobranca({id, userId})`; 404 se não existe/não pertence ao usuário. Retorna `{ id, status, valorBaseCents, taxaCents, liquidoCents, qrCode, expiresAt, paidAt }`.
- **`POST /api/cobrancas/[id]/retry`** — `requireUserId()`. Se `cobranca.qrCode` já existe ou `status !== 'pending'`, retorna 409. Senão, re-chama `bspay.createQrCode` e atualiza a linha. Retorna o mesmo shape do GET.
- **`POST /api/webhooks/bspay/[token]`** — valida `token === process.env.BSPAY_WEBHOOK_TOKEN` (senão 404). Parse `{ requestBody: {...} }`. Chama `processCobrancaWebhook(db, { providerEventId: requestBody.transactionId, externalId: requestBody.external_id, status: requestBody.status, contraparte: requestBody.creditParty?.name })`. Retorna `200 { ok: true }` sempre que autenticado (mesmo padrão do webhook Didit — evita retries desnecessários da bspay).

## 7. UI

- **`/app/receber`** (`app/app/receber/page.tsx`, client component): formulário com campo "Valor (R$)" (input numérico, convertido para centavos) e "Descrição" (opcional). Submit → `POST /api/cobrancas` → `router.push('/app/receber/' + id)`.
- **`/app/receber/[id]`** (`app/app/receber/[id]/page.tsx`, server component): busca a cobrança via `getCobranca` com `requireUserId()` (404 → `notFound()` se não existe ou não pertence ao usuário). Renderiza `<CobrancaStatus initial={cobranca} />`.
- **`CobrancaStatus`** (client component, `app/app/receber/[id]/cobranca-status.tsx`):
  - Se `status === 'pending'` e tem `qrCode`: renderiza QR (lib `qrcode`, `<canvas>` ou `toDataURL`) a partir do `qrCode` (string copia-e-cola), botão "Copiar código" (`navigator.clipboard`), valor formatado em R$, e faz polling `GET /api/cobrancas/[id]` cada 3s.
  - Se `status === 'pending'` sem `qrCode` (falha na criação do QR): mostra erro + botão "Tentar novamente" → `POST /api/cobrancas/[id]/retry`.
  - Quando polling retorna `status === 'paid'`: para o polling, mostra tela de sucesso ("Pagamento recebido! R$ X creditado na sua conta").
  - Se `expiresAt < now` e `status === 'pending'`: mostra "Cobrança expirada" + link para criar nova (continua polling — pagamento tardio ainda credita).

## 8. Testes

- `src/domain/fee` — já testado (Plano 1), sem mudanças.
- `src/services/cobranca.test.ts`: `criarCobranca` (valores corretos, taxa travada, chamada ao mock bspay), `processCobrancaWebhook` (crédito correto, idempotência por `providerEventId`, idempotência por `cobranca.status==='paid'`, status `!== 'PAID'` é no-op, cobrança inexistente lança `NotFoundError`).
- `src/lib/bspay/real.test.ts`: token caching/refresh (mock `fetchImpl`), `createQrCode` parsing de variantes de resposta, erro quando nenhum campo de QR reconhecido, `makePayment` mapeamento de status.
- `app/api/cobrancas/route.test.ts` + `[id]/route.test.ts`: criação, ownership (usuário B não vê cobrança de A → 404), validação de `valorCents`.
- `app/api/webhooks/bspay/[token]/route.test.ts`: token inválido → 404, payload válido → credita saldo e marca `paid`, replay do mesmo `transactionId` → idempotente (saldo não duplica).

## 9. Fora de escopo (próximos planos)

- Histórico/extrato de cobranças e transações → Plano 5.
- UI de cash-out usando `makePayment` → Plano 4 (adapter já pronto aqui).
- Configuração de `BspayConfig`/taxas via admin → Plano 6.
