# LaranjaPay — Especificação Técnica do recurso “Chave Pix Temporária”

> Documento de arquitetura e implementação para execução por agente de desenvolvimento.

| Campo | Valor |
|---|---|
| Produto | LaranjaPay |
| Recurso | Chave Pix Temporária |
| Provedor primário | Asaas API v3 |
| Modalidade | Chave Pix aleatória real — EVP registrada no DICT |
| Duração inicial da sessão | 20 minutos |
| Status do documento | Proposta técnica para implementação e validação |
| Última revisão | 10 de julho de 2026 |

---

## 1. Resumo executivo

O recurso **Chave Pix Temporária** permitirá que um usuário da LaranjaPay solicite uma chave Pix aleatória real, válida por uma janela operacional de 20 minutos. Durante essa janela, todo Pix liquidado na chave deverá ser identificado pelo sistema, conciliado e creditado na carteira interna do usuário ao qual a chave foi vinculada.

A chave será uma **EVP real**, criada no Asaas e registrada no Diretório de Identificadores de Contas Transacionais — DICT. Não se trata de QR Code, Pix Copia e Cola ou identificador visual disfarçado de chave.

O dinheiro continuará sendo liquidado na conta Asaas da LaranjaPay. A associação entre a chave e o usuário será mantida pelo ledger e pelo banco de dados da LaranjaPay. Portanto, sem subcontas, a chave e o comprovante de pagamento continuarão vinculados à titularidade da conta Asaas da LaranjaPay, e não ao nome individual do usuário interno.

O fluxo principal será:

1. A LaranjaPay mantém um pequeno pool de chaves EVP previamente criadas e ativas.
2. O usuário solicita uma chave temporária.
3. Uma chave disponível é vinculada exclusivamente ao usuário e à sessão por 20 minutos.
4. O pagador envia um Pix diretamente para a EVP.
5. O Asaas registra o crédito, cria uma cobrança interna e envia eventos ao webhook global da conta.
6. A LaranjaPay consulta a transação Pix, identifica a `addressKey`, localiza o usuário vinculado e credita o saldo com idempotência.
7. Ao fim da sessão, a chave é removida no Asaas e permanentemente aposentada no banco da LaranjaPay.
8. A mesma EVP nunca é entregue a outro usuário.

### Decisões essenciais

- Utilizar uma chave EVP real por sessão.
- Nunca reutilizar ou reassociar uma EVP.
- Utilizar um webhook global do Asaas, e não um webhook por chave.
- Identificar a chave recebedora consultando a transação indicada em `payment.pixTransaction`.
- Manter o histórico da chave mesmo após a exclusão no Asaas.
- Creditar saldo apenas em evento liquidado, nunca em `PAYMENT_CREATED`.
- Garantir idempotência pelo `endToEndIdentifier`, pelo ID da transação e pelo ID do evento.
- Tratar criação e exclusão como operações assíncronas.
- Respeitar o limite de 20 chaves ativas em conta PJ e o intervalo mínimo documentado entre criações.

---

## 2. Objetivo do produto

O objetivo é disponibilizar ao usuário da LaranjaPay uma forma simples de receber um ou mais Pix em uma chave descartável, sem expor permanentemente uma chave pessoal e sem exigir a criação de uma subconta para cada usuário.

### Experiência esperada

1. O usuário acessa sua carteira LaranjaPay.
2. Seleciona **Gerar chave temporária**.
3. Recebe uma EVP no formato UUID e um contador regressivo de 20 minutos.
4. Pode copiar e compartilhar a chave.
5. Cada Pix liquidado na chave aparece no extrato da carteira.
6. Ao fim do período, a sessão é encerrada e a chave é excluída.
7. Para uma nova sessão, uma nova EVP é fornecida.

### Fora do escopo inicial

- Chave no nome do usuário final.
- Conta bancária individual para cada usuário.
- Portabilidade da chave.
- Reivindicação de posse de chave.
- Chaves CPF, CNPJ, telefone ou e-mail.
- Reutilização de EVP entre usuários.
- Garantia de escala superior aos limites operacionais do DICT/Asaas.

---

## 3. Premissas e restrições do provedor

### 3.1. Criação de chave

Pela API do Asaas, a criação é feita por:

```http
POST /v3/pix/addressKeys
Content-Type: application/json
access_token: ${ASAAS_API_KEY}
```

```json
{
  "type": "EVP"
}
```

Resposta esperada:

```json
{
  "id": "a33047b1-fb19-4b68-9373-a7ba8a8162aa",
  "key": "b6295ee1-f054-47d1-9e90-ee57b74f60d9",
  "type": "EVP",
  "status": "ACTIVE",
  "dateCreated": "2026-07-10 18:00:00",
  "canBeDeleted": true,
  "cannotBeDeletedReason": null
}
```

Possíveis estados documentados:

- `AWAITING_ACTIVATION`
- `ACTIVE`
- `AWAITING_DELETION`
- `AWAITING_ACCOUNT_DELETION`
- `DELETED`
- `ERROR`

A chave só pode ser entregue ao usuário quando o provedor confirmar `ACTIVE`.

### 3.2. Limite de chaves

- Conta pessoa jurídica: até 20 chaves Pix ativas.
- Conta pessoa física: até 5 chaves Pix ativas.
- O projeto pressupõe uma conta PJ.
- A documentação do Asaas orienta aguardar um minuto entre criações de chave.
- O Asaas não publica garantia de volume ilimitado de ciclos de criação e exclusão.

Consequência: o recurso deve possuir controle de capacidade, fila de criação e proteção contra exaustão do pool.

### 3.3. Exclusão

```http
DELETE /v3/pix/addressKeys/{providerKeyId}
access_token: ${ASAAS_API_KEY}
```

A exclusão não deve ser considerada concluída apenas porque o `DELETE` foi aceito. O sistema deverá consultar a chave até receber `DELETED`.

```http
GET /v3/pix/addressKeys/{providerKeyId}
access_token: ${ASAAS_API_KEY}
```

### 3.4. Recebimento direto por chave

Quando um Pix é enviado diretamente para uma chave da conta:

1. O banco pagador consulta a chave no DICT.
2. O DICT retorna os dados da conta/titularidade vinculada à EVP.
3. O Pix é liquidado na conta Asaas da LaranjaPay.
4. O Asaas cria automaticamente um cliente e uma cobrança interna para registrar a entrada.
5. O webhook de cobranças envia `PAYMENT_CREATED` e, após liquidação/disponibilidade, `PAYMENT_RECEIVED`.

O crédito na carteira deve ocorrer somente em `PAYMENT_RECEIVED`.

### 3.5. Webhook no Asaas

No Asaas, o webhook é configurado no nível da conta. Ele não é criado nem vinculado individualmente a cada EVP.

Um único endpoint receberá eventos de todas as chaves e demais cobranças da conta. A identificação da chave ocorrerá através da transação Pix.

```http
POST /v3/webhooks
Content-Type: application/json
access_token: ${ASAAS_API_KEY}
```

```json
{
  "name": "Pix temporário LaranjaPay",
  "url": "https://api.laranjapay.com/webhooks/asaas/payments",
  "email": "webhooks@laranjapay.com",
  "enabled": true,
  "interrupted": false,
  "apiVersion": 3,
  "authToken": "TOKEN_ALEATORIO_FORTE_COM_32_OU_MAIS_CARACTERES",
  "sendType": "SEQUENTIALLY",
  "events": [
    "PAYMENT_CREATED",
    "PAYMENT_RECEIVED",
    "PAYMENT_REFUNDED"
  ]
}
```

O `authToken` será enviado pelo Asaas no header:

```text
asaas-access-token
```

---

## 4. Arquitetura proposta

```mermaid
flowchart TD
    U["Usuário LaranjaPay"] --> API["API de Chave Temporária"]
    API --> DB["Banco transacional"]
    API --> POOL["Gerenciador do pool EVP"]
    POOL --> ASAAS["Asaas API / DICT"]
    ASAAS --> WH["Webhook global Asaas"]
    WH --> QUEUE["Fila de eventos"]
    QUEUE --> WORKER["Worker de conciliação"]
    WORKER --> LEDGER["Ledger da carteira"]
    WORKER --> DB
```

### Componentes

#### API de Chave Temporária

Responsável por:

- autenticar o usuário;
- verificar elegibilidade;
- impedir múltiplas sessões ativas por usuário;
- reservar uma EVP disponível;
- retornar a chave e o tempo de expiração;
- permitir encerramento antecipado;
- expor o status da sessão.

#### Gerenciador do pool EVP

Responsável por:

- criar chaves respeitando o rate limit;
- acompanhar ativação;
- manter estoque mínimo de chaves `AVAILABLE`;
- excluir chaves expiradas;
- acompanhar conclusão da exclusão;
- repor o pool com EVPs novas;
- nunca reutilizar uma chave aposentada.

#### Webhook ingress

Responsável por:

- validar o header `asaas-access-token`;
- validar o formato mínimo do evento;
- persistir o evento de forma idempotente;
- responder HTTP 200 rapidamente;
- publicar o evento para processamento assíncrono.

#### Worker de conciliação

Responsável por:

- tratar `PAYMENT_RECEIVED`;
- obter `payment.pixTransaction`;
- consultar a transação Pix;
- verificar `type=CREDIT` e `originType=ADDRESS_KEY`;
- identificar `addressKey`;
- localizar a sessão histórica;
- calcular bruto, tarifa e líquido;
- creditar o ledger de forma atômica e idempotente;
- sinalizar pagamentos órfãos ou inconsistentes.

#### Scheduler de expiração

Responsável por:

- localizar sessões vencidas;
- bloquear novos usos internos;
- solicitar exclusão no Asaas;
- consultar o status até `DELETED`;
- aposentar definitivamente a EVP;
- criar uma chave substituta para o pool.

#### Reconciliador

Responsável por comparar periodicamente:

- transações Pix de crédito no Asaas;
- webhooks persistidos;
- recebimentos registrados;
- lançamentos no ledger;
- estado das chaves no Asaas e na LaranjaPay.

---

## 5. Modelo de estados

### 5.1. Estado da chave

```mermaid
stateDiagram-v2
    [*] --> CREATING
    CREATING --> ACTIVATING
    ACTIVATING --> AVAILABLE: Asaas ACTIVE
    AVAILABLE --> ASSIGNED: Reserva atômica
    ASSIGNED --> EXPIRING: Tempo encerrado
    EXPIRING --> DELETION_REQUESTED
    DELETION_REQUESTED --> DELETED: Asaas DELETED
    DELETED --> RETIRED
    CREATING --> ERROR
    ACTIVATING --> ERROR
    DELETION_REQUESTED --> ERROR
```

Estados internos recomendados:

| Estado | Significado |
|---|---|
| `CREATING` | Solicitação de criação iniciada |
| `ACTIVATING` | Chave criada, aguardando `ACTIVE` |
| `AVAILABLE` | Ativa e disponível no pool, nunca exposta |
| `ASSIGNED` | Vinculada exclusivamente a um usuário/sessão |
| `EXPIRING` | Janela encerrada; iniciando revogação |
| `DELETION_REQUESTED` | Exclusão enviada ao Asaas |
| `DELETED` | Asaas confirmou remoção |
| `RETIRED` | Registro histórico permanente, nunca reutilizável |
| `ERROR` | Requer nova tentativa ou intervenção |

### 5.2. Estado da sessão

| Estado | Significado |
|---|---|
| `ACTIVE` | Chave entregue e relógio em andamento |
| `CLOSING` | Expiração ou cancelamento iniciado |
| `CLOSED` | Sessão encerrada; chave em exclusão ou excluída |
| `FAILED` | Não foi possível disponibilizar a chave |

### Regra fundamental

Uma chave que atingiu `ASSIGNED` jamais poderá voltar para `AVAILABLE`. Após uma atribuição, seu único caminho válido é a exclusão e aposentadoria.

---

## 6. Modelo de dados

Os exemplos abaixo usam PostgreSQL. Adapte os tipos ao ORM existente sem remover as restrições de integridade.

### 6.1. Chaves temporárias

```sql
CREATE TYPE temporary_pix_key_status AS ENUM (
  'CREATING',
  'ACTIVATING',
  'AVAILABLE',
  'ASSIGNED',
  'EXPIRING',
  'DELETION_REQUESTED',
  'DELETED',
  'RETIRED',
  'ERROR'
);

CREATE TABLE temporary_pix_keys (
  id UUID PRIMARY KEY,
  provider VARCHAR(30) NOT NULL DEFAULT 'ASAAS',
  provider_key_id VARCHAR(100) UNIQUE,
  pix_key VARCHAR(100) UNIQUE,
  key_type VARCHAR(20) NOT NULL DEFAULT 'EVP',
  status temporary_pix_key_status NOT NULL,

  assigned_user_id UUID NULL,
  assigned_session_id UUID NULL,

  provider_status VARCHAR(50),
  can_be_deleted BOOLEAN,
  cannot_be_deleted_reason TEXT,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  activated_at TIMESTAMPTZ,
  assigned_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  deletion_requested_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  retired_at TIMESTAMPTZ,

  create_attempts INTEGER NOT NULL DEFAULT 0,
  delete_attempts INTEGER NOT NULL DEFAULT 0,
  last_error_code VARCHAR(100),
  last_error_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,

  CONSTRAINT assigned_fields_consistent CHECK (
    (status IN ('ASSIGNED', 'EXPIRING', 'DELETION_REQUESTED', 'DELETED', 'RETIRED'))
    OR (assigned_user_id IS NULL AND assigned_session_id IS NULL)
  )
);

CREATE INDEX idx_temp_keys_available
  ON temporary_pix_keys (status, activated_at)
  WHERE status = 'AVAILABLE';

CREATE INDEX idx_temp_keys_expiration
  ON temporary_pix_keys (expires_at)
  WHERE status = 'ASSIGNED';

CREATE INDEX idx_temp_keys_user
  ON temporary_pix_keys (assigned_user_id, status);
```

Não apagar registros dessa tabela. Dados pessoais e retenção deverão seguir a política LGPD, mas o vínculo transacional mínimo precisa permanecer para conciliação e auditoria.

### 6.2. Sessões

```sql
CREATE TYPE temporary_pix_session_status AS ENUM (
  'ACTIVE',
  'CLOSING',
  'CLOSED',
  'FAILED'
);

CREATE TABLE temporary_pix_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  temporary_pix_key_id UUID NOT NULL UNIQUE
    REFERENCES temporary_pix_keys(id),
  status temporary_pix_session_status NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  closed_at TIMESTAMPTZ,
  close_reason VARCHAR(50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE UNIQUE INDEX uniq_active_temp_pix_session_per_user
  ON temporary_pix_sessions (user_id)
  WHERE status IN ('ACTIVE', 'CLOSING');
```

### 6.3. Eventos de webhook

```sql
CREATE TYPE webhook_processing_status AS ENUM (
  'PENDING',
  'PROCESSING',
  'PROCESSED',
  'RETRY',
  'FAILED',
  'IGNORED'
);

CREATE TABLE asaas_webhook_events (
  id UUID PRIMARY KEY,
  asaas_event_id VARCHAR(150) NOT NULL UNIQUE,
  event_type VARCHAR(100) NOT NULL,
  payment_id VARCHAR(100),
  payload JSONB NOT NULL,
  status webhook_processing_status NOT NULL DEFAULT 'PENDING',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  last_error TEXT
);
```

### 6.4. Recebimentos Pix

```sql
CREATE TABLE pix_receipts (
  id UUID PRIMARY KEY,
  provider VARCHAR(30) NOT NULL DEFAULT 'ASAAS',
  provider_payment_id VARCHAR(100),
  provider_transaction_id VARCHAR(100) NOT NULL UNIQUE,
  end_to_end_id VARCHAR(100) NOT NULL UNIQUE,

  temporary_pix_key_id UUID
    REFERENCES temporary_pix_keys(id),
  temporary_pix_session_id UUID
    REFERENCES temporary_pix_sessions(id),
  user_id UUID,

  address_key VARCHAR(100) NOT NULL,
  origin_type VARCHAR(50) NOT NULL,
  transaction_type VARCHAR(30) NOT NULL,
  provider_status VARCHAR(50) NOT NULL,

  gross_amount NUMERIC(18,2) NOT NULL,
  provider_fee NUMERIC(18,2) NOT NULL DEFAULT 0,
  net_amount NUMERIC(18,2) NOT NULL,
  effective_at TIMESTAMPTZ,

  classification VARCHAR(50) NOT NULL,
  credited_at TIMESTAMPTZ,
  refunded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  raw_transaction JSONB NOT NULL
);

CREATE INDEX idx_pix_receipts_user
  ON pix_receipts (user_id, created_at DESC);

CREATE INDEX idx_pix_receipts_key
  ON pix_receipts (address_key, created_at DESC);
```

`classification` pode usar:

- `VALID_IN_WINDOW`
- `VALID_DURING_DELETION_GRACE`
- `LATE_AFTER_EXPIRATION`
- `ORPHAN_KEY`
- `DUPLICATE`
- `REFUNDED`
- `MANUAL_REVIEW`

### 6.5. Ledger

O saldo do usuário não deve ser atualizado diretamente. Toda alteração deve gerar lançamento contábil imutável.

```sql
CREATE TABLE wallet_ledger_entries (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL,
  wallet_id UUID NOT NULL,
  entry_type VARCHAR(50) NOT NULL,
  direction VARCHAR(10) NOT NULL,
  amount NUMERIC(18,2) NOT NULL,
  reference_type VARCHAR(50) NOT NULL,
  reference_id UUID NOT NULL,
  idempotency_key VARCHAR(200) NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);
```

Exemplo de lançamentos:

1. Crédito bruto do Pix.
2. Débito da tarifa do provedor, se a política comercial repassar a tarifa ao usuário.
3. Crédito líquido disponível.

Alternativamente, registrar apenas o líquido no saldo e manter bruto/tarifa no recebimento, desde que o extrato preserve transparência e reconciliação.

---

## 7. Fluxo de criação e alocação

### 7.1. Preparação do pool

O pool evita que o usuário aguarde a criação no DICT.

Configuração inicial sugerida:

```env
TEMP_PIX_KEY_TTL_SECONDS=1200
TEMP_PIX_KEY_POOL_TARGET=10
TEMP_PIX_KEY_POOL_MAX=20
TEMP_PIX_KEY_CREATE_INTERVAL_SECONDS=65
TEMP_PIX_KEY_ACTIVATION_TIMEOUT_SECONDS=180
```

O intervalo de 65 segundos adiciona margem sobre o mínimo documentado de um minuto.

### 7.2. Worker de criação

Pseudocódigo:

```ts
async function replenishTemporaryPixKeyPool() {
  const capacity = await countNonDeletedProviderKeys();
  const available = await countKeysByStatus('AVAILABLE');

  if (capacity >= config.poolMax) return;
  if (available >= config.poolTarget) return;

  await distributedLock('asaas:evp:create', async () => {
    await enforceMinimumCreateInterval();

    const localKey = await createLocalKey({ status: 'CREATING' });

    try {
      const providerKey = await asaas.createPixAddressKey({ type: 'EVP' });

      await updateLocalKey(localKey.id, {
        providerKeyId: providerKey.id,
        pixKey: providerKey.key,
        providerStatus: providerKey.status,
        status: providerKey.status === 'ACTIVE'
          ? 'AVAILABLE'
          : 'ACTIVATING'
      });
    } catch (error) {
      await markKeyCreationError(localKey.id, error);
      throw error;
    }
  });
}
```

### 7.3. Reserva atômica

Ao receber uma solicitação:

1. Verificar autenticação e status da conta LaranjaPay.
2. Aplicar rate limit por usuário, IP e dispositivo.
3. Verificar se o usuário já possui sessão `ACTIVE` ou `CLOSING`.
4. Iniciar transação no banco.
5. Buscar uma chave `AVAILABLE` com bloqueio pessimista.
6. Criar a sessão.
7. Atualizar a chave para `ASSIGNED`.
8. Commit.
9. Retornar EVP e expiração.

SQL de referência:

```sql
BEGIN;

SELECT id
FROM temporary_pix_keys
WHERE status = 'AVAILABLE'
ORDER BY activated_at ASC
FOR UPDATE SKIP LOCKED
LIMIT 1;

-- Criar sessão e atualizar chave dentro da mesma transação.

COMMIT;
```

Se não houver chave disponível, retornar erro controlado, sem criar sessão parcial:

```json
{
  "code": "TEMP_PIX_KEY_CAPACITY_UNAVAILABLE",
  "message": "Nenhuma chave temporária está disponível no momento.",
  "retryAfterSeconds": 60
}
```

### 7.4. Endpoint LaranjaPay

```http
POST /v1/wallet/temporary-pix-keys
Authorization: Bearer ${USER_TOKEN}
Idempotency-Key: ${UUID}
```

Resposta:

```json
{
  "id": "tmp_pix_session_456",
  "type": "EVP",
  "key": "b6295ee1-f054-47d1-9e90-ee57b74f60d9",
  "status": "ACTIVE",
  "createdAt": "2026-07-10T18:00:00-03:00",
  "expiresAt": "2026-07-10T18:20:00-03:00",
  "expiresInSeconds": 1200,
  "receiverDisplayName": "LARANJAPAY ...",
  "instructions": "Todo Pix liquidado nesta chave durante sua disponibilidade será conciliado em sua carteira."
}
```

### 7.5. Consultar sessão

```http
GET /v1/wallet/temporary-pix-keys/current
Authorization: Bearer ${USER_TOKEN}
```

### 7.6. Encerramento antecipado

```http
DELETE /v1/wallet/temporary-pix-keys/{sessionId}
Authorization: Bearer ${USER_TOKEN}
```

O endpoint apenas inicia o encerramento. A resposta deve ser `202 Accepted` enquanto a exclusão no provedor estiver em andamento.

---

## 8. Fluxo de pagamento e webhook

```mermaid
sequenceDiagram
    participant P as Pagador
    participant D as DICT/Asaas
    participant W as Webhook LaranjaPay
    participant Q as Fila
    participant C as Worker
    participant L as Ledger

    P->>D: Pix para a EVP
    D->>D: Liquida e cria Payment
    D->>W: PAYMENT_RECEIVED
    W->>W: Valida token e persiste evento
    W-->>D: HTTP 200
    W->>Q: Publica evento
    Q->>C: Processa
    C->>D: Consulta pixTransaction
    D-->>C: addressKey + E2E + valor + tarifa
    C->>C: Localiza chave e sessão histórica
    C->>L: Crédito idempotente
```

### 8.1. Recepção do evento

Exemplo simplificado:

```json
{
  "id": "evt_05b708f961d739ea7eba7e4db318f621",
  "event": "PAYMENT_RECEIVED",
  "dateCreated": "2026-07-10 18:05:03",
  "payment": {
    "id": "pay_080225913252",
    "billingType": "PIX",
    "status": "RECEIVED",
    "value": 50.00,
    "netValue": 48.01,
    "pixTransaction": "35363f6e-93e2-11ec-b9d9-96f4053b1bd4"
  }
}
```

### 8.2. Handler HTTP

```ts
async function asaasWebhookHandler(req, res) {
  const receivedToken = req.headers['asaas-access-token'];

  if (!constantTimeEquals(receivedToken, config.webhookToken)) {
    return res.status(401).json({ received: false });
  }

  const event = validateAsaasWebhookSchema(req.body);

  try {
    await webhookEventRepository.insert({
      asaasEventId: event.id,
      eventType: event.event,
      paymentId: event.payment?.id,
      payload: event,
      status: 'PENDING'
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
  }

  res.status(200).json({ received: true });

  await queue.publish('asaas.webhooks', { eventId: event.id });
}
```

Em produção, prefira publicar via padrão outbox transacional, evitando a situação em que o evento foi persistido, a resposta 200 foi enviada, mas a publicação na fila falhou.

### 8.3. Consulta da transação

```http
GET /v3/pix/transactions/{pixTransactionId}
access_token: ${ASAAS_API_KEY}
```

Resposta relevante:

```json
{
  "id": "35363f6e-93e2-11ec-b9d9-96f4053b1bd4",
  "endToEndIdentifier": "E00416968202607101830q5bk0brYk2C",
  "value": 50.00,
  "effectiveDate": "2026-07-10 18:05:02",
  "status": "DONE",
  "type": "CREDIT",
  "originType": "ADDRESS_KEY",
  "payment": "pay_080225913252",
  "chargedFeeValue": 1.99,
  "addressKey": "b6295ee1-f054-47d1-9e90-ee57b74f60d9",
  "addressKeyType": "EVP"
}
```

### 8.4. Regras de validação

Processar como depósito de chave temporária somente se:

- evento for `PAYMENT_RECEIVED`;
- `payment.billingType` for `PIX`;
- a transação existir;
- `transaction.status` for `DONE`;
- `transaction.type` for `CREDIT`;
- `transaction.originType` for `ADDRESS_KEY`;
- `transaction.addressKey` existir no histórico de chaves temporárias;
- `endToEndIdentifier` ainda não tiver sido processado.

### 8.5. Worker de crédito

```ts
async function processPaymentReceived(eventId: string) {
  const event = await webhookEventRepository.lockForProcessing(eventId);
  if (!event || event.status === 'PROCESSED') return;

  const payment = event.payload.payment;
  if (!payment || payment.billingType !== 'PIX') {
    return markIgnored(event, 'NOT_PIX_PAYMENT');
  }

  const pixTransactionId = payment.pixTransaction
    ?? (await asaas.getPayment(payment.id)).pixTransaction;

  if (!pixTransactionId) {
    return scheduleRetry(event, 'PIX_TRANSACTION_NOT_AVAILABLE_YET');
  }

  const transaction = await asaas.getPixTransaction(pixTransactionId);

  if (
    transaction.type !== 'CREDIT' ||
    transaction.originType !== 'ADDRESS_KEY' ||
    transaction.status !== 'DONE'
  ) {
    return markIgnored(event, 'NOT_TEMPORARY_KEY_CREDIT');
  }

  const key = await temporaryPixKeyRepository.findHistoricalByPixKey(
    transaction.addressKey
  );

  if (!key) {
    await createOrphanReceipt(transaction, payment);
    return alertOperations('PIX_RECEIVED_FOR_UNKNOWN_KEY', transaction);
  }

  const classification = classifyByEffectiveDate(
    transaction.effectiveDate,
    key.expiresAt,
    key.deletedAt
  );

  await database.transaction(async (tx) => {
    const receipt = await pixReceiptRepository.insertIfAbsent(tx, {
      providerTransactionId: transaction.id,
      endToEndId: transaction.endToEndIdentifier,
      temporaryPixKeyId: key.id,
      temporaryPixSessionId: key.assignedSessionId,
      userId: key.assignedUserId,
      addressKey: transaction.addressKey,
      grossAmount: transaction.value,
      providerFee: transaction.chargedFeeValue ?? 0,
      netAmount: payment.netValue
        ?? transaction.value - (transaction.chargedFeeValue ?? 0),
      effectiveAt: transaction.effectiveDate,
      classification,
      rawTransaction: transaction
    });

    if (!receipt.wasInserted) return;

    if (shouldCredit(classification)) {
      await walletLedger.credit(tx, {
        userId: key.assignedUserId,
        amount: receipt.netAmount,
        idempotencyKey: `pix:${transaction.endToEndIdentifier}`,
        referenceType: 'PIX_RECEIPT',
        referenceId: receipt.id
      });
    } else {
      await manualReviewQueue.publish(tx, { receiptId: receipt.id });
    }
  });

  await markProcessed(event);
}
```

### 8.6. Idempotência

Utilizar três camadas:

1. `asaas_event_id` único em `asaas_webhook_events`.
2. `provider_transaction_id` e `end_to_end_id` únicos em `pix_receipts`.
3. `idempotency_key` única no ledger.

Mesmo que o mesmo evento seja recebido diversas vezes, o saldo só pode ser alterado uma vez.

---

## 9. Expiração e exclusão

### 9.1. Expiração lógica

Ao atingir `expires_at`:

1. Alterar sessão de `ACTIVE` para `CLOSING`.
2. Alterar chave de `ASSIGNED` para `EXPIRING`.
3. Impedir que a interface continue apresentando a chave como disponível.
4. Solicitar exclusão ao Asaas.
5. Alterar para `DELETION_REQUESTED`.
6. Consultar até `DELETED`.
7. Marcar sessão como `CLOSED`.
8. Marcar chave como `RETIRED` após registrar `deleted_at`.

### 9.2. Worker de exclusão

```ts
async function expireTemporaryPixSessions() {
  const expired = await sessionRepository.findExpiredActiveSessions();

  for (const session of expired) {
    await distributedLock(`temp-pix-session:${session.id}`, async () => {
      await markSessionClosing(session.id, 'TTL_EXPIRED');
      await markKeyExpiring(session.temporaryPixKeyId);
      await requestProviderKeyDeletion(session.temporaryPixKeyId);
    });
  }
}
```

```ts
async function requestProviderKeyDeletion(keyId: string) {
  const key = await keyRepository.get(keyId);

  if (!key.canBeDeleted) {
    return scheduleDeletionRetry(
      key,
      key.cannotBeDeletedReason ?? 'PROVIDER_TEMPORARILY_DENIED'
    );
  }

  const response = await asaas.deletePixAddressKey(key.providerKeyId);

  await keyRepository.update(key.id, {
    status: response.status === 'DELETED'
      ? 'DELETED'
      : 'DELETION_REQUESTED',
    providerStatus: response.status,
    deletionRequestedAt: new Date()
  });
}
```

### 9.3. Política para Pix tardio

Uma chave não possui expiração nativa. A janela de 20 minutos é controlada pela LaranjaPay, e a remoção no DICT pode levar algum tempo.

Política recomendada:

- Pix com `effectiveDate <= expires_at`: creditar normalmente.
- Pix com `effectiveDate > expires_at`, mas recebido antes de o Asaas confirmar `DELETED`: creditar ao usuário original e classificar como `VALID_DURING_DELETION_GRACE`.
- Nunca atribuir o pagamento a outro usuário.
- Se o produto exigir limite rígido, substituir o crédito tardio por devolução automática ou análise manual.

A política recomendada evita retenção indevida de um Pix que foi validamente liquidado enquanto a chave ainda estava ativa no DICT.

### 9.4. Proibição de reutilização

Uma EVP exposta a um usuário nunca volta ao pool. Mesmo que a sessão tenha recebido zero pagamentos, a chave deve ser excluída e aposentada.

Motivo: qualquer pessoa que tenha copiado a chave pode tentar enviar um novo Pix posteriormente. Reatribuir a mesma chave criaria risco de crédito na carteira errada.

---

## 10. Capacidade, concorrência e rate limits

### Capacidade teórica

Com 20 chaves ativas e TTL de 20 minutos:

- máximo de 20 sessões simultâneas;
- aproximadamente 60 sessões por hora no cenário ideal;
- criação limitada a cerca de uma nova EVP por minuto;
- capacidade real inferior durante falhas, exclusões lentas ou análise de risco.

### Pool aquecido

O sistema pode manter, por exemplo, 10 chaves `AVAILABLE` e criar reposições gradualmente.

Entretanto, como cada chave disponível conta no limite de 20, o pool reduz a quantidade máxima de sessões simultâneas caso seja dimensionado de forma excessiva.

Estratégia sugerida:

- pool inicial: 5;
- pool alvo ajustável: 5 a 10;
- limite absoluto: 20 chaves não excluídas no provedor;
- nunca iniciar criação se `ACTIVE + AWAITING_ACTIVATION + AWAITING_DELETION >= 20`;
- ajustar o alvo por métricas reais de procura e tempo de reposição.

### Controle de concorrência

- lock distribuído para criação de EVP;
- lock por chave para alocação;
- `SELECT ... FOR UPDATE SKIP LOCKED` para reserva;
- lock por sessão para encerramento;
- unicidade de sessão ativa por usuário;
- Idempotency-Key no endpoint de criação da sessão.

### Proteção contra abuso

- uma sessão ativa por usuário;
- cooldown entre solicitações;
- limite diário por usuário;
- exigir conta LaranjaPay verificada;
- bloqueio por risco, dispositivo e IP;
- mínimo e máximo de depósito configuráveis;
- impedir geração em massa por contas recém-criadas;
- reservar capacidade para operações administrativas e testes.

---

## 11. Falhas e estratégias de recuperação

| Falha | Tratamento |
|---|---|
| Timeout ao criar EVP | Não repetir imediatamente sem consultar/listar chaves; evitar duplicação |
| Chave em `AWAITING_ACTIVATION` | Não entregar; consultar com backoff até `ACTIVE` ou timeout |
| Limite de 20 atingido | Pausar criação, reconciliar estados e retornar indisponibilidade controlada |
| Rate limit do Asaas | Respeitar `Retry-After` quando disponível e aplicar backoff com jitter |
| Exclusão recusada | Persistir motivo, tentar novamente e alertar após limite de tentativas |
| Exclusão em andamento | Manter vínculo com usuário original até `DELETED` |
| Webhook duplicado | Índices únicos e idempotência |
| Webhook fora de ordem | Estado derivado da consulta ao Asaas, não somente do evento |
| Webhook sem `pixTransaction` | Consultar o Payment e repetir com backoff |
| Transação ainda não consultável | Retry exponencial; consistência eventual |
| `addressKey` desconhecida | Registrar recebimento órfão e acionar operação manual |
| Crédito duplicado no ledger | Constraint única por E2E |
| Falha após persistir webhook e antes da fila | Outbox transacional |
| Fila do Asaas pausada | Alertar, corrigir endpoint e reativar; reconciliar período |
| Serviço LaranjaPay indisponível | Webhook persiste rapidamente e reconciliador recupera lacunas |
| Pix após a expiração lógica | Crédito ao usuário original durante grace ou devolução, conforme política |

### Backoff recomendado

```text
5s → 15s → 30s → 60s → 2m → 5m → 15m
```

Sempre adicionar jitter e limitar tentativas automáticas antes de encaminhar para uma dead-letter queue.

---

## 12. Reconciliação financeira

Webhooks não devem ser a única fonte de verdade. Implementar job periódico para consultar transações Pix e comparar com `pix_receipts`.

Objetivos:

- recuperar eventos não entregues;
- detectar pagamentos órfãos;
- confirmar tarifas reais;
- comparar valor bruto, líquido e ledger;
- detectar divergência de status;
- reparar eventos presos em retry;
- confirmar que chaves marcadas como excluídas realmente estão `DELETED`.

Regras:

- nunca creditar apenas com base em payload não confirmado;
- consultar detalhes da transação para conciliação;
- usar `endToEndIdentifier` como identificador financeiro global;
- registrar ajustes manuais com usuário administrador, motivo e timestamp;
- não editar ou apagar lançamentos históricos; usar lançamentos compensatórios.

---

## 13. Segurança

### Credenciais

- manter `ASAAS_API_KEY` somente no backend;
- armazenar em secret manager;
- não registrar em logs;
- rotacionar periodicamente;
- separar credenciais de sandbox e produção;
- aplicar princípio do menor privilégio onde disponível.

### Webhook

- HTTPS obrigatório;
- validar `asaas-access-token` com comparação em tempo constante;
- permitir somente métodos e content types esperados;
- limitar tamanho do body;
- usar allowlist dos IPs oficiais do Asaas como camada adicional;
- persistir antes de responder 200;
- responder rapidamente;
- monitorar falhas consecutivas e fila pausada;
- nunca confiar em valor, status ou usuário enviados pelo frontend.

### Ledger

- transação ACID para recebimento e crédito;
- constraints únicas;
- trilha de auditoria;
- separação entre saldo disponível, pendente e bloqueado;
- suporte a bloqueio por análise, MED, devolução ou ordem judicial;
- nenhuma atualização direta de saldo fora do serviço de ledger.

### Privacidade

- mascarar CPF/CNPJ de pagadores em interfaces e logs;
- limitar acesso operacional;
- definir política de retenção;
- preservar somente dados necessários para obrigação legal, fraude e conciliação;
- adequar tratamento à LGPD.

---

## 14. Compliance e validação comercial

Antes da produção, obter confirmação formal do Asaas sobre:

1. Uso da conta para recebimentos destinados a carteiras internas de múltiplos usuários.
2. Criação e exclusão recorrente de EVPs.
3. Limite operacional diário/mensal de ciclos de chaves.
4. Tarifas aplicáveis a Pix recebido diretamente por EVP.
5. Política de análise de risco para alto churn no DICT.
6. Possibilidade de devolução automática de pagamentos tardios.
7. Obrigações de KYC, PLD/FT, MED, fraude, saldo de terceiros e comunicação ao usuário.
8. Necessidade de contratação BaaS, subcontas, marketplace ou outro produto específico.

Sem subcontas, todas as EVPs pertencem à conta Asaas da LaranjaPay e todo o saldo é centralizado. A LaranjaPay mantém apenas a segregação contábil interna. Isso deve ser aprovado contratual e regulatoriamente antes da operação pública.

---

## 15. Observabilidade

### Métricas

- `temporary_pix_keys_by_status`
- `temporary_pix_pool_available`
- `temporary_pix_sessions_active`
- `temporary_pix_key_creation_duration_seconds`
- `temporary_pix_key_deletion_duration_seconds`
- `temporary_pix_key_creation_errors_total`
- `temporary_pix_key_deletion_errors_total`
- `asaas_webhook_events_total`
- `asaas_webhook_duplicates_total`
- `asaas_webhook_processing_latency_seconds`
- `pix_receipts_total`
- `pix_receipts_orphan_total`
- `pix_receipts_late_total`
- `wallet_credit_failures_total`
- `reconciliation_divergences_total`

### Alertas

- pool disponível igual a zero;
- mais de 18 chaves não excluídas;
- chave em ativação acima do timeout;
- chave em exclusão por tempo excessivo;
- falhas consecutivas na criação;
- webhook sem eventos durante período incompatível com o volume;
- eventos pendentes acima do SLA;
- recebimento com chave desconhecida;
- divergência entre saldo Asaas e ledger;
- fila do webhook pausada;
- dead-letter queue não vazia.

### Logs estruturados

Incluir:

- correlation ID;
- event ID;
- payment ID;
- transaction ID;
- E2E ID parcialmente mascarado quando necessário;
- session ID;
- user ID interno;
- key ID interno e provider key ID;
- status anterior e novo;
- motivo de falha.

Nunca incluir API key, token de webhook completo ou documentos pessoais não mascarados.

---

## 16. Testes

### Unitários

- máquina de estados da chave;
- cálculo de expiração;
- classificação de Pix tardio;
- idempotência por E2E;
- validação do token do webhook;
- cálculo bruto/tarifa/líquido;
- proibição de retorno de chave atribuída para `AVAILABLE`;
- retry e backoff.

### Integração

- criar EVP no sandbox;
- consultar até `ACTIVE`;
- listar chaves;
- excluir e consultar até `DELETED`;
- configurar webhook;
- simular `PAYMENT_CREATED` e `PAYMENT_RECEIVED`;
- consultar `pixTransaction` e validar `addressKey`;
- persistir e creditar ledger;
- reenviar mesmo evento e confirmar ausência de crédito duplicado.

### Concorrência

- múltiplos usuários solicitando a última chave disponível;
- múltiplos workers processando o mesmo webhook;
- expiração concorrendo com recebimento;
- exclusão manual concorrendo com scheduler;
- job de reconciliação concorrendo com webhook.

### Falhas

- Asaas indisponível na criação;
- timeout depois de o Asaas criar a chave;
- chave presa em ativação;
- exclusão temporariamente proibida;
- webhook duplicado;
- webhook fora de ordem;
- evento sem `pixTransaction`;
- transação consultável somente depois de alguns segundos;
- pagamento após expiração;
- pagamento para chave desconhecida;
- falha no ledger após criação do recebimento;
- fila indisponível depois da persistência.

### Segurança

- token ausente ou inválido;
- replay de webhook;
- payload acima do limite;
- campos adicionais inesperados;
- SQL injection e mass assignment;
- usuário tentando acessar sessão de outro usuário;
- geração abusiva por IP/dispositivo.

---

## 17. Critérios de aceite

O recurso será considerado pronto quando:

- [ ] Usuário elegível consegue solicitar uma chave.
- [ ] A chave retornada é uma EVP real e está `ACTIVE` no Asaas.
- [ ] A chave fica vinculada a exatamente um usuário e uma sessão.
- [ ] O sistema impede mais de uma sessão ativa por usuário.
- [ ] O sistema nunca reassocia uma EVP exposta.
- [ ] O webhook global valida autenticação.
- [ ] `PAYMENT_CREATED` não credita saldo.
- [ ] `PAYMENT_RECEIVED` consulta e valida a transação Pix.
- [ ] A `addressKey` identifica corretamente a sessão.
- [ ] O ledger é creditado exatamente uma vez.
- [ ] O extrato apresenta bruto, tarifa e líquido conforme a regra comercial.
- [ ] A chave desaparece da interface após 20 minutos.
- [ ] A exclusão é solicitada e confirmada no Asaas.
- [ ] Pagamentos tardios seguem a política definida.
- [ ] Chaves excluídas permanecem no histórico como `RETIRED`.
- [ ] O pool respeita o máximo de 20 chaves.
- [ ] A criação respeita o intervalo mínimo.
- [ ] Existe reconciliação independente de webhooks.
- [ ] Existem métricas, alertas e trilha de auditoria.
- [ ] A operação foi aprovada comercialmente pelo Asaas.

---

## 18. Plano de implementação para o Claude

Executar em etapas pequenas, mantendo o projeto funcional ao fim de cada etapa.

### Etapa 1 — Inspeção

1. Identificar stack, ORM, banco, sistema de filas, scheduler e padrão de serviços.
2. Localizar implementação atual de carteiras, ledger, webhooks e integrações Asaas.
3. Não criar um segundo ledger se já existir um.
4. Preservar convenções, autenticação e tratamento de erros do projeto.
5. Documentar gaps antes de implementar.

### Etapa 2 — Cliente Asaas

Implementar métodos tipados:

```ts
createPixAddressKey()
getPixAddressKey(id)
listPixAddressKeys()
deletePixAddressKey(id)
getPayment(id)
getPixTransaction(id)
createWebhook(config)
listWebhooks()
```

Adicionar timeout, retry seletivo, logs sem segredos e normalização de erros.

### Etapa 3 — Persistência

1. Criar migrations.
2. Criar entidades e repositórios.
3. Adicionar constraints e índices.
4. Implementar máquina de estados com transições validadas.
5. Proibir hard delete de registros financeiros.

### Etapa 4 — Pool

1. Implementar lock distribuído de criação.
2. Implementar rate limit de 65 segundos.
3. Implementar criação e ativação.
4. Implementar pool alvo configurável.
5. Implementar alocação atômica.
6. Retornar indisponibilidade controlada quando vazio.

### Etapa 5 — API do usuário

1. Criar endpoint de solicitação.
2. Criar consulta da sessão atual.
3. Criar encerramento antecipado.
4. Aplicar autorização por proprietário.
5. Aplicar idempotência e rate limits.
6. Nunca expor `providerKeyId` ou credenciais.

### Etapa 6 — Webhook

1. Configurar endpoint global.
2. Validar `asaas-access-token`.
3. Persistir idempotentemente.
4. Responder 200 rapidamente.
5. Publicar por outbox/fila.
6. Processar `PAYMENT_RECEIVED`.
7. Consultar transação e identificar `addressKey`.
8. Creditar ledger atomicamente.

### Etapa 7 — Expiração

1. Implementar scheduler.
2. Encerrar sessão logicamente aos 20 minutos.
3. Solicitar exclusão.
4. Consultar até `DELETED`.
5. Aposentar EVP.
6. Repor pool sem exceder limite.

### Etapa 8 — Reconciliação

1. Consultar créditos Pix por período.
2. Comparar com recebimentos e ledger.
3. Criar fila de órfãos/divergências.
4. Adicionar reparo idempotente.
5. Criar relatório administrativo.

### Etapa 9 — Testes e documentação

1. Cobrir casos unitários, integração, concorrência e falhas.
2. Testar no sandbox.
3. Adicionar variáveis ao `.env.example`.
4. Documentar runbook.
5. Apresentar resumo de arquivos alterados e comandos de verificação.

### Regras obrigatórias para a execução

- Não reutilizar chave.
- Não creditar em `PAYMENT_CREATED`.
- Não confiar no frontend para conciliação.
- Não alterar saldo sem ledger.
- Não processar evento sem idempotência.
- Não considerar `DELETE` concluído sem confirmar status.
- Não apagar histórico.
- Não ultrapassar 20 chaves.
- Não criar EVPs em paralelo.
- Não colocar credenciais ou tokens em código/logs.
- Não implantar em produção sem validação contratual do Asaas.

---

## 19. Variáveis de ambiente sugeridas

```env
ASAAS_ENVIRONMENT=sandbox
ASAAS_BASE_URL=https://api-sandbox.asaas.com/v3
ASAAS_API_KEY=
ASAAS_WEBHOOK_AUTH_TOKEN=

TEMP_PIX_KEY_ENABLED=false
TEMP_PIX_KEY_TTL_SECONDS=1200
TEMP_PIX_KEY_POOL_TARGET=5
TEMP_PIX_KEY_POOL_MAX=20
TEMP_PIX_KEY_CREATE_INTERVAL_SECONDS=65
TEMP_PIX_KEY_ACTIVATION_TIMEOUT_SECONDS=180
TEMP_PIX_KEY_DELETION_TIMEOUT_SECONDS=600
TEMP_PIX_KEY_MAX_ACTIVE_PER_USER=1
TEMP_PIX_KEY_DAILY_LIMIT_PER_USER=10
TEMP_PIX_KEY_LATE_PAYMENT_POLICY=CREDIT_ORIGINAL_USER
```

Usar feature flag e manter `TEMP_PIX_KEY_ENABLED=false` por padrão até conclusão dos testes e aprovação operacional.

---

## 20. Runbook operacional resumido

### Pool zerado

1. Verificar quantidade de chaves no Asaas.
2. Identificar chaves presas em ativação/exclusão.
3. Verificar último horário de criação.
4. Verificar rate limit e erros do provedor.
5. Não apagar registros manualmente para liberar capacidade.

### Chave presa em exclusão

1. Consultar `GET /v3/pix/addressKeys/{id}`.
2. Registrar `cannotBeDeletedReason`.
3. Manter vínculo com usuário original.
4. Repetir com backoff.
5. Escalar ao Asaas se exceder o SLA.

### Pagamento órfão

1. Não creditar automaticamente.
2. Consultar transação e Payment.
3. Pesquisar chave em histórico, inclusive aposentadas.
4. Verificar importação de chaves anterior ao recurso.
5. Encaminhar para operação financeira.

### Divergência de saldo

1. Pausar saques afetados.
2. Comparar Asaas, `pix_receipts` e ledger.
3. Não editar lançamentos anteriores.
4. Criar ajuste compensatório auditado.
5. Registrar causa raiz.

---

## 21. Questões que precisam de decisão

- A tarifa do Asaas será absorvida pela LaranjaPay ou repassada ao usuário?
- O saldo será disponibilizado imediatamente ou ficará pendente por uma janela antifraude?
- Pix tardio será creditado ao usuário original ou devolvido?
- Qual o limite mínimo e máximo por depósito?
- Qual o limite diário por usuário?
- Quais níveis de KYC poderão utilizar o recurso?
- O recurso estará disponível para todas as ofertas ou apenas segmentos aprovados?
- Qual será o SLA para exclusão e reposição?
- Qual mensagem será exibida quando o pool estiver vazio?
- Como serão tratados MED, devoluções e bloqueios posteriores ao crédito?

Até essas decisões serem tomadas, utilizar os defaults conservadores registrados neste documento.

---

## 22. Referências oficiais

- [Asaas — Introdução ao Pix](https://docs.asaas.com/docs/pix)
- [Asaas — Criar uma chave Pix](https://docs.asaas.com/reference/criar-uma-chave)
- [Asaas — Eventos para cobranças](https://docs.asaas.com/docs/webhook-para-cobrancas)
- [Asaas — Receber eventos no webhook](https://docs.asaas.com/docs/receba-eventos-do-asaas-no-seu-endpoint-de-webhook)
- [Asaas — Idempotência em webhooks](https://docs.asaas.com/docs/como-implementar-idempotencia-em-webhooks)
- [Banco Central — DICT](https://www.bcb.gov.br/estabilidadefinanceira/dict)
- [Banco Central — FAQ Pix](https://www.bcb.gov.br/meubc/faqs/s/pix)

---

## Conclusão

A Chave Pix Temporária é tecnicamente viável como um recurso de capacidade limitada, desde que tratada como uma infraestrutura financeira com estado, idempotência, conciliação e exclusão assíncrona.

O ponto central da arquitetura é entender que o Asaas utiliza um webhook global da conta. O evento recebido identifica o `Payment`, que referencia uma `pixTransaction`; a consulta dessa transação retorna a `addressKey`. A LaranjaPay usa essa chave para localizar o vínculo histórico e creditar a carteira correta.

Cada EVP deve ter vida única: criada, ativada, atribuída a um usuário, utilizada durante a sessão, excluída e aposentada. Em nenhuma hipótese uma chave anteriormente exposta poderá ser entregue a outro usuário.

A implementação deverá começar em sandbox, protegida por feature flag, e só deverá ser liberada em produção após validação técnica, financeira, contratual e regulatória com o Asaas.
