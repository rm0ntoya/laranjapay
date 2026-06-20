import { describe, it, expect } from 'vitest';
import { effectiveFieldModes, validateCheckoutFields } from './checkout-fields';

describe('effectiveFieldModes', () => {
  it('repassa os modos tal como configurados, sem entrega digital', () => {
    const r = effectiveFieldModes({ nameFieldMode: 'required', emailFieldMode: 'off', cpfFieldMode: 'optional' });
    expect(r).toEqual({ name: 'required', email: 'off', cpf: 'optional' });
  });

  it('força email para required quando há entrega digital, mesmo configurado como off', () => {
    const r = effectiveFieldModes({ nameFieldMode: 'off', emailFieldMode: 'off', cpfFieldMode: 'off', hasDigitalDelivery: true });
    expect(r.email).toBe('required');
  });

  it('não rebaixa email já required quando há entrega digital', () => {
    const r = effectiveFieldModes({ nameFieldMode: 'off', emailFieldMode: 'required', cpfFieldMode: 'off', hasDigitalDelivery: true });
    expect(r.email).toBe('required');
  });

  it('não afeta nome nem cpf quando há entrega digital', () => {
    const r = effectiveFieldModes({ nameFieldMode: 'optional', emailFieldMode: 'off', cpfFieldMode: 'required', hasDigitalDelivery: true });
    expect(r.name).toBe('optional');
    expect(r.cpf).toBe('required');
  });
});

describe('validateCheckoutFields', () => {
  const offAll = { name: 'off' as const, email: 'off' as const, cpf: 'off' as const };

  it('campos off são ignorados mesmo se vierem preenchidos', () => {
    const r = validateCheckoutFields(offAll, { payerName: 'João', payerEmail: 'joao@x.com', payerCpf: '52998224725' });
    expect(r).toEqual({ payerName: null, payerEmail: null, payerCpf: null });
  });

  it('campo required ausente lança DomainError com código específico', () => {
    expect(() => validateCheckoutFields({ ...offAll, name: 'required' }, {})).toThrow('nome obrigatório');
    try {
      validateCheckoutFields({ ...offAll, name: 'required' }, {});
      throw new Error('deveria ter lançado');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('NAME_REQUIRED');
    }
  });

  it('email required ausente lança EMAIL_REQUIRED', () => {
    try {
      validateCheckoutFields({ ...offAll, email: 'required' }, {});
      throw new Error('deveria ter lançado');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('EMAIL_REQUIRED');
    }
  });

  it('email presente mas mal formado lança INVALID_EMAIL mesmo se optional', () => {
    try {
      validateCheckoutFields({ ...offAll, email: 'optional' }, { payerEmail: 'não-é-email' });
      throw new Error('deveria ter lançado');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('INVALID_EMAIL');
    }
  });

  it('cpf required ausente lança CPF_REQUIRED', () => {
    try {
      validateCheckoutFields({ ...offAll, cpf: 'required' }, {});
      throw new Error('deveria ter lançado');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('CPF_REQUIRED');
    }
  });

  it('cpf presente mas com checksum inválido lança INVALID_CPF mesmo se optional', () => {
    try {
      validateCheckoutFields({ ...offAll, cpf: 'optional' }, { payerCpf: '111.111.111-11' });
      throw new Error('deveria ter lançado');
    } catch (e) {
      expect((e as { code?: string }).code).toBe('INVALID_CPF');
    }
  });

  it('cpf válido com máscara é normalizado (só dígitos) no retorno', () => {
    const r = validateCheckoutFields({ ...offAll, cpf: 'required' }, { payerCpf: '529.982.247-25' });
    expect(r.payerCpf).toBe('52998224725');
  });

  it('payload completo e válido retorna os 3 campos normalizados', () => {
    const r = validateCheckoutFields(
      { name: 'required', email: 'required', cpf: 'required' },
      { payerName: '  Maria  ', payerEmail: 'maria@example.com', payerCpf: '52998224725' }
    );
    expect(r).toEqual({ payerName: 'Maria', payerEmail: 'maria@example.com', payerCpf: '52998224725' });
  });
});
