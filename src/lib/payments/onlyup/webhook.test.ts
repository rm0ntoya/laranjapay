import { describe, it, expect } from 'vitest';
import { validateOnlyUpHeader, parseOnlyUpEvent } from './webhook';

describe('validateOnlyUpHeader', () => {
  it('aprova quando header correto está presente', () => {
    expect(validateOnlyUpHeader(
      { 'x-onlyup-secret': 'my-secret' },
      'x-onlyup-secret',
      'my-secret',
    )).toBe(true);
  });

  it('rejeita header ausente', () => {
    expect(validateOnlyUpHeader({}, 'x-onlyup-secret', 'my-secret')).toBe(false);
  });

  it('rejeita valor incorreto', () => {
    expect(validateOnlyUpHeader(
      { 'x-onlyup-secret': 'wrong' },
      'x-onlyup-secret',
      'my-secret',
    )).toBe(false);
  });
});

describe('parseOnlyUpEvent', () => {
  it('parseia evento cash-in (padrão BACEN)', () => {
    const body = JSON.stringify({
      pix: [{
        txid: 'abc123',
        endToEndId: 'E...',
        valor: '10.50',
        horario: '2024-01-01T12:00:00Z',
        infoPagador: 'ref:my-external-id',
        pagador: { nome: 'João', cpf: '12345678900' },
      }],
    });

    const event = parseOnlyUpEvent(body);
    expect(event).not.toBeNull();
    expect(event!.type).toBe('PIX_IN');
    expect(event!.externalId).toBe('my-external-id');
    expect(event!.providerRef).toBe('in:abc123');
    expect(event!.status).toBe('paid');
  });

  it('parseia evento cash-out', () => {
    const body = JSON.stringify({
      idempotencyKey: 'ext-456',
      status: 'CONCLUIDA',
      endToEndId: 'E999',
    });

    const event = parseOnlyUpEvent(body);
    expect(event).not.toBeNull();
    expect(event!.type).toBe('PIX_OUT');
    expect(event!.externalId).toBe('ext-456');
    expect(event!.status).toBe('paid');
  });

  it('retorna null em JSON inválido', () => {
    expect(parseOnlyUpEvent('not json')).toBeNull();
  });
});
