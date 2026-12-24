import { describe, it, expect } from 'vitest';
import {
  isValidCPF,
  isValidCNPJ,
  validateDocument,
  formatCPF,
  formatCNPJ,
  maskDocument,
  formatDocumentProgressive,
} from './document-validation';

describe('isValidCPF', () => {
  it('aceita CPF válido conhecido', () => {
    expect(isValidCPF('529.982.247-25')).toBe(true);
    expect(isValidCPF('52998224725')).toBe(true);
  });
  it('rejeita dígito verificador errado', () => {
    expect(isValidCPF('529.982.247-26')).toBe(false);
  });
  it('rejeita sequência de dígitos repetidos', () => {
    expect(isValidCPF('111.111.111-11')).toBe(false);
    expect(isValidCPF('000.000.000-00')).toBe(false);
  });
  it('rejeita tamanho errado', () => {
    expect(isValidCPF('123')).toBe(false);
  });
});

describe('isValidCNPJ', () => {
  it('aceita CNPJ válido conhecido', () => {
    expect(isValidCNPJ('11.222.333/0001-81')).toBe(true);
  });
  it('rejeita dígito verificador errado', () => {
    expect(isValidCNPJ('11.222.333/0001-82')).toBe(false);
  });
  it('rejeita sequência de dígitos repetidos', () => {
    expect(isValidCNPJ('11.111.111/1111-11')).toBe(false);
  });
});

describe('validateDocument', () => {
  it('detecta CPF pelo tamanho', () => {
    expect(validateDocument('52998224725')).toEqual({ kind: 'cpf', valid: true, digits: '52998224725' });
  });
  it('detecta CNPJ pelo tamanho', () => {
    expect(validateDocument('11222333000181').kind).toBe('cnpj');
    expect(validateDocument('11222333000181').valid).toBe(true);
  });
  it('marca tamanho inválido', () => {
    expect(validateDocument('123').kind).toBe('invalid_length');
  });
});

describe('formatCPF / formatCNPJ', () => {
  it('formata CPF completo', () => {
    expect(formatCPF('52998224725')).toBe('529.982.247-25');
  });
  it('formata CNPJ completo', () => {
    expect(formatCNPJ('11222333000181')).toBe('11.222.333/0001-81');
  });
});

describe('formatDocumentProgressive', () => {
  it('vazio fica vazio — sem pontuação órfã', () => {
    expect(formatDocumentProgressive('')).toBe('');
  });
  it('formata progressivamente sem separador sobrando à frente', () => {
    expect(formatDocumentProgressive('5')).toBe('5');
    expect(formatDocumentProgressive('529')).toBe('529');
    expect(formatDocumentProgressive('5299')).toBe('529.9');
    expect(formatDocumentProgressive('529982247')).toBe('529.982.247');
  });
});

describe('maskDocument', () => {
  it('mascara CPF mantendo miolo, escondendo início/fim', () => {
    expect(maskDocument('52998224725')).toBe('***.982.247-**');
  });
  it('mascara CNPJ mantendo miolo', () => {
    expect(maskDocument('11222333000181')).toBe('**.222.333/****-81');
  });
});
