export const USERNAME_RESERVED = [
  'admin', 'suporte', 'ultrapay', 'laranajapay', 'ajuda', 'root', 'contato',
  'api', 'www', 'system', 'oficial', 'help', 'support',
] as const;

const RE = /^[a-z0-9](?:[a-z0-9_]*[a-z0-9])?$/; // não começa/termina com _

/** trim, remove @ inicial, lowercase. */
export function normalizeUsername(input: string): string {
  return input.trim().replace(/^@+/, '').toLowerCase();
}

export interface ValidationResult { ok: boolean; error?: string }

/** Valida um username JÁ normalizado. */
export function validateUsername(u: string): ValidationResult {
  if (u.length < 3 || u.length > 20) return { ok: false, error: 'use de 3 a 20 caracteres' };
  if (!RE.test(u)) return { ok: false, error: 'use letras, números e _ (sem começar/terminar com _)' };
  if (u.includes('__')) return { ok: false, error: 'não use _ duplicado' };
  if ((USERNAME_RESERVED as readonly string[]).includes(u)) return { ok: false, error: 'nome de usuário reservado' };
  return { ok: true };
}
