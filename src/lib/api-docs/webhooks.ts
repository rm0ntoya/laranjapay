export function getWebhooksGuide(): string {
  return `# Webhooks (Postback) — API v2

Como a LaranjaPay NOTIFICA seu servidor quando uma transação muda de estado. É o mecanismo
oficial de confirmação server-to-server — cash-in (depósito) e cash-out (saque) são
assíncronos, então NÃO confie na resposta síncrona da criação para confirmar dinheiro.

## Configuração
A URL de destino é o campo webhook_url do app de API, configurado NO PAINEL (/app/api). Por isso
cashin retorna postback_url no corpo apenas como eco — a URL efetiva vem do app. EXCEÇÃO: no
POST /api/v2/transactions/cashin você pode mandar webhook_url no body para sobrepor o destino
SÓ daquela cobrança (o cashin.confirmed dela vai só pra essa URL). Sem webhook_url (nem no app
nem no body), nenhum postback é enviado.

## Eventos REALMENTE emitidos pelo código (2 shapes distintos — atenção)
- \`cashin.confirmed\`  — PIX de recebimento pago e creditado. Origem: processCobrancaWebhook.
- \`cashout.confirmed\` — envio de PIX (saque) concluído. Origem: processTransferEvent.
- \`cashout.failed\`    — envio de PIX falhou; valor estornado ao saldo. Origem: processTransferEvent.

⚠️ ATENÇÃO — os dois fluxos usam FORMATOS DIFERENTES:
- cash-in  → valores em REAIS (decimal) e campos em snake_case.
- cash-out → valores em CENTAVOS (inteiros) e campos em camelCase.
Trate cada evento conforme seu próprio shape (exemplos abaixo). Todos recebem \`event\` e
\`timestamp\` (ISO 8601, momento do ENVIO) adicionados na entrega.

## cashin.confirmed (REAIS, snake_case)
\`\`\`json
{
  "transaction_id": "uuid-da-transacao",
  "external_id": "pedido-123",
  "amount": 250.00,
  "fee": 2.49,
  "net": 247.51,
  "currency": "BRL",
  "contraparte": "Fulano da Silva",
  "paid_at": "2026-06-20T00:05:00.000Z",
  "event": "cashin.confirmed",
  "timestamp": "2026-06-20T00:05:03.000Z"
}
\`\`\`
- \`amount\` = bruto, \`fee\` = taxa, \`net\` = líquido creditado (tudo em reais).
- \`contraparte\` = nome do pagador quando disponível (pode ser null).
- \`paid_at\` = quando o PIX foi pago; \`timestamp\` = quando o webhook foi enviado.
- REENVIO manual (via painel/resendCashinWebhook) manda o MESMO shape com \`"resent": true\` a mais.

## cashout.confirmed / cashout.failed (CENTAVOS, camelCase)
\`\`\`json
{
  "transacaoId": "uuid-da-transacao",
  "externalId": "saida-456",
  "valorBaseCents": 5000,
  "liquidoCents": 5000,
  "providerRef": "E5678...",
  "status": "success",
  "event": "cashout.confirmed",
  "timestamp": "2026-06-20T00:10:00.000Z"
}
\`\`\`
- \`status\` = \`"success"\` em cashout.confirmed, \`"failed"\` em cashout.failed.
- \`valorBaseCents\`/\`liquidoCents\` em centavos; \`providerRef\` = ref do PSP (EndToEndId), quando houver.
- Em cashout.failed o valor é estornado ao saldo do usuário.

## Headers de cada POST
- \`Content-Type: application/json\`
- \`X-Webhook-Event\`     — nome do evento (igual ao campo event).
- \`X-Webhook-Id\`        — UUID único desta ENTREGA (use pra idempotência no seu lado).
- \`X-Webhook-Timestamp\` — unix timestamp (segundos) do envio.
- \`X-Webhook-Signature\` — HMAC-SHA256 (hex) do corpo cru. Ver abaixo.

## Assinatura (verificação obrigatória)
\`X-Webhook-Signature = HMAC_SHA256(rawBody, signing_key)\` em hex, onde:
- \`rawBody\` é o CORPO CRU recebido (assine os bytes recebidos; NÃO re-serialize o JSON, senão a
  assinatura não bate — a ordem/format dos campos muda).
- \`signing_key\` é a chave de assinatura do app (a \`signing_key\` das credenciais / de
  partner_accounts_create). Nunca a exponha no client.

Exemplo (Node.js):
\`\`\`js
import { createHmac, timingSafeEqual } from 'node:crypto';

function verify(rawBody, headerSig, signingKey) {
  const expected = createHmac('sha256', signingKey).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(headerSig, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
\`\`\`
Rejeite (não processe) qualquer webhook cuja assinatura não bater.

## Entrega, retries e idempotência
- Assíncrono via fila (cron deliver-webhooks). Pode chegar segundos depois do pagamento.
- Sucesso = seu endpoint responder HTTP 2xx. Qualquer outro status (ou timeout) = falha.
- Timeout por tentativa: 10s. Responda 2xx rápido e processe em background.
- Retentativas com backoff (ms desde a criação): [0, 1000, 5000, 30000, 120000, 600000]
  → imediato, 1s, 5s, 30s, 2min, 10min; depois ~a cada 10min.
- IDEMPOTÊNCIA: a mesma transação pode ser reentregue. Deduplique por \`X-Webhook-Id\`
  (ou por external_id + event) e trate reentrega como no-op.
- A URL passa por proteção SSRF (destinos internos/privados bloqueados) — use URL pública HTTPS.

## Confirmação de depósito — fluxo recomendado
1. Crie a cobrança (cashin) com um external_id seu (opcionalmente webhook_url no body).
2. Aguarde \`cashin.confirmed\` no seu endpoint público.
3. Verifique a assinatura, deduplique por X-Webhook-Id e case pelo external_id.
4. Só então dê o pedido como pago. (transaction_status por polling exige JWT mobile — NÃO serve
   de fallback server-to-server para apps OAuth. A confirmação depende do webhook.)

## Observações importantes (estado atual)
- \`cashin.expired\` aparece na página pública de /docs, mas NENHUM código o emite hoje — não
  conte com esse evento até ele ser implementado.
- O exemplo de payload na página /docs (com status/confirmed_at) está desatualizado; o shape
  real de cashin.confirmed é o desta página (contraparte/paid_at, sem status).
- A divergência reais(cash-in) vs centavos(cash-out) é do sistema atual — normalize no seu lado.
`;
}
