import { describe, it, expect } from 'vitest';
import { maskPixKey, detectPixKeyType, pixKeyLookupCandidates, isAmbiguousPixKey } from './pix';

describe('detectPixKeyType', () => {
  it('e-mail', () => { expect(detectPixKeyType('ana@email.com')).toBe('email'); });
  it('CPF (11 dígitos)', () => { expect(detectPixKeyType('111.444.777-35')).toBe('cpf'); });
  it('CNPJ (14 dígitos)', () => { expect(detectPixKeyType('11.222.333/0001-81')).toBe('cnpj'); });
  it('telefone +55', () => { expect(detectPixKeyType('+5511988771200')).toBe('phone'); });
  it('telefone com DDD', () => { expect(detectPixKeyType('(11) 98877-1200')).toBe('phone'); });
  it('chave aleatória (UUID)', () => { expect(detectPixKeyType('a1b2c3d4-e5f6-7890-abcd-ef1234567890')).toBe('random'); });
});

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

describe('pixKeyLookupCandidates', () => {
  it('email → 1 candidato EMAIL', () => {
    expect(pixKeyLookupCandidates('a@b.com')).toEqual([{ type: 'EMAIL', key: 'a@b.com' }]);
  });
  it('uuid → 1 candidato EVP', () => {
    const k = '1282747f-7529-47d9-b1d0-d81a510ddfe2';
    expect(pixKeyLookupCandidates(k)).toEqual([{ type: 'EVP', key: k }]);
  });
  it('cnpj (14 díg) → 1 candidato CNPJ só com dígitos', () => {
    expect(pixKeyLookupCandidates('12.345.678/0001-95')).toEqual([{ type: 'CNPJ', key: '12345678000195' }]);
  });
  it('11 dígitos ambíguos → PHONE (+55) primeiro, depois CPF', () => {
    expect(pixKeyLookupCandidates('02868612679')).toEqual([
      { type: 'PHONE', key: '+5502868612679' },
      { type: 'CPF', key: '02868612679' },
    ]);
  });
  it('telefone com +55 explícito → só PHONE', () => {
    expect(pixKeyLookupCandidates('+5531999998888')).toEqual([{ type: 'PHONE', key: '+5531999998888' }]);
  });
  it('10 dígitos (fixo sem 9) → só PHONE', () => {
    expect(pixKeyLookupCandidates('3133334444')).toEqual([{ type: 'PHONE', key: '+553133334444' }]);
  });
  it('11 dígitos com preferred CPF → CPF primeiro, PHONE de fallback', () => {
    expect(pixKeyLookupCandidates('02868612679', 'CPF')).toEqual([
      { type: 'CPF', key: '02868612679' },
      { type: 'PHONE', key: '+5502868612679' },
    ]);
  });
  it('preferred é ignorado em chave não-ambígua (email)', () => {
    expect(pixKeyLookupCandidates('ana@email.com', 'CPF')).toEqual([{ type: 'EMAIL', key: 'ana@email.com' }]);
  });
});

describe('isAmbiguousPixKey', () => {
  it('11 dígitos sem formatação → ambígua', () => {
    expect(isAmbiguousPixKey('02868612679')).toBe(true);
  });
  it('CPF formatado (pontos/traço) ainda é ambíguo — dígitos são os mesmos', () => {
    expect(isAmbiguousPixKey('028.686.126-79')).toBe(true);
  });
  it('telefone com +55 → não ambígua', () => {
    expect(isAmbiguousPixKey('+5531999998888')).toBe(false);
  });
  it('email, uuid, cnpj, 10 dígitos → não ambíguas', () => {
    expect(isAmbiguousPixKey('ana@email.com')).toBe(false);
    expect(isAmbiguousPixKey('a1b2c3d4-e5f6-7890-abcd-ef1234567890')).toBe(false);
    expect(isAmbiguousPixKey('12345678000195')).toBe(false);
    expect(isAmbiguousPixKey('3133334444')).toBe(false);
  });
});
