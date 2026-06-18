# Carteiras de Criptomoedas — Design

**Data:** 2026-06-17
**Status:** Aprovado (aguardando plano de implementação)
**Escopo v1:** UI do app (dashboard). API pública de cripto = fase 2 (ver §8).

## 1. Visão geral

Adicionar carteiras de criptomoedas à LaranjaPay sobre o PSP BSPay (API v2). O usuário poderá:

- **Receber** cripto (gera endereço de depósito por ativo/rede, com QR).
- **Guardar** saldo separado por ativo e rede (carteira multi-moeda).
- **Enviar** cripto para endereços externos.
- **Converter** cripto ↔ BRL (e cripto ↔ cripto) usando o motor de conversão da BSPay.

A LaranjaPay opera como **revenda**: cobra markup próprio sobre o custo BSPay em receber, enviar e converter, consistente com o modelo PIX existente (`fee.ts`).

### Decisões fechadas

1. **Carteira multi-moeda** — saldos separados por ativo. Receber USDT → vira saldo USDT (não converte automático).
2. **Conversão cripto↔BRL** via BSPay (`/conversions/rate|simulate|new` + webhook `conversion.confirmed`).
3. **Todos os ativos/redes** que a BSPay oferece (~10 redes), via registry config-driven.
4. **Markup LaranjaPay** nas 3 operações (receber/enviar/converter), usando o ledger existente.
5. **v1 só UI do app**; camada de serviço desenhada API-ready; API pública cripto é fase 2.

### Princípio de precisão (crítico)

Cripto **não** é "centavos". BTC tem 8 casas decimais, ETH/maioria tem 18, USDT-Tron tem 6. O modelo atual `bigint cents` (BRL) não serve. Todo saldo e valor cripto é guardado em **unidades-base (`bigint`)** — o menor inteiro indivisível do ativo (satoshi para BTC, 10⁻⁶ para USDT-Tron). O número de decimais vem do registry. **Nunca usar `float`/`number` para valores monetários.** Conversões humano↔base usam strings.

## 2. Modelo de dados

Tabelas novas em `src/db/schema/crypto.ts`. O saldo BRL atual (`contas`) fica **intocado** — conversão move valor entre `contas` (BRL) e `crypto_wallets`.

### `crypto_wallets` — uma carteira por (usuário × ativo × rede)

```
id              uuid pk
userId          uuid fk users
asset           text          -- ex: 'USDT', 'BTC'
network         text          -- ex: 'tron', 'bitcoin'
saldoBaseUnits         bigint not null default 0   -- disponível
saldoPendingBaseUnits  bigint not null default 0   -- depósitos aguardando confirmação on-chain
depositAddress  text          -- static wallet BSPay (nullable até gerar)
createdAt       timestamptz
updatedAt       timestamptz
UNIQUE(userId, asset, network)
CHECK saldoBaseUnits >= 0
CHECK saldoPendingBaseUnits >= 0
```

**Por que separar por (ativo × rede):** 100 USDT-Tron ≠ 100 USDT-Polygon — redes distintas, endereços incompatíveis. Separar por rede previne o erro clássico de enviar para a rede errada.

### `crypto_transactions` — espelha `transacoes`, em unidades-base

```
id                  uuid pk
walletId            uuid fk crypto_wallets
userId              uuid fk users
direcao             enum(deposit | withdraw | convert_in | convert_out)
estado              enum(pending | confirming | completed | failed | expired)
amountBaseUnits     bigint not null
feeBaseUnits        bigint not null default 0    -- markup LaranjaPay
custoBspayBaseUnits bigint not null default 0    -- custo repassado BSPay
asset               text
network             text
address             text          -- destino (withdraw) ou origem (deposit)
txHash              text          -- hash on-chain (nullable)
bspayRef            text
externalId          text
idempotencyKey      text not null unique
confirmations       integer default 0
createdAt           timestamptz
INDEX(userId, createdAt)
INDEX(walletId)
```

### `crypto_ledger_entries` — double-entry por carteira

```
id                  uuid pk
walletId            uuid fk crypto_wallets
cryptoTransacaoId   uuid fk crypto_transactions
categoria           enum(bruto | taxa | conversao | estorno)
valorBaseUnits      bigint not null   -- assinado: + credita, - debita
createdAt           timestamptz
INDEX(walletId)
INDEX(cryptoTransacaoId)
```

Mesma filosofia do `ledger_entries` BRL: toda mutação de saldo gera lançamento rastreável e reconciliável.

### Dedupe de webhooks

Reutiliza a tabela `webhook_eventos` existente (já tem `providerEventId` pk). Liga a `crypto_transactions` por `bspayRef` quando aplicável.

## 3. Registry de ativos (config-driven)

`src/lib/crypto/assets.ts` — fonte única da verdade. Adicionar/remover rede = editar este array.

```ts
export const CRYPTO_ASSETS = [
  { symbol:'USDT', network:'tron',     decimals:6,  minConf:20, label:'USDT (Tron)',     addressRegex:/^T[1-9A-HJ-NP-Za-km-z]{33}$/ },
  { symbol:'USDT', network:'polygon',  decimals:6,  minConf:32, label:'USDT (Polygon)',  addressRegex:/^0x[a-fA-F0-9]{40}$/ },
  { symbol:'USDT', network:'ethereum', decimals:6,  minConf:12, ... },
  { symbol:'USDC', network:'...',      ... },
  { symbol:'BTC',  network:'bitcoin',  decimals:8,  minConf:3,  addressRegex:/^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/ },
  { symbol:'ETH',  network:'ethereum', decimals:18, minConf:12, ... },
  // ... todas as ~10 redes / ativos da BSPay
] as const;
```

Cada entrada carrega:
- `decimals` — precisão (conversão base↔humano).
- `minConf` — confirmações on-chain para creditar como disponível.
- `label` — exibição na UI.
- `addressRegex` — **validação de endereço por rede, ANTES de chamar a BSPay**. Barra o erro de enviar para a rede errada.

Helpers (sem float, baseados em string/BigInt):
- `getAsset(symbol, network)`
- `listAssets()` / `listEnabled()`
- `toBaseUnits(humanStr, asset): bigint`
- `fromBaseUnits(base: bigint, asset): string`
- `validateAddress(address, asset): boolean`

## 4. Cliente BSPay (extensão)

Estende a interface `BspayClient` (`src/lib/bspay/types.ts`) — **não altera os métodos BRL existentes**. Novos métodos em `real.ts` reaproveitam o que já existe: `authedFetch`, cache de token OAuth, proxy Fixie (whitelist de IP), `signCashoutRequest`/`newNonce` (HMAC).

```ts
// recebimento
createCryptoDeposit(asset, network, externalId): { bspayRef, depositAddress, expiresAt }
createStaticWallet(asset, network):              { depositAddress }   // wallet fixa reutilizável

// envio (HMAC, igual cashout)
sendCrypto(asset, network, address, amountBaseUnits, externalId): { bspayRef, status }

// conversão
getConversionRate(base, dest, amount):  { rate, estimatedAmount }
simulateConversion(base, dest, amount): { fromAmount, toAmount, rate, spread, fee, expiresAt }
executeConversion(base, dest, amount, externalId): { conversionId, amountTo, rate, fee }  // HMAC
```

`mock.ts` ganha implementações fake determinísticas (endereços/cotações estáveis) para testes e dev local sem bater na BSPay.

**Endpoints BSPay mapeados** (forma confirmada na doc; nomes exatos de campos validados contra a API real/Postman na implementação, pois a doc readme.io pode estar parcialmente renderizada):
- Receber: `POST /v2/transactions/cashin` (com `currency`/`chain`) e `POST /v2/transactions/wallet` (static).
- Enviar: `POST /v2/transactions/cashout` (`key`=endereço, `network`).
- Conversão: `POST /v2/conversions/rate | simulate | new`.

## 5. Camada de serviço

Espelha o padrão de `ledger.ts`: transações DB atômicas, idempotência por `idempotencyKey`, débito condicional sem overdraft (`UPDATE ... WHERE saldo >= total`).

### `src/services/crypto-ledger.ts` (gêmeo de `ledger.ts`, em unidades-base)

- `creditDeposit(walletId, args)` — credita líquido (recebido − markup) ao confirmar. Idempotente via `idempotencyKey = bspayRef`. Move de `saldoPending` → `saldo` na confirmação final.
- `debitWithdraw(walletId, args)` — débito atômico `saldo >= amount+taxa`, cria tx `pending`. Mesma lógica de `debitCashOut` (insert-first + update condicional + rollback-on-throw).
- `reverseWithdraw(txId)` / `completeWithdraw(txId, txHash)` — estorno (devolve saldo, marca `failed`) e confirmação (`pending`→`completed`).
- `applyConversion(args)` — **atômico cross-wallet numa única transação DB**: debita ativo origem + credita ativo destino (cripto→cripto), OU debita carteira cripto + credita `contas.saldoDisponivelCents` (cripto→BRL) e vice-versa. Markup na categoria `conversao`.

### `src/services/crypto-wallet.ts` (orquestra serviço + BSPay)

- `getOrCreateWallet(userId, asset, network)` — lazy: cria carteira na 1ª vez que o usuário toca o ativo.
- `requestDeposit(userId, asset, network)` — `createCryptoDeposit` BSPay → salva `depositAddress` → devolve endereço + dados p/ QR.
- `requestWithdraw(userId, asset, network, address, amount)` — valida `addressRegex` → `debitWithdraw` (reserva saldo) → `sendCrypto` BSPay. Se BSPay recusar → `reverseWithdraw`. Exige chave de segurança (ver §6).
- `convertQuote(userId, base, dest, amount)` — `simulateConversion` (trava cotação, devolve `expiresAt`).
- `convertExecute(userId, quote)` — `executeConversion` (HMAC) → `applyConversion` no ledger.

### Taxas — extensão de `fee.ts`

`cryptoFee(operation: 'deposit'|'withdraw'|'convert', asset, amountBaseUnits): bigint` — configurável por operação (% e/ou fixo). Lançada nas categorias `taxa` (deposit/withdraw) e `conversao` (convert) do ledger cripto. Markup nas 3 operações conforme decidido.

## 6. Webhooks & máquina de estados

BSPay notifica assincronamente (depósito confirma on-chain depois; saque/conversão liquidam fora do request).

Nova rota: `src/routes/api/webhook/bspay-crypto.$token.ts` (mesmo padrão de `bspay.$token.ts`: token na URL, dedupe via `webhook_eventos`, sempre 200 após processar/dedupe).

### Estados

```
DEPÓSITO:
  endereço gerado
   → webhook "pending"   : saldoPendingBaseUnits += valor, estado=confirming
   → webhook "confirmed" (confirmations ≥ minConf)
   → creditDeposit       : saldoPending → saldo (líquido de markup), estado=completed

SAQUE:
  debitWithdraw (pending, saldo reservado)
   → sendCrypto BSPay
   → webhook "completed" : completeWithdraw (grava txHash)
   → webhook "failed"    : reverseWithdraw (devolve saldo)

CONVERSÃO:
  convertQuote (simulate)
   → convertExecute (executeConversion HMAC)
   → applyConversion (síncrono se a resposta já confirmar)
   → webhook "conversion.confirmed" : applyConversion idempotente (se não veio síncrono)
```

Depósito exibe **saldo pendente** até atingir `minConf` da rede; aí vira disponível. Toda mutação passa pelo ledger.

### Segurança

Saque e conversão exigem **chave de segurança** do usuário, reaproveitando o gate já existente em cashout/PIX (`security-key.ts`). Limites diários: estende a lógica de `dailyLimit` (avaliar limite por valor estimado em BRL).

## 7. UI do app (v1)

Segue o padrão TanStack file-routes + `AppShell` existente.

- **Nav lateral:** novo item "Cripto" (ícone `Coins`/`Bitcoin` do lucide) → `/app/cripto`.
- **Rotas:**
  - `app.cripto.index.tsx` — lista de carteiras por ativo, saldo + equivalente estimado em BRL (via `getConversionRate` read-only), botões receber/enviar/converter.
  - `app.cripto.receber.tsx` — seletor ativo/rede → endereço + QR (reusa lib `qrcode` já usada em `app.receber.tsx`).
  - `app.cripto.enviar.tsx` — seletor ativo/rede, campo endereço (validação `addressRegex` inline), preview de taxa, confirmação com chave de segurança.
  - `app.cripto.converter.tsx` — origem/destino, valor, cotação simulada (com countdown de `expiresAt`), confirmar.
  - `app.cripto.$id.tsx` — detalhe da transação (txHash, confirmações, link p/ explorer).
- **Reuso:** sistema de notificações (`notificacoes`), gate de chave de segurança, componentes de QR e diálogos do app.

## 8. Fase 2 — API pública de cripto (documentada, não implementada)

A camada de serviço (§5) é desenhada **agnóstica de transporte** — não depende de sessão de UI. Na fase 2, expor endpoints públicos:

- `POST /v2/crypto/deposit`, `POST /v2/crypto/withdraw`, `POST /v2/crypto/convert`, `GET /v2/crypto/wallets`.
- Mesma autenticação OAuth + scopes do sistema de API keys existente (novos scopes `crypto:read`, `crypto:write`).
- Webhooks para a URL do cliente (reusa `webhook-delivery.ts`).
- Documentação em `/docs`.

v1 **não** implementa isso, mas a fronteira de serviço fica pronta para receber os handlers de rota sem reescrita.

## 9. Testes

- **`assets.test.ts`** — `toBaseUnits`/`fromBaseUnits` em todas as precisões (6/8/18 casas), sem drift de float; `validateAddress` por rede (aceita válido, rejeita endereço de outra rede).
- **`crypto-ledger.test.ts`** — espelha `ledger.test.ts`: idempotência (duplo-submit não duplica), sem overdraft, `applyConversion` atômico (rollback se uma perna falha), estorno de saque.
- **`crypto-wallet.test.ts`** — com `mock.ts`: fluxo deposit/withdraw/convert, recusa BSPay → estorno, validação de endereço barra antes de chamar BSPay.
- **`bspay-crypto.test.ts`** — assinatura HMAC correta em `sendCrypto`/`executeConversion`; parsing das respostas.
- **webhook** — dedupe (mesmo `providerEventId` processa uma vez), transições de estado corretas.

## 10. Riscos & mitigações

- **Nomes de campos BSPay incertos** (doc readme.io possivelmente parcial) → validar contra API real/Postman antes de fechar o adapter; `mock.ts` permite desenvolver UI/serviço em paralelo.
- **Precisão decimal** → BigInt + strings ponta a ponta; testes de precisão dedicados.
- **Enviar p/ rede errada** → `addressRegex` por rede no registry, validado na UI e no serviço.
- **Reconciliação** → ledger double-entry espelha saldo BSPay; job de reconciliação (fase 2) compara `getBalance` cripto BSPay vs soma do ledger.
