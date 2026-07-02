# Integração Pix OnlyUp/PixUp com Node.js, Certificados mTLS, OAuth2 e Webhook

Este documento explica como integrar a API Pix da OnlyUp/PixUp usando Node.js, certificado mTLS, OAuth2 Client Credentials, geração de cobrança Pix e processamento de webhook quando o pagamento é recebido.

---

# 1. Visão geral

A integração usa dois mecanismos principais de autenticação:

1. **Certificado mTLS**
   - A API exige que o cliente envie um certificado digital na conexão HTTPS.
   - Esse certificado pode estar em `.pfx` ou em `.crt` + `.key`.

2. **OAuth2 Client Credentials**
   - Depois de autenticar a conexão via certificado, é necessário gerar um `access_token`.
   - Esse token é usado nas chamadas seguintes, como criação de cobrança Pix.

Fluxo geral:

```txt
1. Configurar certificado mTLS
2. Chamar POST /oauth/token com client_id e client_secret
3. Receber access_token
4. Chamar POST /cob com Authorization: Bearer access_token
5. Salvar txId da cobrança no banco
6. Receber webhook quando o Pix for pago
7. Identificar pagamento usando data.txId
8. Marcar cobrança como paga
```

---

# 2. Base URL Cash-in

Para operações de Cash-in, ou seja, recebimento Pix, a base URL usada é:

```txt
https://api.pix.onlyup.com.br
```

Endpoints principais:

```txt
POST /oauth/token
POST /cob
```

---

# 3. Arquivos de certificado

A OnlyUp/PixUp pode enviar arquivos como:

```txt
ONLYUP_39.crt
ONLYUP_39.key
ONLYUP_39.csr
ONLYUP_39.pfx
```

Cada um tem uma função diferente.

---

## 3.1. Arquivo `.crt`

Exemplo:

```txt
ONLYUP_39.crt
```

O `.crt` é o certificado público do cliente.

Ele é usado para identificar sua aplicação na conexão mTLS.

Normalmente é usado junto com o `.key`.

Exemplo em Node.js:

```js
cert: fs.readFileSync('./ONLYUP_39.crt'),
key: fs.readFileSync('./ONLYUP_39.key')
```

---

## 3.2. Arquivo `.key`

Exemplo:

```txt
ONLYUP_39.key
```

O `.key` é a chave privada do certificado.

Esse arquivo é extremamente sensível.

Nunca envie esse arquivo para terceiros sem necessidade e nunca suba para GitHub.

Ele serve para provar que sua aplicação é dona do certificado `.crt`.

---

## 3.3. Arquivo `.pfx`

Exemplo:

```txt
ONLYUP_39.pfx
```

O `.pfx` normalmente contém o certificado público e a chave privada juntos.

Ele costuma ser protegido por senha.

No Node.js, o `.pfx` é uma das formas mais simples de configurar mTLS:

```js
pfx: fs.readFileSync('./ONLYUP_39.pfx'),
passphrase: process.env.ONLYUP_PFX_PASSPHRASE
```

---

## 3.4. Arquivo `.csr`

Exemplo:

```txt
ONLYUP_39.csr
```

O `.csr` é uma solicitação de assinatura de certificado.

Ele é usado durante a emissão do certificado.

Normalmente, a aplicação **não usa o `.csr`** para chamar a API.

Para integrar com a API, geralmente você usa:

```txt
.pfx
```

ou:

```txt
.crt + .key
```

---

# 4. Cash-in e Cash-out

A documentação informa que existem certificados diferentes para Cash-in e Cash-out.

## 4.1. Cash-in

Cash-in é usado para receber Pix, gerar QR Code e criar cobranças.

Base URL:

```txt
https://api.pix.onlyup.com.br
```

Use o certificado e a senha de Cash-in.

---

## 4.2. Cash-out

Cash-out é usado para envio de Pix, saque ou pagamento.

Base URL citada na documentação:

```txt
https://secureapi.onlyup-prod.onz.software
```

Use o certificado e a senha de Cash-out.

---

# 5. Importante sobre SSL

Durante os testes, o servidor retornou erro de verificação de certificado:

```txt
UNABLE_TO_VERIFY_LEAF_SIGNATURE
unable to verify the first certificate
```

Isso acontece porque o certificado do servidor parece ser emitido por uma cadeia privada da ONZ Software.

A própria documentação informa que é necessário desabilitar a verificação SSL.

No Node.js, isso é feito com:

```js
rejectUnauthorized: false
```

Atenção: isso funciona para teste e para seguir a documentação, mas o ideal em produção seria pedir para a OnlyUp/ONZ o certificado CA raiz/intermediário correto e usar:

```js
ca: fs.readFileSync('./onz-ca.crt'),
rejectUnauthorized: true
```

---

# 6. Erros comuns e significados

---

## 6.1. `UNABLE_TO_VERIFY_LEAF_SIGNATURE`

Erro:

```txt
unable to verify the first certificate
UNABLE_TO_VERIFY_LEAF_SIGNATURE
```

Significado:

O Node.js não conseguiu validar o certificado SSL do servidor.

Solução usada no teste:

```js
rejectUnauthorized: false
```

Solução ideal em produção:

```js
ca: fs.readFileSync('./onz-ca.crt'),
rejectUnauthorized: true
```

---

## 6.2. `ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED`

Erro:

```txt
tlsv13 alert certificate required
ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED
```

Significado:

A API exige certificado mTLS.

Ou seja, você tentou chamar a API sem enviar certificado de cliente.

Solução com `.pfx`:

```js
pfx: fs.readFileSync('./ONLYUP_39.pfx'),
passphrase: process.env.ONLYUP_PFX_PASSPHRASE
```

Solução com `.crt` e `.key`:

```js
cert: fs.readFileSync('./ONLYUP_39.crt'),
key: fs.readFileSync('./ONLYUP_39.key')
```

---

## 6.3. `401 Unauthorized`

Erro:

```json
{
  "title": "Não autorizado",
  "status": 401,
  "detail": "Unauthorized"
}
```

Significado:

A chamada chegou na API, mas está sem autorização válida.

Normalmente acontece quando:

```txt
- Não foi enviado Bearer Token
- O token expirou
- client_id/client_secret estão incorretos
- O certificado não pertence ao mesmo ambiente/conta
- A conta não tem permissão para aquele endpoint
```

Solução:

Gerar token em:

```txt
POST /oauth/token
```

E depois enviar:

```http
Authorization: Bearer SEU_ACCESS_TOKEN
```

---

## 6.4. `500 Erro Interno do Servidor`

Erro:

```json
{
  "type": "https://pix.onlyup.com.br/qr/v3/error/ErroInternoDoServidor",
  "title": "Erro Interno do Servidor",
  "status": 500,
  "detail": "Para mais informações, contate a equipe de desenvolvimento."
}
```

Significado:

A API teve erro interno ao processar a requisição.

No teste, isso ocorreu quando o payload da cobrança Pix estava incompleto.

Payload incompleto que causou problema:

```json
{
  "chave": "SUA_CHAVE_PIX"
}
```

Payload correto usado:

```json
{
  "calendario": {
    "expiracao": 3600
  },
  "valor": {
    "original": "1.00"
  },
  "chave": "SUA_CHAVE_PIX",
  "solicitacaoPagador": "Pagamento Laranja Pay"
}
```

---

# 7. Instalação do projeto Node.js

Crie uma pasta:

```bash
mkdir onlyup-pix
cd onlyup-pix
```

Inicialize o projeto:

```bash
npm init -y
```

Instale as dependências:

```bash
npm install undici dotenv express
```

Estrutura recomendada:

```txt
onlyup-pix/
├── gerar-pix.js
├── webhook.js
├── .env
├── .gitignore
├── ONLYUP_39.pfx
├── ONLYUP_39.crt
├── ONLYUP_39.key
└── package.json
```

---

# 8. Arquivo `.gitignore`

Crie o arquivo `.gitignore`:

```gitignore
node_modules
.env

*.pfx
*.key
*.crt
*.csr
*.pem
```

Isso evita subir certificados e credenciais para o GitHub.

---

# 9. Arquivo `.env`

Crie o arquivo `.env`:

```env
ONLYUP_BASE_URL=https://api.pix.onlyup.com.br

ONLYUP_CLIENT_ID=coloque_seu_client_id_aqui
ONLYUP_CLIENT_SECRET=coloque_seu_client_secret_aqui

ONLYUP_PFX_PATH=./ONLYUP_39.pfx
ONLYUP_PFX_PASSPHRASE=coloque_a_senha_do_certificado_aqui

ONLYUP_PIX_KEY=coloque_sua_chave_pix_aqui
```

O `client_id` e o `client_secret` devem ser obtidos no portal:

```txt
finance.onlyup.com
```

---

# 10. Endpoint para obter Access Token

Endpoint:

```http
POST https://api.pix.onlyup.com.br/oauth/token
```

Body:

```json
{
  "grant_type": "client_credentials",
  "client_id": "SEU_CLIENT_ID",
  "client_secret": "SEU_CLIENT_SECRET"
}
```

Resposta esperada:

```json
{
  "access_token": "TOKEN_DE_ACESSO",
  "expires_in": 300,
  "refresh_expires_in": 0,
  "token_type": "Bearer",
  "not-before-policy": 0,
  "scope": "string"
}
```

O token expira em aproximadamente 5 minutos.

Por isso, o ideal é armazenar em cache e reutilizar até próximo do vencimento.

---

# 11. Código completo para gerar Pix

Crie o arquivo:

```txt
gerar-pix.js
```

Código:

```js
require('dotenv').config();

const { Agent, fetch } = require('undici');
const fs = require('fs');

const BASE_URL = process.env.ONLYUP_BASE_URL || 'https://api.pix.onlyup.com.br';

const CLIENT_ID = process.env.ONLYUP_CLIENT_ID;
const CLIENT_SECRET = process.env.ONLYUP_CLIENT_SECRET;

const PFX_PATH = process.env.ONLYUP_PFX_PATH || './ONLYUP_39.pfx';
const PFX_PASSPHRASE = process.env.ONLYUP_PFX_PASSPHRASE;

const PIX_KEY = process.env.ONLYUP_PIX_KEY;

if (!CLIENT_ID) {
  throw new Error('ONLYUP_CLIENT_ID não foi definido no .env');
}

if (!CLIENT_SECRET) {
  throw new Error('ONLYUP_CLIENT_SECRET não foi definido no .env');
}

if (!PFX_PASSPHRASE) {
  throw new Error('ONLYUP_PFX_PASSPHRASE não foi definido no .env');
}

if (!PIX_KEY) {
  throw new Error('ONLYUP_PIX_KEY não foi definido no .env');
}

const dispatcher = new Agent({
  connect: {
    pfx: fs.readFileSync(PFX_PATH),
    passphrase: PFX_PASSPHRASE,

    /*
      A documentação da OnlyUp/PixUp informa que a verificação SSL
      deve ser desabilitada.

      Em produção, o ideal é solicitar a CA raiz/intermediária correta
      para usar rejectUnauthorized: true.
    */
    rejectUnauthorized: false,
  },
});

let cachedToken = null;
let cachedTokenExpiresAt = 0;

async function requestJson(url, options) {
  const response = await fetch(url, {
    dispatcher,
    ...options,
  });

  const text = await response.text();

  let data;

  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  return {
    ok: response.ok,
    status: response.status,
    data,
    raw: text,
  };
}

async function getAccessToken() {
  const now = Date.now();

  if (cachedToken && now < cachedTokenExpiresAt) {
    return cachedToken;
  }

  const result = await requestJson(`${BASE_URL}/oauth/token`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      grant_type: 'client_credentials',
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
    }),
  });

  console.log('TOKEN STATUS:', result.status);

  if (!result.ok) {
    console.log('TOKEN RESPONSE:', result.data);
    throw new Error('Erro ao obter access_token');
  }

  if (!result.data || !result.data.access_token) {
    console.log('TOKEN RESPONSE:', result.data);
    throw new Error('Resposta não contém access_token');
  }

  const expiresIn = result.data.expires_in || 300;

  cachedToken = result.data.access_token;

  /*
    O token geralmente expira em 300 segundos.
    Aqui usamos uma margem de segurança de 30 segundos.
  */
  cachedTokenExpiresAt = Date.now() + (expiresIn - 30) * 1000;

  return cachedToken;
}

async function criarPix({
  valor = '1.00',
  expiracao = 3600,
  solicitacaoPagador = 'Pagamento Laranja Pay',
  cpf,
  nome,
} = {}) {
  const accessToken = await getAccessToken();

  const payload = {
    calendario: {
      expiracao,
    },
    valor: {
      original: valor,
    },
    chave: PIX_KEY,
    solicitacaoPagador,
  };

  /*
    O devedor pode ser opcional.
    Caso queira informar dados do pagador, envie cpf e nome.
  */
  if (cpf && nome) {
    payload.devedor = {
      cpf,
      nome,
    };
  }

  console.log('\nPAYLOAD PIX:');
  console.log(JSON.stringify(payload, null, 2));

  const result = await requestJson(`${BASE_URL}/cob`, {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  console.log('\nPIX STATUS:', result.status);
  console.log('PIX RESPONSE:');
  console.log(JSON.stringify(result.data, null, 2));

  if (!result.ok) {
    throw new Error('Erro ao criar cobrança Pix');
  }

  return result.data;
}

async function main() {
  try {
    const pix = await criarPix({
      valor: '1.00',
      expiracao: 3600,
      solicitacaoPagador: 'Pagamento Laranja Pay',
    });

    console.log('\nPIX GERADO COM SUCESSO');
    console.log(JSON.stringify(pix, null, 2));
  } catch (error) {
    console.error('\nERRO:', error.message);

    if (error.cause) {
      console.error('CAUSE:', error.cause);
    }
  }
}

main();
```

---

# 12. Como rodar

Execute:

```bash
node gerar-pix.js
```

Fluxo esperado:

```txt
TOKEN STATUS: 201
PIX STATUS: 201
PIX GERADO COM SUCESSO
```

Dependendo da API, o status pode vir como `200` ou `201`.

---

# 13. Payload para criar Pix

Payload básico:

```json
{
  "calendario": {
    "expiracao": 3600
  },
  "valor": {
    "original": "1.00"
  },
  "chave": "SUA_CHAVE_PIX",
  "solicitacaoPagador": "Pagamento Laranja Pay"
}
```

---

## 13.1. `calendario.expiracao`

Tempo de expiração da cobrança em segundos.

Exemplo:

```json
{
  "expiracao": 3600
}
```

`3600` segundos = 1 hora.

---

## 13.2. `valor.original`

Valor da cobrança.

Deve ser enviado como string.

Exemplo:

```json
{
  "original": "1.00"
}
```

Outros exemplos:

```json
{
  "original": "10.00"
}
```

```json
{
  "original": "99.90"
}
```

---

## 13.3. `chave`

Chave Pix que receberá o pagamento.

Exemplo:

```json
{
  "chave": "SUA_CHAVE_PIX"
}
```

---

## 13.4. `solicitacaoPagador`

Mensagem exibida ao pagador.

Exemplo:

```json
{
  "solicitacaoPagador": "Pagamento Laranja Pay"
}
```

---

# 14. Payload com devedor

Caso queira informar dados do pagador:

```json
{
  "calendario": {
    "expiracao": 3600
  },
  "valor": {
    "original": "1.00"
  },
  "chave": "SUA_CHAVE_PIX",
  "solicitacaoPagador": "Pagamento Laranja Pay",
  "devedor": {
    "cpf": "00000000000",
    "nome": "Nome do Cliente"
  }
}
```

No código:

```js
await criarPix({
  valor: '1.00',
  expiracao: 3600,
  solicitacaoPagador: 'Pagamento Laranja Pay',
  cpf: '00000000000',
  nome: 'Nome do Cliente',
});
```

---

# 15. Usando `.crt` e `.key` em vez de `.pfx`

Se não quiser usar `.pfx`, é possível usar `.crt` + `.key`.

Substitua o dispatcher por:

```js
const dispatcher = new Agent({
  connect: {
    cert: fs.readFileSync('./ONLYUP_39.crt'),
    key: fs.readFileSync('./ONLYUP_39.key'),
    rejectUnauthorized: false,
  },
});
```

Nesse caso, normalmente não precisa de:

```js
pfx
passphrase
```

A menos que sua chave `.key` tenha senha.

---

# 16. Testando com curl

---

## 16.1. Obter token com `.pfx`

```bash
curl -v --insecure \
  --cert-type P12 \
  --cert "./ONLYUP_39.pfx:SENHA_DO_CERTIFICADO" \
  -X POST "https://api.pix.onlyup.com.br/oauth/token" \
  -H "accept: application/json" \
  -H "content-type: application/json" \
  -d '{
    "grant_type": "client_credentials",
    "client_id": "SEU_CLIENT_ID",
    "client_secret": "SEU_CLIENT_SECRET"
  }'
```

---

## 16.2. Obter token com `.crt` e `.key`

```bash
curl -v --insecure \
  --cert "./ONLYUP_39.crt" \
  --key "./ONLYUP_39.key" \
  -X POST "https://api.pix.onlyup.com.br/oauth/token" \
  -H "accept: application/json" \
  -H "content-type: application/json" \
  -d '{
    "grant_type": "client_credentials",
    "client_id": "SEU_CLIENT_ID",
    "client_secret": "SEU_CLIENT_SECRET"
  }'
```

---

## 16.3. Gerar Pix com curl

Depois de obter o token:

```bash
curl -v --insecure \
  --cert-type P12 \
  --cert "./ONLYUP_39.pfx:SENHA_DO_CERTIFICADO" \
  -X POST "https://api.pix.onlyup.com.br/cob" \
  -H "accept: application/json" \
  -H "content-type: application/json" \
  -H "authorization: Bearer SEU_ACCESS_TOKEN" \
  -d '{
    "calendario": {
      "expiracao": 3600
    },
    "valor": {
      "original": "1.00"
    },
    "chave": "SUA_CHAVE_PIX",
    "solicitacaoPagador": "Pagamento Laranja Pay"
  }'
```

---

# 17. Configuração no Postman

Para testar pelo Postman:

1. Abra o Postman.
2. Vá em:

```txt
Settings > Certificates
```

3. Clique em:

```txt
Add Certificate
```

4. Em `Host`, coloque:

```txt
api.pix.onlyup.com.br
```

5. Adicione os arquivos:
   - `CRT file`: selecione o `.crt`
   - `KEY file`: selecione o `.key`

6. Desative a verificação SSL:

```txt
Settings > General > SSL certificate verification > OFF
```

7. Chame o endpoint de token:

```http
POST https://api.pix.onlyup.com.br/oauth/token
```

Body:

```json
{
  "grant_type": "client_credentials",
  "client_id": "SEU_CLIENT_ID",
  "client_secret": "SEU_CLIENT_SECRET"
}
```

8. Copie o `access_token`.

9. Chame o endpoint de cobrança:

```http
POST https://api.pix.onlyup.com.br/cob
```

Headers:

```http
Authorization: Bearer SEU_ACCESS_TOKEN
Content-Type: application/json
Accept: application/json
```

Body:

```json
{
  "calendario": {
    "expiracao": 3600
  },
  "valor": {
    "original": "1.00"
  },
  "chave": "SUA_CHAVE_PIX",
  "solicitacaoPagador": "Pagamento Laranja Pay"
}
```

---

# 18. Limite de requisições no token

A documentação informa que o endpoint de token aceita no máximo:

```txt
10 requisições por minuto
```

Caso esse limite seja ultrapassado, a API pode retornar `null`.

Por isso, não busque token a cada requisição.

O recomendado é:

```txt
1. Buscar token
2. Guardar em cache
3. Reutilizar até perto da expiração
4. Renovar apenas quando necessário
```

O código `gerar-pix.js` já faz cache básico do token.

---

# 19. Salvando a cobrança no banco

Quando uma cobrança Pix for criada, salve os dados no banco.

Exemplo de registro:

```json
{
  "id": "id_interno_do_sistema",
  "txId": "txid_retornado_pela_api",
  "status": "PENDING",
  "amount": "1.00",
  "currency": "BRL",
  "pixKey": "SUA_CHAVE_PIX",
  "provider": "onlyup",
  "createdAt": "2026-06-30T16:50:00.000Z",
  "paidAt": null,
  "endToEndId": null
}
```

O campo mais importante para identificar o pagamento depois é:

```txt
txId
```

Quando o webhook chegar, ele também trará:

```txt
data.txId
```

Então você usa esse valor para localizar a cobrança no banco.

---

# 20. Exemplo de tabela SQL para cobranças Pix

Exemplo simples:

```sql
CREATE TABLE pix_charges (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  tx_id VARCHAR(128) UNIQUE NOT NULL,
  provider VARCHAR(50) NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency VARCHAR(3) NOT NULL DEFAULT 'BRL',
  status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
  pix_key VARCHAR(255),
  end_to_end_id VARCHAR(255),
  provider_transaction_id VARCHAR(255),
  raw_create_response JSON,
  raw_webhook_response JSON,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at TIMESTAMP NULL
);
```

Campos principais:

```txt
tx_id → identifica a cobrança
status → PENDING, PAID, CANCELLED, REFUNDED
amount_cents → valor esperado em centavos
end_to_end_id → identificador Pix para auditoria
provider_transaction_id → ID interno da transação na API
raw_create_response → resposta bruta da criação da cobrança
raw_webhook_response → webhook completo recebido
```

---

# 21. Webhook de pagamento recebido

Quando o Pix é pago, a OnlyUp/PixUp envia um webhook para a URL configurada.

Esse webhook avisa que uma transação foi recebida.

Exemplo de webhook:

```json
{
  "data": {
    "id": 426749580,
    "txId": "1964012a264a1c9178a2dd7d474b35",
    "pixKey": "e5b4f149-3867-4770-a744-a0d9d5345d29",
    "status": "LIQUIDATED",
    "payment": {
      "amount": "1.00",
      "currency": "BRL"
    },
    "refunds": [],
    "createdAt": "2026-06-30T16:56:41.646+00:00",
    "errorCode": null,
    "endToEndId": "E10573521202606301656gEPx8u6ZiJP",
    "ticketData": {},
    "webhookType": "RECEIVE",
    "debtorAccount": {
      "ispb": "10573521",
      "name": "NOME DO PAGADOR",
      "issuer": "0000",
      "number": "0000",
      "document": "DOCUMENTO_DO_PAGADOR",
      "accountType": "CACC"
    },
    "idempotencyKey": null,
    "creditDebitType": "CREDIT",
    "creditorAccount": {
      "ispb": "29477089",
      "name": "NOME DO RECEBEDOR",
      "issuer": "0000",
      "number": "0000",
      "document": "DOCUMENTO_DO_RECEBEDOR",
      "accountType": "TRAN"
    },
    "localInstrument": "QRDN",
    "transactionType": "PIX",
    "remittanceInformation": "INFORMACAO_ADICIONAL"
  },
  "type": "RECEIVE"
}
```

---

# 22. Como identificar que o Pix foi pago

O campo mais importante é:

```txt
data.status
```

Quando o status vier como:

```txt
LIQUIDATED
```

significa que o Pix foi liquidado, ou seja, o pagamento foi recebido com sucesso.

Validação recomendada:

```js
const isPixRecebido =
  webhook.type === 'RECEIVE' &&
  webhook.data?.webhookType === 'RECEIVE' &&
  webhook.data?.transactionType === 'PIX' &&
  webhook.data?.creditDebitType === 'CREDIT' &&
  webhook.data?.status === 'LIQUIDATED';
```

Se `isPixRecebido` for `true`, o sistema pode considerar o pagamento como aprovado.

---

# 23. Campo `data.txId`

O campo `data.txId` é usado para identificar qual cobrança foi paga.

Exemplo:

```json
{
  "txId": "1964012a264a1c9178a2dd7d474b35"
}
```

Fluxo correto:

```txt
1. Criar cobrança Pix
2. Salvar txId no banco
3. Receber webhook
4. Ler data.txId
5. Buscar cobrança no banco pelo txId
6. Atualizar cobrança como paga
```

Exemplo:

```js
const txId = webhook.data.txId;

const cobranca = await db.pix_charges.findUnique({
  where: {
    tx_id: txId,
  },
});
```

---

# 24. Campo `data.payment.amount`

Esse campo indica o valor pago.

Exemplo:

```json
{
  "payment": {
    "amount": "1.00",
    "currency": "BRL"
  }
}
```

É importante comparar o valor pago com o valor esperado da cobrança.

Exemplo:

```js
function reaisParaCentavos(valor) {
  return Math.round(Number(valor) * 100);
}

const valorPagoCentavos = reaisParaCentavos(webhook.data.payment.amount);
const valorEsperadoCentavos = cobranca.amount_cents;

if (valorPagoCentavos !== valorEsperadoCentavos) {
  throw new Error('Valor pago diferente do valor esperado');
}
```

---

# 25. Campo `data.endToEndId`

O `endToEndId` é o identificador único da transação Pix no sistema financeiro.

Exemplo:

```json
{
  "endToEndId": "E10573521202606301656gEPx8u6ZiJP"
}
```

Esse campo deve ser salvo no banco para:

```txt
- Auditoria
- Suporte
- Conciliação
- Rastreamento do pagamento
- Prova de pagamento
```

---

# 26. Campo `data.id`

Exemplo:

```json
{
  "id": 426749580
}
```

Esse é o ID interno da transação no provedor.

Também é útil salvar no banco como:

```txt
provider_transaction_id
```

---

# 27. Campo `data.createdAt`

Exemplo:

```json
{
  "createdAt": "2026-06-30T16:56:41.646+00:00"
}
```

Esse campo representa a data/hora do evento.

Pode ser salvo como:

```txt
paid_at
```

quando o status for `LIQUIDATED`.

---

# 28. Campo `data.debtorAccount`

Representa a conta pagadora.

Exemplo:

```json
{
  "debtorAccount": {
    "ispb": "10573521",
    "name": "NOME DO PAGADOR",
    "issuer": "0000",
    "number": "0000",
    "document": "DOCUMENTO_DO_PAGADOR",
    "accountType": "CACC"
  }
}
```

Campos úteis:

```txt
name → nome do pagador
document → CPF/CNPJ do pagador
ispb → instituição financeira do pagador
accountType → tipo da conta
```

---

# 29. Campo `data.creditorAccount`

Representa a conta recebedora.

Exemplo:

```json
{
  "creditorAccount": {
    "ispb": "29477089",
    "name": "NOME DO RECEBEDOR",
    "issuer": "0000",
    "number": "0000",
    "document": "DOCUMENTO_DO_RECEBEDOR",
    "accountType": "TRAN"
  }
}
```

Esse objeto representa quem recebeu o Pix.

---

# 30. Campo `data.refunds`

Exemplo:

```json
{
  "refunds": []
}
```

Se estiver vazio, não houve devolução.

Se houver itens dentro de `refunds`, o sistema deve verificar se o pagamento foi parcial ou totalmente devolvido.

---

# 31. Campo `data.localInstrument`

Exemplo:

```json
{
  "localInstrument": "QRDN"
}
```

`QRDN` normalmente indica QR Code dinâmico.

---

# 32. Campo `data.transactionType`

Exemplo:

```json
{
  "transactionType": "PIX"
}
```

Use esse campo para confirmar que o evento é de Pix.

---

# 33. Campo `data.creditDebitType`

Exemplo:

```json
{
  "creditDebitType": "CREDIT"
}
```

`CREDIT` indica entrada de dinheiro.

Para Cash-in, o esperado é:

```txt
CREDIT
```

---

# 34. Endpoint webhook em Node.js com Express

Crie o arquivo:

```txt
webhook.js
```

Código:

```js
const express = require('express');

const app = express();

app.use(express.json());

function reaisParaCentavos(valor) {
  return Math.round(Number(valor) * 100);
}

app.post('/webhooks/onlyup/pix', async (req, res) => {
  try {
    const webhook = req.body;

    console.log('WEBHOOK RECEBIDO:');
    console.log(JSON.stringify(webhook, null, 2));

    const data = webhook.data;

    if (!data) {
      return res.status(400).json({
        error: 'Webhook sem data',
      });
    }

    const isPixRecebido =
      webhook.type === 'RECEIVE' &&
      data.webhookType === 'RECEIVE' &&
      data.transactionType === 'PIX' &&
      data.creditDebitType === 'CREDIT' &&
      data.status === 'LIQUIDATED';

    if (!isPixRecebido) {
      return res.status(200).json({
        received: true,
        ignored: true,
        reason: 'Evento não é Pix recebido liquidado',
      });
    }

    const txId = data.txId;
    const amount = data.payment?.amount;
    const endToEndId = data.endToEndId;
    const providerTransactionId = data.id;
    const paidAt = data.createdAt;

    if (!txId) {
      return res.status(400).json({
        error: 'Webhook sem txId',
      });
    }

    /*
      Aqui você deve buscar a cobrança no banco pelo txId.

      Exemplo:

      const cobranca = await db.pix_charges.findUnique({
        where: {
          tx_id: txId
        }
      });
    */

    console.log('PIX LIQUIDADO');
    console.log('txId:', txId);
    console.log('amount:', amount);
    console.log('endToEndId:', endToEndId);
    console.log('providerTransactionId:', providerTransactionId);
    console.log('paidAt:', paidAt);

    /*
      Depois de encontrar a cobrança no banco:

      1. Verifique se ela existe.
      2. Verifique se ainda não foi paga.
      3. Compare o valor pago com o valor esperado.
      4. Salve endToEndId.
      5. Salve providerTransactionId.
      6. Salve o webhook bruto.
      7. Marque a cobrança como PAID.
      8. Libere saldo, pedido ou serviço.
    */

    return res.status(200).json({
      received: true,
      paid: true,
      txId,
    });
  } catch (error) {
    console.error('ERRO NO WEBHOOK:', error);

    return res.status(500).json({
      error: 'Erro interno no webhook',
    });
  }
});

app.listen(3000, () => {
  console.log('Webhook rodando em http://localhost:3000');
});
```

Rodar:

```bash
node webhook.js
```

---

# 35. Endpoint webhook com lógica de banco simulada

Exemplo mais completo com funções fictícias de banco:

```js
const express = require('express');

const app = express();

app.use(express.json());

function reaisParaCentavos(valor) {
  return Math.round(Number(valor) * 100);
}

async function buscarCobrancaPorTxId(txId) {
  /*
    Substituir pela busca real no banco.

    Exemplo Prisma:

    return prisma.pixCharge.findUnique({
      where: { txId }
    });
  */

  return null;
}

async function marcarCobrancaComoPaga({
  txId,
  paidAt,
  endToEndId,
  providerTransactionId,
  rawWebhook,
}) {
  /*
    Substituir pela atualização real no banco.

    Exemplo Prisma:

    return prisma.pixCharge.update({
      where: { txId },
      data: {
        status: 'PAID',
        paidAt: new Date(paidAt),
        endToEndId,
        providerTransactionId: String(providerTransactionId),
        rawWebhookResponse: rawWebhook
      }
    });
  */

  return true;
}

app.post('/webhooks/onlyup/pix', async (req, res) => {
  try {
    const webhook = req.body;
    const data = webhook.data;

    if (!data) {
      return res.status(400).json({
        error: 'Webhook sem data',
      });
    }

    const isPixRecebido =
      webhook.type === 'RECEIVE' &&
      data.webhookType === 'RECEIVE' &&
      data.transactionType === 'PIX' &&
      data.creditDebitType === 'CREDIT' &&
      data.status === 'LIQUIDATED';

    if (!isPixRecebido) {
      return res.status(200).json({
        received: true,
        ignored: true,
      });
    }

    const txId = data.txId;

    if (!txId) {
      return res.status(400).json({
        error: 'Webhook sem txId',
      });
    }

    const cobranca = await buscarCobrancaPorTxId(txId);

    if (!cobranca) {
      return res.status(404).json({
        error: 'Cobrança não encontrada',
        txId,
      });
    }

    if (cobranca.status === 'PAID') {
      return res.status(200).json({
        received: true,
        ignored: true,
        reason: 'Cobrança já estava paga',
        txId,
      });
    }

    const valorPagoCentavos = reaisParaCentavos(data.payment.amount);
    const valorEsperadoCentavos = cobranca.amount_cents;

    if (valorPagoCentavos !== valorEsperadoCentavos) {
      return res.status(400).json({
        error: 'Valor pago diferente do esperado',
        txId,
        valorPagoCentavos,
        valorEsperadoCentavos,
      });
    }

    await marcarCobrancaComoPaga({
      txId,
      paidAt: data.createdAt,
      endToEndId: data.endToEndId,
      providerTransactionId: data.id,
      rawWebhook: webhook,
    });

    return res.status(200).json({
      received: true,
      paid: true,
      txId,
    });
  } catch (error) {
    console.error('Erro ao processar webhook:', error);

    return res.status(500).json({
      error: 'Erro interno',
    });
  }
});

app.listen(3000, () => {
  console.log('Webhook rodando na porta 3000');
});
```

---

# 36. Idempotência

Webhook pode ser enviado mais de uma vez.

Por isso, o sistema precisa ser idempotente.

Ou seja: receber o mesmo webhook duas vezes não pode liberar saldo duas vezes.

Lógica correta:

```txt
1. Recebe webhook
2. Busca cobrança pelo txId
3. Se já estiver PAID, ignora
4. Se estiver PENDING, valida valor
5. Marca como PAID
6. Libera saldo
```

Exemplo:

```js
if (cobranca.status === 'PAID') {
  return {
    ignored: true,
    reason: 'Cobrança já estava paga',
  };
}
```

---

# 37. Ordem recomendada para processar webhook

Ordem recomendada:

```txt
1. Receber webhook
2. Verificar se existe body.data
3. Validar type === RECEIVE
4. Validar data.webhookType === RECEIVE
5. Validar data.transactionType === PIX
6. Validar data.creditDebitType === CREDIT
7. Validar data.status === LIQUIDATED
8. Pegar data.txId
9. Buscar cobrança no banco pelo txId
10. Verificar se cobrança existe
11. Verificar se ainda não foi paga
12. Comparar valor pago com valor esperado
13. Salvar endToEndId
14. Salvar providerTransactionId
15. Salvar webhook bruto
16. Marcar cobrança como PAID
17. Liberar saldo, pedido ou serviço
18. Retornar HTTP 200
```

---

# 38. Qual resposta HTTP retornar no webhook

Quando o webhook for recebido e processado corretamente:

```http
HTTP 200
```

Resposta:

```json
{
  "received": true
}
```

Se o evento for recebido mas ignorado:

```json
{
  "received": true,
  "ignored": true
}
```

Também retorne `200`.

Isso evita que a API fique reenviando o mesmo webhook.

Retorne `400` apenas se o payload estiver malformado.

Retorne `500` apenas se houve erro interno real.

---

# 39. Como relacionar Pix com usuário, pedido ou depósito

Quando criar uma cobrança, salve:

```json
{
  "userId": "user_123",
  "depositId": "dep_456",
  "txId": "1964012a264a1c9178a2dd7d474b35",
  "amount": "1.00",
  "status": "PENDING",
  "gateway": "onlyup"
}
```

Quando o webhook chegar:

```json
{
  "data": {
    "txId": "1964012a264a1c9178a2dd7d474b35",
    "status": "LIQUIDATED"
  }
}
```

Você busca:

```txt
txId = 1964012a264a1c9178a2dd7d474b35
```

E atualiza:

```txt
status = PAID
```

Depois libera o saldo ou confirma o pedido.

---

# 40. Exemplo de fluxo no gateway

Exemplo de fluxo para gateway de pagamento:

```txt
Usuário solicita depósito de R$ 100,00
        ↓
Sistema chama OnlyUp /cob
        ↓
OnlyUp retorna cobrança Pix
        ↓
Sistema salva txId no banco
        ↓
Usuário paga o Pix
        ↓
OnlyUp envia webhook
        ↓
Sistema valida status LIQUIDATED
        ↓
Sistema localiza cobrança pelo txId
        ↓
Sistema confere valor
        ↓
Sistema marca depósito como pago
        ↓
Sistema calcula taxa
        ↓
Sistema libera saldo líquido para o usuário
```

---

# 41. Exemplo de cálculo de saldo com taxa

Exemplo:

```txt
Valor pago: R$ 100,00
Taxa do gateway: 5%
Valor líquido: R$ 95,00
```

Em centavos:

```js
const valorPagoCentavos = 10000;
const taxaPercentual = 5;

const taxaCentavos = Math.round(valorPagoCentavos * (taxaPercentual / 100));
const valorLiquidoCentavos = valorPagoCentavos - taxaCentavos;

console.log(taxaCentavos); // 500
console.log(valorLiquidoCentavos); // 9500
```

---

# 42. Segurança no webhook

Boas práticas:

```txt
[ ] Usar HTTPS
[ ] Criar URL difícil de adivinhar
[ ] Validar payload recebido
[ ] Salvar webhook bruto
[ ] Processar com idempotência
[ ] Não liberar saldo duas vezes
[ ] Comparar valor pago com valor esperado
[ ] Verificar se txId existe no banco
[ ] Retornar HTTP 200 quando recebido corretamente
[ ] Usar assinatura/token secreto se a API oferecer
```

Exemplo de URL mais difícil de adivinhar:

```txt
https://seudominio.com/webhooks/onlyup/pix/segredo-interno-a8f3c9e2
```

Se a OnlyUp/PixUp oferecer assinatura de webhook, header secreto ou token de validação, use isso também.

---

# 43. Segurança com credenciais e certificados

Nunca coloque diretamente no código:

```txt
client_id
client_secret
senha do certificado
conteúdo do .key
conteúdo do .pfx
```

Use variáveis de ambiente.

Errado:

```js
const CLIENT_SECRET = 'segredo_real_aqui';
```

Correto:

```js
const CLIENT_SECRET = process.env.ONLYUP_CLIENT_SECRET;
```

Errado:

```js
passphrase: 'senha_real_aqui'
```

Correto:

```js
passphrase: process.env.ONLYUP_PFX_PASSPHRASE
```

---

# 44. Checklist final para gerar Pix

Antes de rodar, confirme:

```txt
[ ] Tenho client_id
[ ] Tenho client_secret
[ ] Tenho certificado Cash-in correto
[ ] Tenho senha do certificado Cash-in
[ ] Tenho chave Pix cadastrada/liberada
[ ] O arquivo .pfx está no caminho correto
[ ] O .env está preenchido
[ ] A chamada /oauth/token funciona
[ ] O access_token é retornado
[ ] A chamada /cob envia Bearer Token
[ ] O payload tem calendario, valor, chave e solicitacaoPagador
[ ] A cobrança é salva no banco com txId
[ ] O webhook está configurado
[ ] O webhook identifica pagamento por data.txId
[ ] O webhook valida status LIQUIDATED
[ ] O sistema confere valor antes de liberar saldo
```

---

# 45. Checklist final para webhook

Antes de colocar em produção:

```txt
[ ] Endpoint webhook está publicado em HTTPS
[ ] URL foi cadastrada na OnlyUp/PixUp
[ ] Sistema salva txId ao criar cobrança
[ ] Sistema busca cobrança pelo txId do webhook
[ ] Sistema valida status LIQUIDATED
[ ] Sistema valida valor pago
[ ] Sistema impede processamento duplicado
[ ] Sistema salva endToEndId
[ ] Sistema salva providerTransactionId
[ ] Sistema salva raw_webhook_response
[ ] Sistema retorna HTTP 200 ao receber corretamente
```

---

# 46. Resumo final

Para gerar Pix:

```txt
1. Usar certificado mTLS
2. Gerar access_token em /oauth/token
3. Criar cobrança em /cob
4. Salvar txId
```

Para identificar pagamento:

```txt
1. Receber webhook
2. Verificar data.status === LIQUIDATED
3. Pegar data.txId
4. Buscar cobrança no banco
5. Conferir valor
6. Marcar como paga
7. Salvar endToEndId
8. Liberar saldo/pedido
```

Campos mais importantes do webhook:

```txt
data.status → indica se foi pago
data.txId → identifica a cobrança
data.payment.amount → valor pago
data.endToEndId → identificador Pix
data.id → ID interno da transação no provedor
data.createdAt → data/hora do pagamento
```

Conclusão:

```txt
A criação do Pix depende de certificado mTLS + OAuth2.
A confirmação do pagamento depende do webhook.
O identificador principal para conciliação é o txId.
O status principal para pagamento aprovado é LIQUIDATED.
```
