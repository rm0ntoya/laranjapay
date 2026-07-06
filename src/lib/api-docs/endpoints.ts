export interface ApiEndpoint {
  name: string;
  method: 'GET' | 'POST';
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
      wallet: "string, opcional, 'principal' | 'secundaria', default 'principal' — qual carteira recebe o PIX. Ver get_best_practices, seção 'Escolhendo a carteira'.",
    },
    requestExample: `curl -X POST https://api.laranja.site/api/v2/transactions/cashin \\
  -H "Authorization: Bearer ACCESS_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 10.50, "external_id": "pedido-123", "wallet": "secundaria"}'`,
    responseExample: JSON.stringify({ success: true, transaction_id: 'uuid', external_id: 'pedido-123', currency: 'BRL', amount: 10.5, fee: 0.2, payment_method: 'pix', payment_info: { qrcode: '00020126...', expiration: 3600, expires_at: '2026-06-20T01:00:00Z' }, status: 'pending_payment', wallet: 'secundaria', postback_url: null, created_at: '2026-06-20T00:00:00Z' }, null, 2),
    errors: ['UNAUTHORIZED', 'FORBIDDEN', 'MISSING_REQUIRED_FIELD', 'INVALID_AMOUNT', 'INVALID_CURRENCY', 'INVALID_WALLET', 'DUPLICATE_EXTERNAL_ID', 'NOT_FOUND'],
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
];

export function listEndpoints() {
  return ENDPOINTS.map(({ name, method, path, scope, summary }) => ({ name, method, path, scope, summary }));
}

export function getEndpoint(name: string): ApiEndpoint | undefined {
  return ENDPOINTS.find((e) => e.name === name);
}
