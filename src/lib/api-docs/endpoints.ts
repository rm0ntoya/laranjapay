export interface ApiEndpoint {
  name: string;
  method: 'GET' | 'POST' | 'DELETE';
  path: string;
  scope: string | null;
  summary: string;
  auth: string;
  requestBody?: Record<string, string>;
  requestExample: string;
  responseExample: string;
  errors: string[];
}

export const ENDPOINTS: ApiEndpoint[] = [
  {
    name: 'oauth_token',
    method: 'POST',
    path: '/api/v2/oauth/token',
    scope: null,
    summary: 'Gera access token via OAuth2 client_credentials.',
    auth: 'Basic Auth: base64(client_id:client_secret) no header Authorization.',
    requestBody: { grant_type: "deve ser 'client_credentials'" },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/oauth/token \\
  -H "Authorization: Basic $(echo -n 'CLIENT_ID:CLIENT_SECRET' | base64)" \\
  -d "grant_type=client_credentials"`,
    responseExample: JSON.stringify({ access_token: 'eyJ...', expires_in: 3600, meta: { request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' } }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'RATE_LIMITED', 'MISSING_REQUIRED_FIELD'],
  },
  {
    name: 'balance',
    method: 'GET',
    path: '/api/v2/balance',
    scope: 'balance.read',
    summary: 'Consulta saldo disponível e a liberar da conta.',
    auth: 'Bearer access_token (obtido via oauth_token). Auth mobile (JWT de auth_login) ainda NÃO é aceita neste endpoint — ver get_security_guide.',
    requestExample: `curl https://api.laranja.site/api/v2/balance \\
  -H "Authorization: Bearer ACCESS_TOKEN"`,
    responseExample: JSON.stringify({
      success: true,
      data: {
        available: 1500.5,
        pending: 200,
        currency: 'BRL',
        wallets: {
          principal: { label: 'PIX Principal', available: 1200.5 },
          secundaria: { label: 'PIX Plus', available: 300 },
        },
      },
      request_id: 'uuid',
      timestamp: '2026-06-20T00:00:00Z',
    }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN'],
  },
  {
    name: 'profile',
    method: 'GET',
    path: '/api/v2/profile',
    scope: 'profile.read',
    summary: 'Consulta dados de perfil do titular da conta (CPF mascarado).',
    auth: 'Bearer access_token.',
    requestExample: `curl https://api.laranja.site/api/v2/profile \\
  -H "Authorization: Bearer ACCESS_TOKEN"`,
    responseExample: JSON.stringify({ success: true, name: 'Fulano da Silva', document: '***.456.789-**', email: 'fulano@example.com', status: 'active', kyc_status: 'approved', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND'],
  },
  {
    name: 'cashin',
    method: 'POST',
    path: '/api/v2/transactions/cashin',
    scope: 'pix.receive',
    summary: 'Cria cobrança PIX (gera QR code) para receber pagamento.',
    auth: 'Bearer access_token. Auth mobile (JWT de auth_login) ainda NÃO é aceita neste endpoint — ver get_security_guide.',
    requestBody: {
      amount: 'number, obrigatório, em reais (ex: 10.50)',
      currency: "string, opcional, só 'BRL' é aceito",
      external_id: 'string, opcional, idempotência — repetir gera DUPLICATE_EXTERNAL_ID',
      description: 'string, opcional',
      wallet: "string, opcional, 'principal' | 'secundaria' | 'terciaria', default 'terciaria' (Asaas, carteira principal do produto) — qual carteira recebe o PIX. Ver get_best_practices, seção 'Escolhendo a carteira'.",
      payer: "object, opcional, SÓ com wallet 'terciaria' (Asaas): { name, cpf_cnpj, email?, phone? }. Com 'Cliente Fixo (Asaas)' ATIVADO no admin, pode omitir — a cobrança usa os dados do próprio titular da conta e basta amount (+ description opcional). Com Cliente Fixo DESATIVADO, o payer é obrigatório (senão 422 ASAAS_PAYER_REQUIRED). Ao enviar qualquer campo do payer, name + cpf_cnpj (11 ou 14 dígitos) são obrigatórios.",
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/transactions/cashin \\
  -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 10.50, "external_id": "pedido-123", "wallet": "terciaria", "payer": {"name": "Fulano da Silva", "cpf_cnpj": "12345678909"}}'`,
    responseExample: JSON.stringify({ success: true, transaction_id: 'uuid', external_id: 'pedido-123', currency: 'BRL', amount: 10.5, fee: 0.2, payment_method: 'pix', payment_info: { qrcode: '00020126...', expiration: 3600, expires_at: '2026-06-20T01:00:00Z' }, status: 'pending_payment', wallet: 'terciaria', postback_url: null, created_at: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD', 'INVALID_AMOUNT', 'INVALID_CURRENCY', 'INVALID_WALLET', 'INVALID_WALLET_FOR_PAYER', 'ASAAS_PAYER_REQUIRED', 'ASAAS_PAYER_INCOMPLETE', 'ASAAS_CUSTOMER_UNAVAILABLE', 'WALLET_DISABLED', 'DUPLICATE_EXTERNAL_ID', 'NOT_FOUND'],
  },
  {
    name: 'boleto_create',
    method: 'POST',
    path: '/api/v2/boletos',
    scope: 'boleto.manage',
    summary: 'Gera um boleto bancário registrado (carteira Asaas).',
    auth: 'Bearer access_token. Auth mobile (JWT de auth_login) ainda NÃO é aceita neste endpoint — ver get_security_guide.',
    requestBody: {
      amount: 'number, obrigatório, em reais (ex: 149.90)',
      description: 'string, opcional',
      due_date: "string, opcional, 'YYYY-MM-DD', hoje ou futura — default: hoje + 3 dias",
      payer: "object, opcional: { name, cpf_cnpj, email?, phone? }. Com 'Cliente Fixo (Asaas)' ATIVADO no admin, pode omitir — o boleto sai em nome do próprio titular da conta e basta amount (+ description opcional). Com Cliente Fixo DESATIVADO, o payer é obrigatório (senão 422 ASAAS_PAYER_REQUIRED). Ao enviar qualquer campo do payer, name + cpf_cnpj (11 ou 14 dígitos) são obrigatórios.",
      send_email: 'boolean, opcional, default false — envia o boleto por email pro pagador na criação (exige payer.email válido).',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/boletos \\
  -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 149.90, "description": "Pedido 123", "due_date": "2026-07-20", "payer": {"name": "Fulano da Silva", "cpf_cnpj": "12345678909", "email": "fulano@example.com"}}'`,
    responseExample: JSON.stringify({
      success: true,
      boleto_id: 'uuid',
      status: 'pending',
      amount: 149.9,
      fee: 3.5,
      net_amount: 146.4,
      description: 'Pedido 123',
      due_date: '2026-07-20',
      payer: { name: 'Fulano da Silva', cpf_cnpj: '12345678909' },
      payment_info: {
        bank_slip_url: 'https://api.laranja.site/boleto/uuid',
        invoice_url: 'https://www.asaas.com/i/xxxx',
        identification_field: null,
      },
      created_at: '2026-06-20T00:00:00Z',
      request_id: 'uuid',
      timestamp: '2026-06-20T00:00:00Z',
    }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD', 'INVALID_AMOUNT', 'AMOUNT_BELOW_MIN', 'INVALID_DUE_DATE', 'ASAAS_PAYER_REQUIRED', 'ASAAS_PAYER_INCOMPLETE', 'ASAAS_CUSTOMER_UNAVAILABLE', 'WALLET_DISABLED'],
  },
  {
    name: 'boleto_cancel',
    method: 'DELETE',
    path: '/api/v2/boletos/:id',
    scope: 'boleto.manage',
    summary: 'Cancela um boleto pendente. Boleto pago ou já cancelado retorna INVALID_STATE.',
    auth: 'Bearer access_token. Auth mobile (JWT de auth_login) ainda NÃO é aceita neste endpoint.',
    requestExample: `curl -X DELETE https://api.laranja.site/api/v2/boletos/BOLETO_ID \\
  -H "Authorization: Bearer ACCESS_TOKEN"`,
    responseExample: JSON.stringify({ success: true, boleto_id: 'uuid', status: 'canceled', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND', 'INVALID_STATE'],
  },
  {
    name: 'cashout',
    method: 'POST',
    path: '/api/v2/transactions/cashout',
    scope: 'pix.send',
    summary: 'Envia PIX para uma chave (saída). Assíncrono — retorna 202.',
    auth: 'Bearer access_token + assinatura HMAC obrigatória (headers X-Signature, X-Timestamp, X-Nonce). Veja get_security_guide. Auth mobile (JWT de auth_login) NÃO é aceita aqui — retorna 403 FORBIDDEN mesmo com token válido (envio de PIX via app mobile ainda não foi implementado).',
    requestBody: {
      external_id: 'string, obrigatório, idempotência',
      amount: 'number, obrigatório, em reais',
      key: 'string, obrigatório, chave PIX do destinatário',
      key_type: "string, opcional, default 'random'",
      name: 'string, obrigatório, nome do destinatário',
      description: 'string, opcional',
      wallet: "string, opcional, 'principal' | 'secundaria', default 'principal' — de qual carteira sai o PIX (INSUFFICIENT_FUNDS considera só o saldo dessa carteira). Ver get_best_practices, seção 'Escolhendo a carteira'.",
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/transactions/cashout \\
  -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -H "X-Signature: <hmac_sha256_hex>" \\
  -H "X-Timestamp: <unix_seconds>" \\
  -H "X-Nonce: <uuid_unico>" \\
  -d '{"external_id": "saida-456", "amount": 50, "key": "11999999999", "key_type": "phone", "name": "Maria Souza", "wallet": "principal"}'`,
    responseExample: JSON.stringify({ success: true, data: { transaction_id: 'uuid', external_id: 'saida-456', currency: 'BRL', amount: 50, fee: 1.5, status: 'pending', wallet: 'principal', created_at: '2026-06-20T00:00:00Z' }, message: 'PENDING' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_SIGNATURE', 'INVALID_TIMESTAMP', 'REPLAY_DETECTED', 'INVALID_SIGNATURE', 'CONFIGURATION_ERROR', 'MISSING_REQUIRED_FIELD', 'INVALID_AMOUNT', 'INVALID_WALLET', 'INSUFFICIENT_FUNDS', 'DAILY_LIMIT_EXCEEDED', 'INVALID_PIX_KEY', 'NOT_VERIFIED', 'DUPLICATE_EXTERNAL_ID', 'PAYMENT_PROVIDER_ERROR', 'PAYMENT_REJECTED'],
  },
  {
    name: 'transactions_list',
    method: 'POST',
    path: '/api/v2/account/transactions/list',
    scope: 'transactions.read',
    summary: 'Lista transações da conta com filtros e paginação (máx 100/página).',
    auth: 'Bearer access_token.',
    requestBody: {
      page: 'number, opcional, default 1',
      page_size: 'number, opcional, default 50, máx 100',
      status: 'string, opcional',
      type: "'cashin' | 'cashout', opcional",
      from_date: 'string YYYY-MM-DD, opcional',
      to_date: 'string YYYY-MM-DD, opcional',
      transaction_id: 'string, opcional',
      external_id: 'string, opcional',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/account/transactions/list \\
  -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"page": 1, "page_size": 20, "type": "cashin"}'`,
    responseExample: JSON.stringify({ success: true, data: [{ transaction_id: 'uuid', type: 'cashin', amount: 10.5, status: 'confirmed', created_at: '2026-06-20T00:00:00Z' }], pagination: { page: 1, page_size: 20, total: 1 }, request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN'],
  },
  {
    name: 'auth_login',
    method: 'POST',
    path: '/api/v2/auth/login',
    scope: null,
    summary: 'Login do app mobile (email + senha, + código 2FA se a conta tiver ativado). Gera o par de tokens: access_token (JWT, 15min) e refresh_token (opaco, 30 dias).',
    auth: 'Nenhuma — este é o endpoint que EMITE as credenciais. Não usa Bearer nem Basic Auth.',
    requestBody: {
      email: 'string, obrigatório',
      password: 'string, obrigatório',
      twoFactorCode: 'string, opcional — obrigatório somente se a conta tiver 2FA ativado (senão retorna TWO_FACTOR_REQUIRED)',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"email": "fulano@example.com", "password": "Senha-Forte!123"}'`,
    responseExample: JSON.stringify({
      success: true,
      access_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLXV1aWQiLCJ0eXAiOiJtb2JpbGUiLCJpYXQiOjE3NTE0MjAwMDAsImV4cCI6MTc1MTQyMDkwMH0.signature',
      refresh_token: '9f2b8c1a7e4d6f0b3c5a8e1d2f4b6c9a0e3d5f7b1c4a6d8e0f2b4c6a8e0d2f4b',
      user: { id: 'uuid', email: 'fulano@example.com', fullName: 'Fulano da Silva', username: 'fulaninho' },
      request_id: 'uuid',
      timestamp: '2026-06-20T00:00:00Z',
    }, null, 2),
    errors: ['MISSING_REQUIRED_FIELD', 'INVALID_CREDENTIALS', 'TWO_FACTOR_REQUIRED', 'ACCOUNT_SUSPENDED', 'RATE_LIMITED'],
  },
  {
    name: 'auth_refresh',
    method: 'POST',
    path: '/api/v2/auth/refresh',
    scope: null,
    summary: 'Troca um refresh_token válido por um novo par access_token + refresh_token. O refresh_token usado é revogado atomicamente — reutilizá-lo depois falha com REFRESH_INVALID.',
    auth: 'Nenhuma — a credencial é o próprio refresh_token no corpo da requisição, não um Bearer token.',
    requestBody: {
      refresh_token: 'string, obrigatório — o refresh_token retornado por auth_login ou por uma chamada anterior a este endpoint',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/auth/refresh \\
  -H "Content-Type: application/json" \\
  -d '{"refresh_token": "9f2b8c1a7e4d6f0b3c5a8e1d2f4b6c9a0e3d5f7b1c4a6d8e0f2b4c6a8e0d2f4b"}'`,
    responseExample: JSON.stringify({
      success: true,
      access_token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLXV1aWQiLCJ0eXAiOiJtb2JpbGUiLCJpYXQiOjE3NTE0MjA5MDAsImV4cCI6MTc1MTQyMTgwMH0.signature',
      refresh_token: 'a1c3e5f7b9d1c3e5f7b9d1c3e5f7b9d1c3e5f7b9d1c3e5f7b9d1c3e5f7b9d1c',
      request_id: 'uuid',
      timestamp: '2026-06-20T00:00:00Z',
    }, null, 2),
    errors: ['MISSING_REQUIRED_FIELD', 'REFRESH_INVALID'],
  },
  {
    name: 'auth_logout',
    method: 'POST',
    path: '/api/v2/auth/logout',
    scope: null,
    summary: 'Revoga um refresh_token. Idempotente — chamar de novo com o mesmo token (ou um token já revogado/inexistente) ainda retorna 200, sem vazar se o token era válido.',
    auth: 'Nenhuma.',
    requestBody: {
      refresh_token: 'string, obrigatório',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/auth/logout \\
  -H "Content-Type: application/json" \\
  -d '{"refresh_token": "9f2b8c1a7e4d6f0b3c5a8e1d2f4b6c9a0e3d5f7b1c4a6d8e0f2b4c6a8e0d2f4b"}'`,
    responseExample: JSON.stringify({ success: true, message: 'logout realizado', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['MISSING_REQUIRED_FIELD'],
  },
  {
    name: 'transaction_status',
    method: 'GET',
    path: '/api/v2/transactions/:id/status',
    scope: null,
    summary: 'Consulta o status de uma transação — cobrança (cash-in) OU envio (cash-out) — do próprio usuário. Status unificado: pending | paid | expired | processing | completed | failed.',
    auth: "Bearer JWT mobile (auth_login). SÓ auth mobile — API app (access_token OAuth) recebe 403 FORBIDDEN. Só retorna transações do próprio usuário; id de terceiro ou inexistente → 404 NOT_FOUND (não vaza existência). paid_at só vem para cobranças (cash-in) já pagas.",
    requestExample: `curl https://api.laranja.site/api/v2/transactions/TRANSACTION_ID/status \\
  -H "Authorization: Bearer JWT_MOBILE"`,
    responseExample: JSON.stringify({ success: true, status: 'paid', paid_at: '2026-06-20T00:05:00Z', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_FOUND'],
  },
  {
    name: 'fees_preview',
    method: 'POST',
    path: '/api/v2/fees/preview',
    scope: null,
    summary: 'Simula a taxa de uma operação antes de confirmar. Retorna fee, net (quanto o recebedor recebe) e payer_pays (quanto sai/paga). Não movimenta saldo.',
    auth: 'Bearer JWT mobile (auth_login). SÓ auth mobile — API app recebe 403 FORBIDDEN.',
    requestBody: {
      amount: 'number, obrigatório, em reais, positivo',
      direction: "string, obrigatório, 'cashin' | 'cashout'",
      wallet: "string, opcional, 'onlyup' | 'ggpix', default 'onlyup'",
      fee_mode: "string, opcional, só cash-in: 'absorb' (default, taxa sai do valor recebido) | 'pass' (taxa somada ao que o pagador paga, pra você receber o valor cheio). Ignorado em cash-out.",
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/fees/preview \\
  -H "Authorization: Bearer JWT_MOBILE" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 100, "direction": "cashin", "wallet": "onlyup", "fee_mode": "absorb"}'`,
    responseExample: JSON.stringify({ success: true, fee: 2.5, net: 97.5, payer_pays: 100, request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD', 'INVALID_AMOUNT', 'INVALID_DIRECTION', 'INVALID_WALLET', 'INVALID_FEE_MODE'],
  },
  {
    name: 'pix_decode',
    method: 'POST',
    path: '/api/v2/pix/decode',
    scope: null,
    summary: 'Decodifica um PIX copia-e-cola (payload EMV) e retorna dados do recebedor (chave, nome, valor quando presente). Decodificação é feita pela GGPix (chamada real ao provedor).',
    auth: 'Bearer JWT mobile (auth_login). SÓ auth mobile — API app recebe 403 FORBIDDEN.',
    requestBody: { emv: 'string, obrigatório, o payload copia-e-cola / QR (EMV)' },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/pix/decode \\
  -H "Authorization: Bearer JWT_MOBILE" \\
  -H "Content-Type: application/json" \\
  -d '{"emv": "00020126..."}'`,
    responseExample: JSON.stringify({ success: true, key: 'chave@pix.com', name: 'MARIA SOUZA', amount: 50, request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD', 'INVALID_QR_CODE'],
  },
  {
    name: 'cobranca_email',
    method: 'POST',
    path: '/api/v2/cobranca/email',
    scope: null,
    summary: 'Cria uma cobrança PIX e a envia por email ao destinatário (com lembretes opcionais).',
    auth: 'Bearer JWT mobile (auth_login). SÓ auth mobile — API app recebe 403 FORBIDDEN. Exige conta verificada (KYC), senão NOT_VERIFIED.',
    requestBody: {
      amount: 'number, obrigatório, em reais, positivo',
      recipient_email: 'string, obrigatório',
      description: 'string, opcional, máx 140 caracteres',
      wallet: "string, opcional, 'onlyup' | 'ggpix'",
      primary_color: 'string, opcional, cor do template do email',
      accent_color: 'string, opcional, cor de destaque do template',
      reminders_enabled: 'boolean, opcional, default true — envia lembretes de cobrança não paga',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/cobranca/email \\
  -H "Authorization: Bearer JWT_MOBILE" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 149.90, "recipient_email": "cliente@example.com", "description": "Pedido 123"}'`,
    responseExample: JSON.stringify({ success: true, id: 'uuid', amount: 149.9, recipient_email: 'cliente@example.com', description: 'Pedido 123', status: 'pending', created_at: '2026-06-20T00:00:00Z', email_sent: true, request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_VERIFIED', 'RATE_LIMITED', 'MISSING_REQUIRED_FIELD', 'INVALID_AMOUNT', 'AMOUNT_BELOW_MIN', 'INVALID_EMAIL', 'INVALID_DESCRIPTION', 'INVALID_WALLET', 'INVALID_PAYER_DOCUMENT', 'INVALID_PAYER_NAME'],
  },
  {
    name: 'cobranca_whatsapp',
    method: 'POST',
    path: '/api/v2/cobranca/whatsapp',
    scope: null,
    summary: 'Cria uma cobrança PIX e a envia por WhatsApp ao destinatário. whatsapp_restricted indica se o número não pôde receber (restrição do WhatsApp).',
    auth: 'Bearer JWT mobile (auth_login). SÓ auth mobile — API app recebe 403 FORBIDDEN. Exige conta verificada (KYC), senão NOT_VERIFIED.',
    requestBody: {
      amount: 'number, obrigatório, em reais, positivo',
      recipient_phone: 'string, obrigatório, 10-15 caracteres (com DDI/DDD)',
      description: 'string, opcional, máx 140 caracteres',
      wallet: "string, opcional, 'onlyup' | 'ggpix'",
      primary_color: 'string, opcional',
      accent_color: 'string, opcional',
      reminders_enabled: 'boolean, opcional, default true',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/cobranca/whatsapp \\
  -H "Authorization: Bearer JWT_MOBILE" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 149.90, "recipient_phone": "5511999999999", "description": "Pedido 123"}'`,
    responseExample: JSON.stringify({ success: true, id: 'uuid', amount: 149.9, recipient_phone: '5511999999999', description: 'Pedido 123', status: 'pending', created_at: '2026-06-20T00:00:00Z', whatsapp_sent: true, whatsapp_restricted: false, request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'NOT_VERIFIED', 'RATE_LIMITED', 'MISSING_REQUIRED_FIELD', 'INVALID_AMOUNT', 'AMOUNT_BELOW_MIN', 'INVALID_PHONE', 'INVALID_DESCRIPTION', 'INVALID_WALLET', 'INVALID_PAYER_DOCUMENT', 'INVALID_PAYER_NAME'],
  },
  {
    name: 'cobranca_list',
    method: 'GET',
    path: '/api/v2/cobranca/list',
    scope: null,
    summary: 'Lista as últimas 50 cobranças enviadas por email e/ou WhatsApp, ordenadas por data (mais recentes primeiro). Filtro opcional por canal.',
    auth: 'Bearer JWT mobile (auth_login). SÓ auth mobile — API app recebe 403 FORBIDDEN.',
    requestBody: {
      channel: "query string, opcional, 'email' | 'whatsapp'. Omitido = ambos os canais.",
    },
    requestExample: `curl "https://api.laranja.site/api/v2/cobranca/list?channel=email" \\
  -H "Authorization: Bearer JWT_MOBILE"`,
    responseExample: JSON.stringify({ success: true, items: [{ id: 'uuid', channel: 'email', amount: 149.9, description: 'Pedido 123', recipient: 'cliente@example.com', status: 'pending', created_at: '2026-06-20T00:00:00Z', paid_at: null, sent_at: '2026-06-20T00:00:01Z' }], request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'INVALID_CHANNEL'],
  },
  {
    name: 'partner_accounts_create',
    method: 'POST',
    path: '/api/v2/partner/accounts',
    scope: null,
    summary: 'Cria uma subconta em nome de uma conta parceira habilitada (white-label) e retorna as credenciais de API dela. Rate limit: 30 contas/hora por dono de parceiro.',
    auth: 'Bearer access_token (OAuth) de uma conta PARCEIRA habilitada (server-to-server). Auth mobile NÃO é aceita (403). O link de setup é enviado por email ao titular da nova conta — o setup_token nunca é retornado na resposta.',
    requestBody: {
      email: 'string, obrigatório',
      cpf: 'string, obrigatório',
      full_name: 'string, obrigatório',
      username: 'string, opcional',
      whatsapp: 'string, opcional',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/partner/accounts \\
  -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"email": "novo@example.com", "cpf": "12345678909", "full_name": "Novo Cliente"}'`,
    responseExample: JSON.stringify({ success: true, account: { id: 'uuid', email: 'novo@example.com', username: 'novo' }, api_credentials: { client_id: 'cid_...', client_secret: 'csec_...', signing_key: 'sk_...' }, cashout_enabled: false, request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD', 'PARTNER_NOT_ENABLED', 'INVALID_CPF', 'INVALID_EMAIL', 'INVALID_NAME', 'DUPLICATE_ACCOUNT', 'RATE_LIMITED'],
  },
  {
    name: 'security_pin_status',
    method: 'GET',
    path: '/api/v2/security/pin-status',
    scope: null,
    summary: 'Informa se o usuário já cadastrou um PIN de segurança (pin_set true/false).',
    auth: 'Bearer JWT mobile (auth_login). SÓ auth mobile — API app recebe 403 FORBIDDEN.',
    requestExample: `curl https://api.laranja.site/api/v2/security/pin-status \\
  -H "Authorization: Bearer JWT_MOBILE"`,
    responseExample: JSON.stringify({ success: true, pin_set: true, request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN'],
  },
  {
    name: 'security_pin_set',
    method: 'POST',
    path: '/api/v2/security/pin',
    scope: null,
    summary: 'Define ou altera o PIN de segurança do usuário. Se já existir PIN, currentPin é exigido pelo serviço para trocar.',
    auth: 'Bearer JWT mobile (auth_login). SÓ auth mobile — API app recebe 403 FORBIDDEN.',
    requestBody: {
      pin: 'string, obrigatório, o novo PIN',
      currentPin: 'string, opcional/condicional — obrigatório para TROCAR um PIN já existente',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/security/pin \\
  -H "Authorization: Bearer JWT_MOBILE" \\
  -H "Content-Type: application/json" \\
  -d '{"pin": "1234", "currentPin": "0000"}'`,
    responseExample: JSON.stringify({ success: true, message: 'PIN atualizado', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD', 'SECURITY_KEY_LOCKED', 'INVALID_SECURITY_KEY', 'INVALID_KEY_FORMAT', 'WEAK_KEY'],
  },
  {
    name: 'devices_register',
    method: 'POST',
    path: '/api/v2/devices',
    scope: null,
    summary: 'Registra um token de push (Expo) do dispositivo para receber notificações.',
    auth: 'Bearer JWT mobile (auth_login). SÓ auth mobile — API app recebe 403 FORBIDDEN.',
    requestBody: {
      expo_token: 'string, obrigatório, o Expo push token do dispositivo',
      device_info: 'string, opcional, descrição do dispositivo',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/devices \\
  -H "Authorization: Bearer JWT_MOBILE" \\
  -H "Content-Type: application/json" \\
  -d '{"expo_token": "ExponentPushToken[xxxx]", "device_info": "iPhone 15"}'`,
    responseExample: JSON.stringify({ success: true, message: 'token registrado', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD'],
  },
  {
    name: 'devices_delete',
    method: 'DELETE',
    path: '/api/v2/devices/:token',
    scope: null,
    summary: 'Remove um token de push (Expo) registrado do dispositivo. O token vai URL-encoded no path.',
    auth: 'Bearer JWT mobile (auth_login). SÓ auth mobile — API app recebe 403 FORBIDDEN.',
    requestExample: `curl -X DELETE "https://api.laranja.site/api/v2/devices/ExponentPushToken%5Bxxxx%5D" \\
  -H "Authorization: Bearer JWT_MOBILE"`,
    responseExample: JSON.stringify({ success: true, message: 'token removido', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD'],
  },
  {
    name: 'auth_register',
    method: 'POST',
    path: '/api/v2/auth/register',
    scope: null,
    summary: 'Cria uma conta pelo app mobile. Retorna 201 com verification_required=true — o e-mail precisa ser verificado (auth_verify_email) antes do login.',
    auth: 'Nenhuma — endpoint público de cadastro.',
    requestBody: {
      email: 'string, obrigatório, email válido',
      password: 'string, obrigatório',
      cpf: 'string, obrigatório',
      fullName: 'string, opcional, máx 140 caracteres',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/auth/register \\
  -H "Content-Type: application/json" \\
  -d '{"email": "novo@example.com", "password": "Senha-Forte!123", "cpf": "12345678909", "fullName": "Novo Cliente"}'`,
    responseExample: JSON.stringify({ success: true, user_id: 'uuid', verification_required: true, request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['MISSING_REQUIRED_FIELD', 'EMAIL_IN_USE', 'CPF_IN_USE', 'CONFLICT', 'WEAK_PASSWORD', 'INVALID_CPF', 'INVALID_USERNAME', 'INVALID_INPUT'],
  },
  {
    name: 'auth_verify_email',
    method: 'POST',
    path: '/api/v2/auth/verify-email',
    scope: null,
    summary: 'Confirma o e-mail da conta com o código enviado no cadastro. Código inválido → 401 INVALID_CODE.',
    auth: 'Nenhuma — a credencial é o par email + code.',
    requestBody: {
      email: 'string, obrigatório',
      code: 'string, obrigatório, o código recebido por e-mail',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/auth/verify-email \\
  -H "Content-Type: application/json" \\
  -d '{"email": "novo@example.com", "code": "123456"}'`,
    responseExample: JSON.stringify({ success: true, message: 'e-mail verificado', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['MISSING_REQUIRED_FIELD', 'INVALID_CODE', 'RATE_LIMITED'],
  },
  {
    name: 'auth_resend_code',
    method: 'POST',
    path: '/api/v2/auth/resend-code',
    scope: null,
    summary: 'Reenvia o código de verificação de e-mail. Resposta neutra (não revela se a conta existe).',
    auth: 'Nenhuma.',
    requestBody: { email: 'string, obrigatório' },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/auth/resend-code \\
  -H "Content-Type: application/json" \\
  -d '{"email": "novo@example.com"}'`,
    responseExample: JSON.stringify({ success: true, message: 'se a conta existir, um novo código foi enviado', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['MISSING_REQUIRED_FIELD'],
  },
  {
    name: 'auth_forgot_password',
    method: 'POST',
    path: '/api/v2/auth/forgot-password',
    scope: null,
    summary: 'Inicia a recuperação de senha: envia um código de reset por e-mail. Resposta neutra (não revela se a conta existe).',
    auth: 'Nenhuma.',
    requestBody: { email: 'string, obrigatório' },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/auth/forgot-password \\
  -H "Content-Type: application/json" \\
  -d '{"email": "fulano@example.com"}'`,
    responseExample: JSON.stringify({ success: true, message: 'se a conta existir, um código de reset foi enviado', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['MISSING_REQUIRED_FIELD'],
  },
  {
    name: 'auth_reset_password',
    method: 'POST',
    path: '/api/v2/auth/reset-password',
    scope: null,
    summary: 'Redefine a senha usando o código de reset (de auth_forgot_password). Código inválido → 401 INVALID_CODE.',
    auth: 'Nenhuma — a credencial é o trio email + code + newPassword.',
    requestBody: {
      email: 'string, obrigatório',
      code: 'string, obrigatório, o código de reset recebido por e-mail',
      newPassword: 'string, obrigatório, mínimo 8 caracteres (senão WEAK_PASSWORD)',
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/auth/reset-password \\
  -H "Content-Type: application/json" \\
  -d '{"email": "fulano@example.com", "code": "123456", "newPassword": "Nova-Senha!123"}'`,
    responseExample: JSON.stringify({ success: true, message: 'senha alterada', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['MISSING_REQUIRED_FIELD', 'WEAK_PASSWORD', 'INVALID_CODE', 'RATE_LIMITED'],
  },
  {
    name: 'auth_delete_account',
    method: 'POST',
    path: '/api/v2/auth/delete-account',
    scope: null,
    summary: 'Exclui a conta do próprio usuário (app mobile). Exige a senha atual; a conta precisa estar com saldo zerado (senão BALANCE_NOT_ZERO).',
    auth: 'Bearer JWT mobile (auth_login). SÓ auth mobile — API app recebe 403 FORBIDDEN. O userId vem do JWT verificado, nunca do body.',
    requestBody: { password: 'string, obrigatório, a senha atual da conta' },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/auth/delete-account \\
  -H "Authorization: Bearer JWT_MOBILE" \\
  -H "Content-Type: application/json" \\
  -d '{"password": "Senha-Forte!123"}'`,
    responseExample: JSON.stringify({ success: true, message: 'conta excluída', request_id: 'uuid', timestamp: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD', 'INVALID_CREDENTIALS', 'BALANCE_NOT_ZERO', 'NOT_FOUND'],
  },
];

export function listEndpoints() {
  return ENDPOINTS.map(({ name, method, path, scope, summary }) => ({ name, method, path, scope, summary }));
}

export function getEndpoint(name: string): ApiEndpoint | undefined {
  return ENDPOINTS.find((e) => e.name === name);
}
