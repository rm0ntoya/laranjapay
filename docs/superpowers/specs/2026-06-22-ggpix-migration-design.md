# Migração BSPay → GGPixAPI

**Data:** 2026-06-22
**Branch:** `ggpix-migration`
**Status:** aprovado, em implementação

## Objetivo

Substituir completamente o provedor de pagamentos BSPay pela GGPixAPI (`https://ggpixapi.com/api/v1`).
Hard cutover, sem código BSPay remanescente. Produção, seguro, sem gambiarras.

## Decisões (travadas)

1. **Hard cutover** BSPay → GGPix no PIX (cash-in, cash-out, saldo). Deletar todo código BSPay.
2. **Remover** a carteira cripto do usuário inteira (sem paridade no GGPix).
3. **Adicionar** feature nova admin/tesouraria: saque BRL→USDT(BSC) via GGPix `/crypto/withdraw`.
4. Webhook GGPix com **HMAC-SHA256 obrigatório**.
5. Renomear colunas: `bspay_ref`→`provider_ref`, `custo_bspay_cents`→`custo_gateway_cents`, +coluna `provider` (default `'ggpix'`).
6. Manter **Fixie** (proxy IP estático) — GGPix exige IP whitelist em `/pix/out` e `/crypto/withdraw`.

## Nota de deploy (risco conhecido)

Cobranças PIX BSPay pendentes no momento do deploy NÃO confirmam (rota webhook BSPay removida).
PIX expira em ~30–60min. Fazer deploy em janela de baixo tráfego ou drenar pendentes antes.

## API GGPixAPI — resumo

- **Base:** `https://ggpixapi.com/api/v1`
- **Auth:** header `X-API-Key: <key>` (sem OAuth/token-exchange).
- **Rate limit:** 100 req/min/IP. 409 = externalId duplicado (tratar como idempotente). 403 = IP fora da whitelist.
- **Valores:** centavos (int). min 100, max 50000000.

| Operação | Endpoint | Método |
|---|---|---|
| Cash-in PIX | `/pix/in` | POST |
| Cash-out PIX | `/pix/out` (IP whitelist) | POST |
| Decode copia-e-cola | `/pix/decode` | POST |
| Status transação | `/transactions/:id` | GET |
| Saldo | `/balance` | GET |
| Config cripto | `/crypto/config` | GET |
| Carteiras salvas | `/crypto/wallets` | GET |
| Cotação cripto | `/crypto/quote?amountBRLCents=` | GET |
| Saque cripto | `/crypto/withdraw` (IP whitelist) | POST |
| Status saque cripto | `/crypto/withdraw/:id` | GET |

### Respostas relevantes
- Cash-in 201: `{ id, status:"PENDING", amount, pixCopyPaste, externalId, fees:{total,netAmount} }`
- Cash-out 201: `{ id, status:"PENDING"|"FAILED", amount, failureReason?, fees:{total} }`
- Webhook: `{ transactionId, externalId, status, type:"PIX_IN"|"PIX_OUT", amount, netAmount, gatewayFee, paidAt, endToEndId, payer{name,document,bankName}|null, recipient{...}|null, failureReason? }`
- Status interno: `PENDING→pending`, `COMPLETE→paid`, `FAILED→failed`, `CANCELED→canceled`.

### Webhook HMAC
Header `X-Webhook-Signature: t=<unix>,v1=<hex>`. Assinatura = `HMAC-SHA256(secret, "${t}.${rawBody}")`.
Validar com **raw body**, `timingSafeEqual`, rejeitar replay com idade > 300s. Inválido → 401. Válido → 200.

## Arquitetura

```
src/lib/payments/
  types.ts        # porta PixProvider + tipos (ver Seção contrato)
  ggpix/
    real.ts       # adapter HTTP (X-API-Key, Fixie via node:https+https-proxy-agent)
    mock.ts       # mock determinístico p/ testes/dev
    webhook.ts    # validateHmac() + parseGgpixEvent()
    treasury.ts   # crypto: config/quote/wallets/withdraw/withdrawStatus
  instance.ts     # seleciona real|mock por env (hasRealCreds)
```

Deleta: `src/lib/bspay/` inteiro.

### Porta `PixProvider` (`src/lib/payments/types.ts`)

```ts
export type PixKeyType = 'CPF'|'CNPJ'|'EMAIL'|'PHONE'|'EVP'|'COPIAECOLA';
export type TxStatus = 'pending'|'paid'|'failed'|'canceled';

export interface CashInInput { amountCents:number; externalId:string; description:string;
  payer:{ name:string; document:string; email?:string; phone?:string }; }
export interface CashInResult { providerRef:string; copyPaste:string; gatewayFeeCents:number|null; }

export interface CashOutInput { amountCents:number; externalId:string;
  pixKey:string; pixKeyType:PixKeyType; recipientName?:string; recipientDocument?:string; description?:string; }
export interface CashOutResult { providerRef:string; status:TxStatus; failureReason?:string; }

export interface BalanceResult { availableCents:number; }
export interface DecodeResult { beneficiaryName:string; city:string|null; amountCents:number|null;
  pixKey:string|null; institution:string|null; }
export interface ProviderTx { providerRef:string; type:'PIX_IN'|'PIX_OUT'; status:TxStatus;
  amountCents:number; gatewayFeeCents:number|null; netAmountCents:number|null;
  endToEndId:string|null; paidAt:string|null;
  counterparty:{ name:string|null; document:string|null; bankName:string|null }|null; }

export interface PixProvider {
  cashIn(i:CashInInput):Promise<CashInResult>;
  cashOut(i:CashOutInput):Promise<CashOutResult>;
  getBalance():Promise<BalanceResult>;
  decode(copyPaste:string):Promise<DecodeResult>;
  getTransaction(providerRef:string):Promise<ProviderTx>;
}

export interface TreasuryProvider {
  cryptoConfig():Promise<{ enabled:boolean; minAmountBRLCents:number; maxAmountBRLCents:number }>;
  cryptoQuote(amountBRLCents:number):Promise<{ estimatedUSDT:number; hasLiquidity:boolean }>;
  cryptoWallets():Promise<Array<{ id:string; address:string; label:string|null }>>;
  cryptoWithdraw(i:{ amountBRLCents:number; externalId:string; walletId?:string; walletAddress?:string }):
    Promise<{ providerRef:string; status:TxStatus; estimatedUSDT:number }>;
  cryptoWithdrawStatus(providerRef:string):
    Promise<{ status:TxStatus; actualUSDT:number|null; txHash:string|null; failureReason?:string }>;
}
```

### Adapter real (`ggpix/real.ts`)
- HTTP via `node:https` + `https-proxy-agent` (reaproveitar padrão do BSPay `real.ts` — evita undici/http2 no bundle Nitro). Proxy = `FIXIE_URL`.
- Header `X-API-Key` em toda request (sem token cache).
- `cashIn`: POST `/pix/in` com `{amountCents,description,payerName,payerDocument,payerEmail?,payerPhone?,externalId,webhookUrl}`. `gatewayFeeCents` = `fees.total`.
- `cashOut`: POST `/pix/out` com `{amountCents,pixKey,pixKeyType,externalId,recipientDocument?,description?,webhookUrl}`. 409 → tratar idempotente (consultar via getTransaction se possível, senão repropagar como já-enviado). Status `FAILED` no 201 → `{status:'failed',failureReason}`.
- `getBalance`: GET `/balance` → `availableCents = balance`.
- `decode`: POST `/pix/decode` `{payload}`.
- `getTransaction`: GET `/transactions/:id`.
- Erros não-2xx (exceto 409 no cashOut) → throw `Error` com status+corpo truncado. Log diagnóstico sem PII.

### Mock (`ggpix/mock.ts`)
Determinístico: gera `providerRef` fake, copyPaste fake, status `pending`. Sem rede. Default quando `!GGPIXAPI_API_KEY`.

### Webhook (`ggpix/webhook.ts`)
- `validateHmac(rawBody, signatureHeader, secret): boolean` — parse `t=,v1=`, idade ≤300s, `timingSafeEqual`.
- `parseGgpixEvent(rawBody): { externalId, providerRef, type, status, gatewayFeeCents, netAmountCents, endToEndId, counterparty, failureReason } | null`.

## Rota webhook (`src/routes/api/webhook/ggpix.$token.ts`)
- Path token = `GGPIXAPI_WEBHOOK_TOKEN` (defesa adicional além do HMAC).
- Lê **raw body**, valida HMAC com `GGPIXAPI_WEBHOOK_HMAC_SECRET`. Inválido → 401.
- `PIX_IN` → `processCobrancaWebhook(db, { providerEventId, externalId, status, contraparte })` (idempotente, já existe).
- `PIX_OUT` → atualizar estado do envio por `externalId`/`provider_ref` (paid/failed + failureReason). Reusar lógica de `envio.ts`.
- Sempre 200 quando autêntico (evita retry infinito). Retry GGPix até 24h se ≠200.
- Deletar rotas `bspay.ts`, `bspay.$token.ts`, `bspay-crypto.ts` + testes.

## Schema / migração

Migration nova (drizzle):
- `transacoes`: `bspay_ref`→`provider_ref`, `custo_bspay_cents`→`custo_gateway_cents`, +`provider text not null default 'ggpix'`.
- `cobrancas`: idem.
- Dropar tabelas da carteira cripto: `crypto_wallets`, `crypto_transactions` (feature removida). **Destrutivo** — confirmado pela decisão de remover cripto do usuário.
- Atualizar `src/db/schema/transacoes.ts`, `cobrancas.ts`; remover `src/db/schema/crypto.ts` + export no index.

`drizzle-kit generate` p/ produzir SQL; aplicar com `npx tsx src/db/migrate.ts` (ver memória: deploy não roda migrations).

## Rewire dos serviços

Substituir `import { bspay } from '@/lib/bspay/instance'` por `import { pix } from '@/lib/payments/instance'`; tipo `BspayClient`→`PixProvider`; campos `bspayRef`→`providerRef`.

- `services/cobranca.ts`: `bspay.createQrCode(...)` → `pix.cashIn(...)`. `processCobrancaWebhook` mantém assinatura.
- `services/api-cashin.ts`: idem cashIn.
- `services/envio.ts`: `makePayment` → `pix.cashOut`. Mapear `pixKeyType` lowercase→GGPix: `cpf→CPF, cnpj→CNPJ, email→EMAIL, phone→PHONE, random→EVP`. `recipientDocument` obrigatório p/ EMAIL/PHONE/EVP (validar; pedir no input se faltar).
- `lib/api/payment-link.functions.ts`, `cobranca.functions.ts`, `envio.functions.ts`, `admin.functions.ts`, `admin-taxas.functions.ts`: trocar import + refs. `admin-taxas` usava `getFees()` → remover (GGPix não tem; custo vem do webhook `gatewayFee`).
- `routes/api/v2/transactions/cashin.ts`, `cashout.ts`: trocar provider.
- `services/affiliate*`, `dashboard`, `relatorios`: ajustar refs `bspayRef`/`custoBspayCents` → novos nomes (custo da margem usa `custo_gateway_cents`).

## Remoção da carteira cripto

Deletar:
- Rotas: `app.cripto.tsx`, `app.cripto.index.tsx`, `app.cripto.$id.tsx`, `app.cripto.converter.tsx`, `app.cripto.enviar.tsx`, `app.cripto.receber.tsx`.
- `lib/api/crypto.functions.ts`, `services/crypto-wallet.ts`, `services/crypto-ledger.ts`, `lib/crypto/` (assets etc), `db/schema/crypto.ts`.
- `routes/api/webhook/bspay-crypto.ts`.
- Componentes `components/app/receive/CryptoReceiveForm.tsx`, `CurrencySelector.tsx` (se só cripto).
- Remover item de nav cripto no `AppShell`. Regenerar `routeTree.gen.ts`.

## Feature nova: tesouraria USDT (admin)

- Serverfn admin-only (`assertAdmin`) + IP whitelist (via Fixie egress).
- UI em `admin.*`: form com valor BRL, escolha de carteira salva (`cryptoWallets`) ou endereço manual, cotação live (`cryptoQuote`), confirmação com PIN admin.
- `cryptoWithdraw` com `externalId` único (idempotência). Persistir em tabela nova `treasury_withdrawals` (id, externalId, providerRef, amountBRLCents, walletAddress, status, estimatedUSDT, actualUSDT, txHash, createdAt, updatedAt).
- Webhook PIX_OUT/TRANSFER_OUT ou polling `cryptoWithdrawStatus` atualiza status.
- Operação irreversível on-chain → dupla confirmação na UI.

## Env vars

```
GGPIXAPI_API_KEY=...
GGPIXAPI_BASE_URL=https://ggpixapi.com/api/v1   # opcional, default
GGPIXAPI_WEBHOOK_TOKEN=...                       # path token da rota
GGPIXAPI_WEBHOOK_HMAC_SECRET=...                 # validação HMAC
FIXIE_URL=...                                     # reaproveitado (IP whitelist)
APP_URL=https://laranja.site                      # monta webhookUrl
```
Remover: `BSPAY_*`. Cadastrar IP estático da Fixie na whitelist do painel GGPix.

## Erros & idempotência

- `externalId` único por operação (já é o padrão). 409 GGPix = duplicado → idempotente.
- Webhook idempotente via `processCobrancaWebhook` (já) + dedupe por `providerRef` no envio/tesouraria.
- Mapear erros 400 de cash-out (documento inválido, chave não encontrada, saldo insuficiente) → `DomainError` com mensagem amigável.

## Testes

- Unit: adapter real com `fetchImpl`/proxy mockado — request shape + mapeamento de resposta (cashIn/cashOut/balance/decode/getTransaction).
- Unit: `validateHmac` (válido, assinatura errada, replay >300s, body adulterado).
- Unit: `parseGgpixEvent` (PIX_IN paid, PIX_OUT failed c/ failureReason, payload malformado).
- Unit: mapeamento `pixKeyType` + obrigatoriedade de `recipientDocument`.
- Unit: serviços cobranca/api-cashin/envio com mock provider.
- `tsc --noEmit` limpo. Suíte vitest verde. `build` passa.
- **Verificação live** exige `GGPIXAPI_API_KEY` real (não disponível no dev) — rodar contra sandbox/produção GGPix antes do go-live.
```
