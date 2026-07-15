import { describe, it, expect } from 'vitest';
import { parseAsaasPayer } from './api-payer';

describe('parseAsaasPayer', () => {
  it('sem payer no body → ok sem payer', () => {
    expect(parseAsaasPayer({ amount: 10 })).toEqual({ ok: true, payer: undefined });
  });

  it('payer completo → ok com payer normalizado', () => {
    const r = parseAsaasPayer({
      payer: { name: ' Fulano ', cpf_cnpj: '123.456.789-09', email: 'f@x.com', phone: '(47) 99999-9999' },
    });
    expect(r).toEqual({
      ok: true,
      payer: { name: 'Fulano', cpfCnpj: '12345678909', email: 'f@x.com', phone: '47999999999' },
    });
  });

  it('payer parcial (só name) → ASAAS_PAYER_INCOMPLETE', () => {
    const r = parseAsaasPayer({ payer: { name: 'Fulano' } });
    expect(r).toMatchObject({ ok: false, code: 'ASAAS_PAYER_INCOMPLETE' });
  });

  it('payer parcial (só cpf_cnpj) → ASAAS_PAYER_INCOMPLETE', () => {
    const r = parseAsaasPayer({ payer: { cpf_cnpj: '12345678909' } });
    expect(r).toMatchObject({ ok: false, code: 'ASAAS_PAYER_INCOMPLETE' });
  });

  it('cpf_cnpj com tamanho inválido → ASAAS_PAYER_INCOMPLETE', () => {
    const r = parseAsaasPayer({ payer: { name: 'F', cpf_cnpj: '123' } });
    expect(r).toMatchObject({ ok: false, code: 'ASAAS_PAYER_INCOMPLETE' });
  });

  it('payer não-objeto → ASAAS_PAYER_INCOMPLETE', () => {
    expect(parseAsaasPayer({ payer: 'x' })).toMatchObject({ ok: false, code: 'ASAAS_PAYER_INCOMPLETE' });
  });
});
