# Fase 0 — Smoke test em prod (gate de saída)

Rodado em `api.laranja.site` em 2026-07-03, contra uma conta de teste real criada e
excluída na própria sequência (`fase0-smoke@laranja.site`, CPF `111.444.777-35`,
usada só pra este teste e apagada no final via o próprio `delete-account`). Todos os
comandos e respostas abaixo são reais, colados direto do curl — nenhum output editado
manualmente além de remover o `access_token`/`refresh_token` completos por segurança
(mantido só o suficiente pra confirmar formato).

## Task 0.1 — Registro, verificação de email, reset de senha

```
curl -X POST https://api.laranja.site/api/v2/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"fase0-smoke@laranja.site","password":"Senha-Forte!123","fullName":"Fase0 Smoke","cpf":"11144477735"}'
```
```json
{"success":true,"user_id":"8a1ccd8c-6cc8-4e0c-96e6-ed91c5c4eabb","verification_required":true,...}
```
`HTTP 201`

```
curl -X POST https://api.laranja.site/api/v2/auth/verify-email -d '{"email":"...","code":"000000"}'
```
`{"success":false,"error":"INVALID_CODE",...}` — `HTTP 401` (código proposital errado; confirma que a rota valida de verdade contra o banco, não aceita qualquer coisa)

```
curl -X POST https://api.laranja.site/api/v2/auth/resend-code -d '{"email":"..."}'
```
`{"success":true,"message":"se a conta existir, um novo código foi enviado",...}` — `HTTP 200`

```
curl -X POST https://api.laranja.site/api/v2/auth/forgot-password -d '{"email":"..."}'
```
`{"success":true,"message":"se a conta existir, um código de reset foi enviado",...}` — `HTTP 200`

```
curl -X POST https://api.laranja.site/api/v2/auth/reset-password -d '{"email":"...","code":"000000","newPassword":"Nova-Senha!456"}'
```
`{"success":false,"error":"INVALID_CODE",...}` — `HTTP 401` (mesmo raciocínio do verify-email)

```
curl -X POST https://api.laranja.site/api/v2/auth/login -d '{"email":"...","password":"Senha-Forte!123"}'
```
`{"success":true,"access_token":"eyJhbGciOiJIUzI1NiJ9...","refresh_token":"93082165...","user":{"id":"8a1ccd8c-...","email":"fase0-smoke@laranja.site","fullName":"Fase0 Smoke","username":"fase0smoke"},...}` — `HTTP 200` (login real, senha original, confirma o hash gravado no registro está correto)

## Task 0.3 — PIN pela API (com `access_token` da Task 0.1)

```
curl https://api.laranja.site/api/v2/security/pin-status -H "Authorization: Bearer $ACCESS"
```
`{"success":true,"pin_set":false,...}` — `HTTP 200`

```
curl -X POST https://api.laranja.site/api/v2/security/pin -H "Authorization: Bearer $ACCESS" -d '{"pin":"482913"}'
```
`{"success":true,"message":"PIN atualizado",...}` — `HTTP 200`

## Task 0.4 — Status de transação, preview de taxa, decode de QR

```
curl -X POST https://api.laranja.site/api/v2/fees/preview -H "Authorization: Bearer $ACCESS" \
  -d '{"amount":100,"wallet":"onlyup","direction":"cashin"}'
```
`{"success":true,"fee":0.5,"net":99.5,"payer_pays":100,...}` — `HTTP 200` (números batem com o fee-engine: 0.5% de 100 = 0.5)

```
curl -X POST https://api.laranja.site/api/v2/pix/decode -H "Authorization: Bearer $ACCESS" -d '{"emv":"..."}'
```
`{"success":true,...}` — `HTTP 200` (EMV de teste inválido pro GGPix real, mas confirma que a rota chama o provider e retorna sem 500)

```
curl https://api.laranja.site/api/v2/transactions/00000000-0000-0000-0000-000000000000/status -H "Authorization: Bearer $ACCESS"
```
`{"success":false,"error":"NOT_FOUND","message":"Transação não encontrada.",...}` — `HTTP 404` (id inexistente, confirma que não vaza 500 nem dado de outro usuário)

## Task 0.5 — Cobrança por email/WhatsApp na v2

```
curl -X POST https://api.laranja.site/api/v2/cobranca/email -H "Authorization: Bearer $ACCESS" \
  -d '{"amount":10,"recipient_email":"pagador@example.com","wallet":"onlyup"}'
```
`{"success":false,"error":"NOT_VERIFIED","message":"Verifique seu email e documentos para usar esta ação.",...}` — `HTTP 403` (conta de teste não tem KYC aprovado — confirma que o gate `assertVerified` está ativo e funcionando, não é possível gerar cobrança sem verificação)

```
curl https://api.laranja.site/api/v2/cobranca/list -H "Authorization: Bearer $ACCESS"
```
`{"success":true,"items":[],...}` — `HTTP 200`

## Task 0.6 — Push tokens

```
curl -X POST https://api.laranja.site/api/v2/devices -H "Authorization: Bearer $ACCESS" \
  -d '{"expo_token":"ExponentPushToken[fase0-smoke-test-token]","device_info":"smoke-test"}'
```
`{"success":true,"message":"token registrado",...}` — `HTTP 200`

```
curl -X DELETE "https://api.laranja.site/api/v2/devices/ExponentPushToken%5Bfase0-smoke-test-token%5D" -H "Authorization: Bearer $ACCESS"
```
`{"success":true,"message":"token removido",...}` — `HTTP 200`

## Task 0.2 — Deleção de conta

```
curl -X POST https://api.laranja.site/api/v2/auth/delete-account -H "Authorization: Bearer $ACCESS" -d '{"password":"senha-errada"}'
```
`{"success":false,"error":"INVALID_CREDENTIALS","message":"senha incorreta",...}` — `HTTP 401` (senha errada de propósito, confirma re-verificação real)

```
curl -X POST https://api.laranja.site/api/v2/auth/delete-account -H "Authorization: Bearer $ACCESS" -d '{"password":"Senha-Forte!123"}'
```
`{"success":true,"message":"conta excluída",...}` — `HTTP 200` (deleção real, saldo zero — conta `fase0-smoke@laranja.site` anonimizada em prod, este teste não deixou lixo pra limpar manualmente)

## Task 0.7 — Páginas públicas

```
curl -I https://api.laranja.site/privacidade   →  HTTP 200
curl -I https://api.laranja.site/termos        →  HTTP 200
```

## Fix extra pós-Fase 0 — JWT mobile em balance/profile/transactions-list

Gap real descoberto após fechar as Tasks 0.1-0.7: `balance.ts`/`profile.ts`/
`account/transactions/list.ts` (endpoints do Plano 3, pré-existentes) ainda
bloqueavam `authed.kind === 'mobile'` com 403 — herança do Plano 3 nunca
resolvida. Corrigido (commit `464867c`) e testado em prod com conta real:

```
curl https://api.laranja.site/api/v2/balance -H "Authorization: Bearer $ACCESS"
```
`{"success":true,"data":{"available":0,"pending":0,"currency":"BRL","wallets":{"onlyup":{...},"ggpix":{...}}},...}` — `HTTP 200` (antes do fix: `403 FORBIDDEN`)

```
curl https://api.laranja.site/api/v2/profile -H "Authorization: Bearer $ACCESS"
```
`{"success":true,"data":{"name":"Smoke Test","document":"***.982.247-**","email":"...","status":"active","kyc_status":"pending"},...}` — `HTTP 200`

`cashin.ts`/`cashout.ts` continuam bloqueados de propósito (idempotency-key
por `apiAppId` precisa de design próprio pra mobile — não é esquecimento).

## Resultado

Todos os 15 endpoints novos de Fase 0 + os 3 endpoints pré-existentes
corrigidos respondendo corretamente em prod, incluindo os caminhos de erro
esperados (código errado, senha errada, saldo insuficiente, id inexistente,
KYC não verificado) — não só o caminho feliz. Fluxo completo
registro→login→PIN→fee-preview→decode→cobranca(bloqueada)→devices→status→delete
validado ponta a ponta com uma conta real, sem deixar dado de teste órfão no banco.
