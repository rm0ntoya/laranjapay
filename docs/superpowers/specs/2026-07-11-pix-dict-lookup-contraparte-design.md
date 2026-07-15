# Pix "igual banco": consulta DICT no envio + pagador real no extrato + notificação

**Data:** 2026-07-11 · **Status:** aprovado em conversa (aguardando review do spec)

## Objetivo

1. **Envio**: ao digitar uma chave Pix (tela `/enviar` e pop-up `TransferModals`), consultar o DICT via Asaas e mostrar nome/banco/documento mascarado do destinatário no step de confirmação — independente da wallet de envio escolhida (OnlyUp/GGPix "Pix Plux"/Asaas).
2. **Extrato**: cash-in via chave temporária deve mostrar o pagador real (nome · banco) na contraparte, não o fallback "LaranjaPay".
3. **Notificação**: ao receber Pix numa chave temporária, criar notificação in-app + push com o nome de quem enviou.

## Fatos validados

- Asaas expõe `GET /pix/addressKeys/external?type=&key=` (testado em prod 2026-07-11):
  ```json
  { "type":"CPF", "key":"...", "ispb":"90400888", "ispbName":"BANCO SANTANDER (BRASIL) S.A.",
    "financialInstitution": { "bank": { "code":"033", "name":"Santander" } },
    "owner": { "name":"ELIANE CRISTINA PINTO", "cpfCnpj":"***.686.126-**" } }
  ```
- **Rate limit: 5 consultas/min por conta Asaas** (global da plataforma). Sandbox só aceita a chave `47996515839`.
- `GET /pix/transactions/{id}` retorna `externalAccount { name, cpfCnpj (mascarado), ispbName, addressKey }` — a contraparte do cash-in; hoje o mapper descarta.
- OnlyUp **não** expõe consulta de chave (o `/pix/payments/dict` é pagamento, exige `creditorDocument` de entrada). GGPix só decoda QR. Por isso a consulta é sempre Asaas.
- Infra existente: `detectPixKeyType`/`pixKeyTypeLabel` em `src/domain/pix`; step `confirm` no `TransferModals.tsx`; `criarNotificacao` + `sendPushToUser` + `sendWebPushToUser` (padrão em `cobranca.ts:355`).

## Design

### A. Adapter: consulta DICT (`src/lib/payments/asaas/address-keys.ts`)

Novo método no client existente:

```ts
lookupExternalKey(key: string, type: PixKeyType): Promise<DictLookupResult | null>
// null = 404 (chave não existe nesse tipo); erro de rede/429 propaga
interface DictLookupResult {
  ownerName: string;         // owner.name
  ownerDocument: string;     // owner.cpfCnpj (mascarado pela Asaas)
  bankName: string;          // financialInstitution.bank.name (fallback ispbName)
  ispb: string;
  keyType: string;           // type retornado
}
```

Mock: retorna fixture pra chave de sandbox, null pro resto.

### B. Server function: `consultarChavePixFn` (`src/lib/api/envio.functions.ts`)

- Input: `{ chave: string }` (zod). Auth obrigatória (mesmo middleware do envio).
- **Detecção + fallback de tipo**: usa `detectPixKeyType`. Caso ambíguo (11 dígitos = telefone OU CPF): tenta `PHONE` primeiro; 404 → tenta `CPF`; 404 de novo → `{ found: false }` ("chave não encontrada"). Demais tipos: 1 tentativa só.
- **Sempre consulta a Asaas**, ignorando a wallet selecionada pro envio.
- **Cache** (tabela `pix_dict_lookups`): `key` → resultado, TTL 6h. Hit não gasta rate limit. Registro negativo (não-encontrada) cacheia 10min.
- **Rate limit local**: contador **no banco** (janela 60s, máx 4 — margem sob o limite de 5 da Asaas). Memória não serve: Vercel roda N instâncias. Mesmo padrão do `tryClaimTempPixKeyCreateSlot` (UPDATE condicional em `platform_settings` ou tabela própria da janela). Estourou → erro `DICT_RATE_LIMITED`, UI mostra "muitas consultas, aguarde um instante" e **permite prosseguir sem preview** (envio não pode ficar refém da consulta).
- Response: `{ found: true, ownerName, ownerDocument, bankName, keyType } | { found: false } | erro DICT_RATE_LIMITED/DICT_UNAVAILABLE`.

### C. UI: tela `/enviar` + pop-up `TransferModals`

Fluxo em ambos (mesmo comportamento, componentes distintos):

1. Step de detalhes: usuário digita chave + valor → "Continuar" dispara `consultarChavePixFn` (spinner no botão).
2. Step `confirm` passa a mostrar card do destinatário:
   ```
   ELIANE CRISTINA PINTO
   Santander · ***.686.126-**
   Chave: 028.***.***-79 (CPF)
   R$ 50,00
   [Confirmar] [Voltar]
   ```
3. `found: false` → erro inline "Chave Pix não encontrada — confira e tente de novo" (bloqueia continuar).
4. `DICT_RATE_LIMITED`/`DICT_UNAVAILABLE` → aviso amarelo "Não foi possível consultar os dados do destinatário" + **deixa confirmar mesmo assim** (comportamento atual preservado).
5. Confirmado → `criarEnvioFn` recebe também `recipientName`/`recipientDocument` retornados da consulta (OnlyUp já exige documento; passar o mascarado NÃO serve pro OnlyUp — ver limitação abaixo).

**Limitação OnlyUp**: cash-out OnlyUp exige `creditorDocument` completo (não mascarado). A consulta Asaas retorna mascarado. Logo, pra OnlyUp o campo documento continua sendo pedido ao usuário como hoje; a consulta só adiciona a exibição do nome/banco. (OnlyUp está desligada em prod — impacto zero hoje.)

- `contraparte` do débito no extrato = `ownerName` da consulta (quando disponível).

### D. Extrato: pagador real no cash-in de chave temporária

- `getPixTransaction` (address-keys.ts) mapeia também `externalAccount { name, cpfCnpj, ispbName }`.
- `processTemporaryPixKeyPayment` passa `contraparte: "ELIANE CRISTINA PINTO · Santander"` pro `creditCashIn` (campo já existe no ledger e a UI já exibe — zero mudança de frontend).
- `repairPendingCredits` (reconciliação) idem.
- Receipt: `rawTransaction` passa a incluir `externalAccount` (auditoria). Backfill dos 3 receipts de teste existentes: fora de escopo (valor simbólico).

### E. Notificação de Pix recebido em chave temporária

Em `processTemporaryPixKeyPayment`, após crédito OK (mesma posição do padrão de `cobranca.ts`):

- `criarNotificacao(db, userId, { tipo: 'pix_recebido', titulo: 'Pix recebido', mensagem: 'Você recebeu R$ X,XX de ELIANE CRISTINA PINTO' })`
- `sendPushToUser` + `sendWebPushToUser` com o mesmo texto, best-effort (try/catch, nunca quebra o ack do webhook).
- Sem nome do pagador (externalAccount ausente) → mensagem sem o "de Fulano".

## Erros e bordas

| Caso | Comportamento |
|---|---|
| Chave não existe (2 tipos tentados p/ 11 dígitos) | `found: false`, UI bloqueia com mensagem clara |
| 429 Asaas / limiter local | Aviso, envio prossegue sem preview |
| Asaas fora do ar | `DICT_UNAVAILABLE`, mesmo comportamento do 429 |
| Sandbox | Só `47996515839` retorna dados; mock cobre testes |
| Envio por GGPix/OnlyUp | Consulta continua via Asaas (única com endpoint) |

## Testes

- Unit: fallback PHONE→CPF (mock 404 na 1ª), cache hit não chama API, limiter local, `found:false` após 2 404s.
- Unit: mapper `externalAccount` → contraparte; notificação criada com/sem nome.
- Integração (test-db): `processTemporaryPixKeyPayment` grava contraparte e cria notificação.
- Manual prod: consulta com chave real (feita — CPF Santander ok) + Pix de R$0,01 na chave temporária conferindo extrato + notificação.

## Fora de escopo

- Consulta DICT via GGPix/OnlyUp; backfill de receipts antigos; documento completo pro OnlyUp; favoritos/contatos salvos do destinatário.
