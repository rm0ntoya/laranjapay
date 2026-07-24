import { describe, it, expect } from 'vitest';
import { slugify } from './scripts';

describe('slugify', () => {
  it('kebab-caseia e remove acento', () => {
    expect(slugify('Automação de Vendas!')).toBe('automacao-de-vendas');
  });
  it('colapsa separadores e apara hífens das pontas', () => {
    expect(slugify('  --Bot   de   Cobrança-- ')).toBe('bot-de-cobranca');
  });
  it('limita a 60 chars', () => {
    expect(slugify('a'.repeat(100)).length).toBe(60);
  });
  it('fallback quando vazio/sem alfanumérico', () => {
    expect(slugify('!!! ###')).toBe('script');
    expect(slugify('')).toBe('script');
  });
});
