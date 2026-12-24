# API pública v2

Resumo para quem mantém ou integra. A referência completa, com exemplos por endpoint, fica em `/docs` e é gerada de `src/lib/api-docs/`.

**URL base:** `https://api.laranja.site`

Use sempre o caminho completo, `/api/v2/*`. O atalho `/v2/*` está previsto no `vercel.json`, mas respondia 404 em produção em 23/12/2026.

## Autenticação de integradores

1. Crie um aplicativo em `/app/api`. Guarde `client_id`, `client_secret` e `signing_key`.
2. Troque as credenciais por um token de 1 hora:

```bash
curl -X POST https://api.laranja.site/api/v2/oauth/token \
  -u "$CLIENT_ID:$CLIENT_SECRET" \
  -d "grant_type=client_credentials"
```

3. Envie `Authorization: Bearer <access_token>` nas demais chamadas.

### Escopos

| Escopo | Permite |
|---|---|
| `pix.receive` | Criar cobrança Pix |
| `pix.send` | Enviar Pix |
| `boleto.manage` | Criar e cancelar boletos |
| `balance.read` | Consultar saldo |
| `transactions.read` | Listar transações |
| `profile.read` | Consultar perfil |

## Endpoints

### Integração

| Método | Caminho | Escopo |
|---|---|---|
| POST | `/api/v2/oauth/token` | |
| GET | `/api/v2/balance` | `balance.read` |
| GET | `/api/v2/profile` | `profile.read` |
| POST | `/api/v2/transactions/cashin` | `pix.receive` |
| POST | `/api/v2/transactions/cashout` | `pix.send` |
| POST | `/api/v2/account/transactions/list` | `transactions.read` |
| POST | `/api/v2/boletos` | `boleto.manage` |
| DELETE | `/api/v2/boletos/:id` | `boleto.manage` |

### Demais recursos

Consulte `/docs` para o tipo de autenticação aceito em cada um.

| Método | Caminho |
|---|---|
| GET | `/api/v2/transactions/:id/status` |
| POST | `/api/v2/fees/preview` |
| POST | `/api/v2/pix/decode` |
| POST | `/api/v2/cobranca/email` |
| POST | `/api/v2/cobranca/whatsapp` |
| GET | `/api/v2/cobranca/list` |
| POST | `/api/v2/partner/accounts` |

### App mobile

| Método | Caminho |
|---|---|
| POST | `/api/v2/auth/register`, `/verify-email`, `/resend-code` |
| POST | `/api/v2/auth/login`, `/refresh`, `/logout` |
| POST | `/api/v2/auth/forgot-password`, `/reset-password`, `/delete-account` |
| GET | `/api/v2/security/pin-status` |
| POST | `/api/v2/security/pin` |
| POST | `/api/v2/devices` |
| DELETE | `/api/v2/devices/:token` |

O saque (`cashout`) com token mobile ainda não está implementado e responde 403.

## Criar cobrança Pix

```bash
curl -X POST https://api.laranja.site/api/v2/transactions/cashin \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"amount": 10.50, "external_id": "pedido-123", "wallet": "principal"}'
```

O código Pix vem em `payment_info.qrcode`. Campos opcionais: `description`, `webhook_url`, `wallet` e `payer` (só na carteira `terciaria`, e obrigatório quando o "Cliente Fixo" está desligado no admin).

### Informe sempre a carteira

O padrão é diferente em cada operação:

| Operação | Carteira usada se `wallet` for omitido |
|---|---|
| `cashin` | `terciaria` |
| `cashout` | `principal` |

Como cada carteira só saca o próprio saldo, omitir o campo nas duas pontas pode resultar em `INSUFFICIENT_FUNDS` mesmo havendo dinheiro na conta.

## Enviar Pix

Corpo: `external_id`, `amount`, `key` e `name` são obrigatórios; `key_type`, `recipient_document`, `description` e `wallet` são opcionais.

Além do token, a chamada exige assinatura:

| Cabeçalho | Valor |
|---|---|
| `X-Timestamp` | Unix timestamp em segundos, com tolerância de 5 minutos |
| `X-Nonce` | Valor único por requisição, como um UUID |
| `X-Signature` | HMAC-SHA256 em hexadecimal |

A assinatura cobre o timestamp, o nonce e o corpo, **separados por ponto**:

```js
import { createHmac, randomUUID } from 'node:crypto';

const body = JSON.stringify({
  external_id: 'saque-1',
  amount: 50,
  key: 'fulano@exemplo.com',
  key_type: 'EMAIL',
  name: 'Fulano da Silva',
  wallet: 'principal',
});
const timestamp = String(Math.floor(Date.now() / 1000));
const nonce = randomUUID();
const signature = createHmac('sha256', process.env.SIGNING_KEY)
  .update(`${timestamp}.${nonce}.${body}`)
  .digest('hex');
```

Envie exatamente a string `body` que foi assinada. Se o aplicativo tiver lista de IPs, a origem também é conferida.

> **Divergência conhecida.** O guia de segurança em `src/lib/api-docs/security.ts` descreve a concatenação sem os pontos. O servidor (`src/lib/api-signature.ts`) exige os pontos, como no exemplo acima.

## Webhooks enviados ao integrador

| Evento | Quando | Formato |
|---|---|---|
| `cashin.confirmed` | Pix recebido e creditado | Reais, `snake_case` |
| `cashout.confirmed` | Envio concluído | Centavos, `camelCase` |
| `cashout.failed` | Envio falhou e o valor voltou ao saldo | Centavos, `camelCase` |

Os formatos são diferentes entre entrada e saída: trate cada evento separadamente.

Cabeçalhos: `X-Webhook-Event`, `X-Webhook-Id`, `X-Webhook-Timestamp` e `X-Webhook-Signature`. A assinatura é o HMAC-SHA256 do corpo bruto com a `signing_key`.

São até 6 tentativas, com limite de 10 segundos cada. O processamento das pendências é feito pelo cron `deliver-webhooks`, hoje agendado **uma vez por dia**. Responda com status 2xx e trate repetições de forma idempotente. `X-Webhook-Id` muda a cada tentativa, então use o identificador da transação para eliminar duplicatas.

## Erros comuns

| Código | HTTP | Significado |
|---|---|---|
| `UNAUTHORIZED` | 401 | Token ausente, inválido ou expirado |
| `FORBIDDEN` | 403 | Falta escopo ou IP não permitido |
| `MISSING_REQUIRED_FIELD` | 400 | Corpo inválido ou campo ausente |
| `INVALID_AMOUNT` | 422 | Valor ausente ou não positivo |
| `INVALID_WALLET` | 422 | Carteira desconhecida |
| `INVALID_SIGNATURE` | 401 | Assinatura não confere |
| `REPLAY_DETECTED` | 401 | Nonce já usado |
| `DUPLICATE_EXTERNAL_ID` | 409 | `external_id` já utilizado |
| `INSUFFICIENT_FUNDS` | 422 | Saldo da carteira insuficiente |
| `NOT_VERIFIED` | 403 | KYC pendente |
| `RATE_LIMITED` | 429 | Muitas tentativas |
| `PAYMENT_PROVIDER_ERROR` | 502 | Falha no provedor |

Lista completa em `src/lib/api-docs/errors.ts`.

## MCP

`https://mcp.laranja.site/mcp` expõe esta documentação para assistentes de IA. É somente consulta e não movimenta dinheiro.

## Ao alterar a API

Atualize `src/lib/api-docs/`: a página `/docs` e o MCP leem de lá.
