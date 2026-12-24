export class DomainError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = 'DomainError';
  }
}
// Nomes de provedor (onlyup/ggpix/asaas) NUNCA podem chegar ao usuário final — vocabulário
// público é principal/secundária/terciária (mesmo usado na API v2 e no dashboard).
export const PUBLIC_WALLET_LABEL: Record<string, string> = {
  onlyup: 'principal',
  ggpix: 'secundária',
  asaas: 'terciária',
  efi: 'temporária',
};

export class InsufficientFundsError extends DomainError {
  constructor(wallet?: string) {
    const label = wallet ? (PUBLIC_WALLET_LABEL[wallet] ?? 'selecionada') : undefined;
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
