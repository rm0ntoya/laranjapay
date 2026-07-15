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
  { code: 'INVALID_WALLET', status: 422, description: "Campo wallet informado, mas com valor diferente de 'principal' ou 'secundaria'.", occursOn: 'cashin, cashout' },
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
  { code: 'PAYMENT_PROVIDER_ERROR', status: 502, description: 'Provedor de pagamento retornou erro — tentar novamente mais tarde.', occursOn: 'cashout' },
  { code: 'PAYMENT_REJECTED', status: 422, description: 'Provedor de pagamento rejeitou a transação (ex: dados do destinatário inválidos).', occursOn: 'cashout' },
  { code: 'RATE_LIMITED', status: 429, description: 'Muitas tentativas de autenticação em pouco tempo — aguardar antes de tentar de novo. Em oauth_token o limite é por client_id; em auth_login é 5 tentativas falhas por 15min, por email.', occursOn: 'oauth_token, auth_login' },
  { code: 'INVALID_CREDENTIALS', status: 401, description: 'Email não cadastrado ou senha incorreta no login mobile. Não distingue os dois casos (evita enumeração de usuários).', occursOn: 'auth_login' },
  { code: 'TWO_FACTOR_REQUIRED', status: 401, description: 'A conta tem 2FA ativado e o campo twoFactorCode está ausente ou incorreto — reenvie o login com o código correto.', occursOn: 'auth_login' },
  { code: 'ACCOUNT_SUSPENDED', status: 423, description: 'Conta suspensa — login bloqueado até a conta ser reativada. Só é retornado depois de validar a senha (não revela suspensão pra quem não tem a senha certa).', occursOn: 'auth_login' },
  { code: 'REFRESH_INVALID', status: 401, description: 'refresh_token inválido, expirado, desconhecido, ou já revogado (reuso de um refresh_token depois de rotacionado — ver get_security_guide).', occursOn: 'auth_refresh' },
  { code: 'ASAAS_PAYER_REQUIRED', status: 422, description: 'A carteira Asaas está com Cliente Fixo desativado no admin — a requisição precisa do objeto payer (name e cpf_cnpj obrigatórios; email e phone opcionais).', occursOn: 'cashin (wallet terciaria), boleto_create' },
  { code: 'ASAAS_PAYER_INCOMPLETE', status: 422, description: 'O objeto payer foi enviado mas está incompleto: ao informar qualquer dado do pagador, name e cpf_cnpj (11 ou 14 dígitos) são obrigatórios.', occursOn: 'cashin (wallet terciaria), boleto_create' },
  { code: 'INVALID_WALLET_FOR_PAYER', status: 422, description: "O objeto payer só é aceito com wallet 'terciaria' (Asaas) — as demais carteiras não usam cadastro de pagador.", occursOn: 'cashin' },
  { code: 'ASAAS_CUSTOMER_UNAVAILABLE', status: 422, description: 'Falha temporária ao preparar o cadastro do pagador na Asaas — tentar novamente em instantes.', occursOn: 'cashin (wallet terciaria), boleto_create' },
  { code: 'INVALID_DUE_DATE', status: 422, description: 'due_date inválida: deve ser YYYY-MM-DD, hoje ou futura (calendário de São Paulo).', occursOn: 'boleto_create' },
  { code: 'AMOUNT_BELOW_MIN', status: 422, description: 'Valor abaixo do mínimo permitido para boleto.', occursOn: 'boleto_create' },
  { code: 'WALLET_DISABLED', status: 409, description: 'A carteira necessária está temporariamente desativada pelo admin.', occursOn: 'cashin, boleto_create' },
  { code: 'INVALID_STATE', status: 409, description: 'Operação não permitida no estado atual do recurso (ex: cancelar boleto já pago ou já cancelado).', occursOn: 'boleto_cancel' },
];

export function getErrorCodes(): ErrorCode[] {
  return ERROR_CODES;
}
