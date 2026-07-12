export class DomainError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = 'DomainError';
  }
}
// Rótulo público da carteira — nunca expor o nome do provedor real (onlyup/ggpix)
// pro usuário final nem em respostas de API consumidas por terceiros.
const PUBLIC_WALLET_LABEL: Record<string, string> = { onlyup: 'principal', ggpix: 'secundária' };

export class InsufficientFundsError extends DomainError {
  constructor(wallet?: string) {
    const label = wallet ? (PUBLIC_WALLET_LABEL[wallet] ?? wallet) : undefined;
    super(label ? `saldo insuficiente na carteira ${label}` : 'saldo insuficiente', 'INSUFFICIENT_FUNDS');
  }
}
export class DailyLimitExceededError extends DomainError {
  constructor() { super('limite diário excedido', 'DAILY_LIMIT_EXCEEDED'); }
}
export class NotVerifiedError extends DomainError {
  constructor() { super('conta não verificada', 'NOT_VERIFIED'); }
}
export class SecurityKeyError extends DomainError {
  constructor(message = 'chave de segurança inválida') { super(message, 'SECURITY_KEY_INVALID'); }
}
export class SecurityKeyLockedError extends DomainError {
  constructor() { super('chave de segurança bloqueada temporariamente', 'SECURITY_KEY_LOCKED'); }
}
export class ForbiddenError extends DomainError {
  constructor() { super('acesso negado', 'FORBIDDEN'); }
}
export class ConflictError extends DomainError {
  constructor(message: string) { super(message, 'CONFLICT'); }
}
export class NotFoundError extends DomainError {
  constructor(message = 'recurso não encontrado') { super(message, 'NOT_FOUND'); }
}
