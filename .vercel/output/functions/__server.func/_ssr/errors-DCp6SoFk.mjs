class DomainError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
    this.name = "DomainError";
  }
  code;
}
class InsufficientFundsError extends DomainError {
  constructor() {
    super("saldo insuficiente", "INSUFFICIENT_FUNDS");
  }
}
class DailyLimitExceededError extends DomainError {
  constructor() {
    super("limite diário excedido", "DAILY_LIMIT_EXCEEDED");
  }
}
class NotVerifiedError extends DomainError {
  constructor() {
    super("conta não verificada", "NOT_VERIFIED");
  }
}
class SecurityKeyError extends DomainError {
  constructor(message = "chave de segurança inválida") {
    super(message, "SECURITY_KEY_INVALID");
  }
}
class SecurityKeyLockedError extends DomainError {
  constructor() {
    super("chave de segurança bloqueada temporariamente", "SECURITY_KEY_LOCKED");
  }
}
class ForbiddenError extends DomainError {
  constructor() {
    super("acesso negado", "FORBIDDEN");
  }
}
class ConflictError extends DomainError {
  constructor(message) {
    super(message, "CONFLICT");
  }
}
class NotFoundError extends DomainError {
  constructor(message = "recurso não encontrado") {
    super(message, "NOT_FOUND");
  }
}
export {
  ConflictError,
  DailyLimitExceededError,
  DomainError,
  ForbiddenError,
  InsufficientFundsError,
  NotFoundError,
  NotVerifiedError,
  SecurityKeyError,
  SecurityKeyLockedError
};
