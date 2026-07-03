import { describe, it, expect, beforeEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import { signUnsubscribeToken, verifyUnsubscribeToken } from './unsubscribe-token';

describe('unsubscribe-token', () => {
  beforeEach(() => {
    process.env.SESSION_SECRET = 'x'.repeat(40);
  });

  it('gera um token que verifica de volta pro mesmo userId', () => {
    const userId = randomUUID();
    const token = signUnsubscribeToken(userId);
    expect(verifyUnsubscribeToken(token)).toBe(userId);
  });

  it('rejeita token com assinatura adulterada', () => {
    const userId = randomUUID();
    const token = signUnsubscribeToken(userId);
    const [id, sig] = token.split('.');
    const tampered = `${id}.${sig.slice(0, -2)}${sig.slice(-2) === 'aa' ? 'bb' : 'aa'}`;
    expect(verifyUnsubscribeToken(tampered)).toBeNull();
  });

  it('rejeita token com userId trocado (assinatura não bate pro novo userId)', () => {
    const userId = randomUUID();
    const otherUserId = randomUUID();
    const token = signUnsubscribeToken(userId);
    const [, sig] = token.split('.');
    const forged = `${otherUserId}.${sig}`;
    expect(verifyUnsubscribeToken(forged)).toBeNull();
  });

  it('rejeita token malformado (sem separador, vazio, lixo)', () => {
    expect(verifyUnsubscribeToken('')).toBeNull();
    expect(verifyUnsubscribeToken('sem-separador')).toBeNull();
    expect(verifyUnsubscribeToken('.')).toBeNull();
    expect(verifyUnsubscribeToken('lixo-completamente-invalido')).toBeNull();
  });

  it('dois tokens pro mesmo userId são idênticos (determinístico, sem estado)', () => {
    const userId = randomUUID();
    expect(signUnsubscribeToken(userId)).toBe(signUnsubscribeToken(userId));
  });
});
