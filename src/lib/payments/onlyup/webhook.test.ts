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

  it('extrai externalId de infoAdicionais (campo merchant do /cob)', () => {
    const body = JSON.stringify({
      pix: [{
        txid: 'txid789',
        endToEndId: 'E...',
        valor: '25.00',
        horario: '2024-01-02T10:00:00Z',
        infoAdicionais: [{ nome: 'ref', valor: 'ext-ref-from-cob' }],
        pagador: { nome: 'Maria', cpf: '98765432100' },
      }],
    });

    const event = parseOnlyUpEvent(body);
    expect(event).not.toBeNull();
    expect(event!.type).toBe('PIX_IN');
    expect(event!.externalId).toBe('ext-ref-from-cob');
    expect(event!.providerRef).toBe('in:txid789');
    expect(event!.status).toBe('paid');
  });

  it('mapeia status DEVOLVIDA como failed no cash-out', () => {
    const body = JSON.stringify({
      idempotencyKey: 'ext-devolvida',
      status: 'DEVOLVIDA',
      endToEndId: 'E111',
    });

    const event = parseOnlyUpEvent(body);
    expect(event).not.toBeNull();
    expect(event!.status).toBe('failed');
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
