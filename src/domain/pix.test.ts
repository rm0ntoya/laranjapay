import { describe, it, expect } from 'vitest';
import { maskPixKey } from './pix';

describe('maskPixKey', () => {
  it('masks an email keeping the first char and the domain', () => {
    expect(maskPixKey('joao.silva@example.com', 'email')).toBe('j*********@example.com');
  });

  it('masks a CPF keeping the last 4 digits', () => {
    expect(maskPixKey('52998224725', 'cpf')).toBe('*******4725');
  });

  it('masks a phone keeping the last 4 digits', () => {
    expect(maskPixKey('+5511999998888', 'phone')).toBe('**********8888');
  });

  it('masks a random key keeping the last 4 chars', () => {
    expect(maskPixKey('a1b2c3d4-e5f6-7890-abcd-ef1234567890', 'random')).toBe('********************************7890');
  });

  it('masks a key shorter than 4 chars entirely', () => {
    expect(maskPixKey('abc', 'random')).toBe('***');
  });

  it('handles an email with no domain gracefully', () => {
    expect(maskPixKey('notanemail', 'email')).toBe('**********');
  });
});
