export function getSecurityGuide(): string {
  return `# Guia de Segurança — Cashout (/v2/transactions/cashout)

O único endpoint que exige assinatura é o cashout (envio de PIX). Os outros endpoints usam só Bearer token.

## 1. IP whitelist
Se o app tiver IPs cadastrados na whitelist, a requisição só é aceita vindo de um desses IPs.
Sem whitelist cadastrada = qualquer IP é aceito. Verificado ANTES da assinatura.

## 2. Headers obrigatórios
- X-Signature: assinatura HMAC-SHA256 em hex
- X-Timestamp: unix timestamp (segundos) do momento do envio
- X-Nonce: UUID único por requisição (nunca reaproveitar)

## 3. Tolerância de timestamp
X-Timestamp deve estar dentro de ±5 min (300s) do horário do servidor. Fora disso: INVALID_TIMESTAMP.

## 4. Anti-replay (nonce)
Cada X-Nonce só pode ser usado uma vez. Reaproveitar um nonce já visto: REPLAY_DETECTED.
Gere um UUID v4 novo pra cada requisição.

## 5. Assinatura HMAC
Calcule HMAC-SHA256 usando sua signing_key (fornecida na criação do app) sobre a concatenação:
  timestamp + nonce + raw_body
Onde raw_body é o JSON exato enviado no corpo (string, antes de qualquer parse).
Envie o resultado em hex no header X-Signature.

Exemplo (Node.js):
\`\`\`js
const crypto = require('crypto');
const payload = timestamp + nonce + rawBodyString;
const signature = crypto.createHmac('sha256', signingKey).update(payload).digest('hex');
\`\`\`

## Ordem de validação no servidor
1. Bearer token válido (UNAUTHORIZED)
2. Scope pix.send presente (FORBIDDEN)
3. IP whitelist (FORBIDDEN)
4. Headers de assinatura presentes (MISSING_SIGNATURE)
5. Timestamp dentro da tolerância (INVALID_TIMESTAMP)
6. Nonce não usado antes (REPLAY_DETECTED)
7. Assinatura HMAC válida (INVALID_SIGNATURE)
`;
}
