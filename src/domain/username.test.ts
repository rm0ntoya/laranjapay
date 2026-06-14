import { describe, it, expect } from 'vitest';
import { normalizeUsername, validateUsername, USERNAME_RESERVED } from './username';

describe('normalizeUsername', () => {
  it('tira @, espaços e baixa pra minúsculo', () => {
    expect(normalizeUsername('  @Ruan_Pablo ')).toBe('ruan_pablo');
  });
});

describe('validateUsername', () => {
  it('aceita válido', () => {
    expect(validateUsername('ruan_pablo')).toEqual({ ok: true });
  });
  it.each(['ab', 'a'.repeat(21), '_ruan', 'ruan_', 'ru__an', 'ruan!', 'Ruan Pablo'])(
    'rejeita inválido: %s', (u) => {
      expect(validateUsername(u).ok).toBe(false);
    });
  it('rejeita reservados', () => {
    for (const r of USERNAME_RESERVED) expect(validateUsername(r).ok).toBe(false);
  });
});
