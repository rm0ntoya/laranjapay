export interface ErrorCode {
  code: string;
  status: number;
  description: string;
  occursOn: string;
}

export const ERROR_CODES: ErrorCode[] = [
  { code: 'UNAUTHORIZED', status: 401, description: 'Token Bearer ausente, inválido ou expirado; ou Basic Auth ausente/inválido em oauth_token.', occursOn: 'todos os endpoints autenticados' },
  { code: 'FORBIDDEN', status: 403, description: 'App não tem o scope necessário pra esse endpoint, ou IP do cliente não está na whitelist do app.', occursOn: 'todos os endpoints com scope' },
  { code: 'MISSING_REQUIRED_FIELD', status: 400, description: 'Body da requisição inválido (JSON malformado) ou campo obrigatório ausente.', occursOn: 'oauth_token, cashin, cashout' },
  { code: 'INVALID_AMOUNT', status: 422, description: 'Campo amount ausente, não numérico ou <= 0.', occursOn: 'cashin, cashout' },
  { code: 'INVALID_CURRENCY', status: 422, description: 'Moeda diferente de BRL informada.', occursOn: 'cashin' },
  { code: 'MISSING_SIGNATURE', status: 401, description: 'Faltou um dos headers X-Signature, X-Timestamp ou X-Nonce.', occursOn: 'cashout' },
  { code: 'INVALID_TIMESTAMP', status: 401, description: 'X-Timestamp fora da tolerância de ±5 minutos do horário do servidor.', occursOn: 'cashout' },
  { code: 'REPLAY_DETECTED', status: 401, description: 'X-Nonce já foi usado antes — requisição rejeitada como possível replay attack.', occursOn: 'cashout' },
  { code: 'INVALID_SIGNATURE', status: 401, description: 'Assinatura HMAC-SHA256 não corresponde ao corpo+timestamp+nonce esperado.', occursOn: 'cashout' },
  { code: 'CONFIGURATION_ERROR', status: 500, description: 'Erro interno de configuração (chave de criptografia ausente ou inválida). Não é erro do cliente.', occursOn: 'cashout' },
  { code: 'DUPLICATE_EXTERNAL_ID', status: 409, description: 'external_id já foi usado numa transação anterior — use pra checar idempotência, não retry.', occursOn: 'cashin, cashout' },
  { code: 'NOT_FOUND', status: 404, description: 'Recurso não encontrado (ex: usuário do app não existe mais).', occursOn: 'profile, cashin' },
  { code: 'INSUFFICIENT_FUNDS', status: 422, description: 'Saldo disponível insuficiente pra cobrir o valor + taxa do cashout.', occursOn: 'cashout' },
  { code: 'DAILY_LIMIT_EXCEEDED', status: 409, description: 'Limite diário de envio PIX da conta foi excedido.', occursOn: 'cashout' },
  { code: 'INVALID_PIX_KEY', status: 422, description: 'Chave PIX (key) informada é inválida ou não corresponde ao key_type.', occursOn: 'cashout' },
  { code: 'NOT_VERIFIED', status: 403, description: 'Conta não passou verificação KYC necessária pra enviar PIX.', occursOn: 'cashout' },
  { code: 'PAYMENT_PROVIDER_ERROR', status: 502, description: 'Provedor de pagamento (BSPay) retornou erro — tentar novamente mais tarde.', occursOn: 'cashout' },
  { code: 'PAYMENT_REJECTED', status: 422, description: 'Provedor de pagamento rejeitou a transação (ex: dados do destinatário inválidos).', occursOn: 'cashout' },
  { code: 'RATE_LIMITED', status: 429, description: 'Muitas tentativas de autenticação em pouco tempo — aguardar antes de tentar de novo.', occursOn: 'oauth_token' },
];

export function getErrorCodes(): ErrorCode[] {
  return ERROR_CODES;
}
