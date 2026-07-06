export function getSecurityGuide(): string {
  return `# Guia de Segurança — API v2

## Cashout (/api/v2/transactions/cashout)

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

## Autenticação mobile (JWT + refresh token)

O app mobile não usa client_id/client_secret (oauth_token) nem app/scopes — ele autentica
o USUÁRIO diretamente via auth_login (email + senha, + 2FA se ativado). O resultado é um
par de tokens com propriedades bem diferentes do access_token de API app:

- access_token: um JWT (HS256), TTL de 15 minutos. Verificação é stateless (assinatura
  conferida localmente, sem round-trip ao banco a cada request) — por isso o TTL é curto:
  não existe forma de revogar um access_token individual antes de expirar.
- refresh_token: uma string opaca (não é JWT), TTL de 30 dias, guardada no servidor como
  hash (nunca em texto puro, mesmo padrão de signing_key/token de API app).

Um app mobile real deve chamar auth_refresh PROATIVAMENTE, um pouco antes dos 15 minutos
do access_token expirarem (ex: em background, ou ao detectar um 401 de token expirado),
em vez de esperar o usuário cair de sessão. Cada chamada a auth_refresh ROTACIONA o par:
o refresh_token usado é revogado atomicamente antes do novo par ser emitido — reusar um
refresh_token já trocado (ex: duas chamadas concorrentes com o mesmo token, ou um replay)
falha com 401 REFRESH_INVALID. Trate REFRESH_INVALID como sessão encerrada: descarte os
tokens salvos e mande o usuário fazer auth_login de novo. auth_logout revoga o
refresh_token do dispositivo atual sem afetar outros dispositivos logados.

### Onde o access_token mobile pode ser usado hoje

O access_token retornado por auth_login É um Bearer token válido — o mesmo header
Authorization: Bearer <token> usado pelos apps server-to-server. Mas, no momento, os
endpoints v2 pré-existentes (balance, profile, cashin, cashout,
account/transactions/list) ainda REJEITAM esse token com 403 FORBIDDEN, mesmo que ele
seja um JWT válido e não-expirado — cada um desses endpoints tem uma checagem explícita
que só aceita o token opaco de API app (obtido via oauth_token). Na prática, hoje o
access_token mobile só serve pra chamar os próprios endpoints de auth
(auth_login/auth_refresh/auth_logout, que aliás não exigem Bearer nenhum). Habilitar
balance/profile/cashin/account/transactions/list pra aceitar o token mobile é um trabalho
já mapeado, mas ainda não implementado.

cashout tem um motivo adicional (além do bloqueio acima) pra continuar rejeitando auth
mobile: o fluxo pensado para o app (PIX autorizado por PIN de segurança, sem exigir
HMAC/IP-whitelist) depende de decisões de schema que ainda não foram tomadas — a
idempotency key e o log de auditoria do cashout hoje são montados em cima de um
apiAppId que não existe numa requisição autenticada só por userId/JWT mobile. Não
existe hoje NENHUM jeito de mandar PIX (cashout) autenticado só com o access_token
mobile — é sempre 403 FORBIDDEN, independentemente do token estar ou não expirado.
`;
}
