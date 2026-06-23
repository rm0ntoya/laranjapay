import { describe, it, expect } from 'vitest';
import { createHmac } from 'node:crypto';
import { validateHmac, parseGgpixEvent } from './webhook';

const secret = 'whsec_test';

function sign(rawBody: string, t: number): string {
  const v1 = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  return `t=${t},v1=${v1}`;
}

describe('validateHmac', () => {
  it('accepts a valid signature within the age window', () => {
    const body = JSON.stringify({ externalId: 'x', status: 'COMPLETE' });
    const t = Math.floor(Date.now() / 1000);
    expect(validateHmac(body, sign(body, t), secret)).toBe(true);
  });

  it('rejects a wrong signature', () => {
    const body = JSON.stringify({ externalId: 'x' });
    const t = Math.floor(Date.now() / 1000);
    expect(validateHmac(body, `t=${t},v1=deadbeef`, secret)).toBe(false);
  });

  it('rejects a replay older than 300s', () => {
    const body = JSON.stringify({ externalId: 'x' });
    const t = Math.floor(Date.now() / 1000) - 301;
    expect(validateHmac(body, sign(body, t), secret)).toBe(false);
  });

  it('rejects a tampered body', () => {
    const body = JSON.stringify({ externalId: 'x', amount: 100 });
    const t = Math.floor(Date.now() / 1000);
    const header = sign(body, t);
    const tampered = JSON.stringify({ externalId: 'x', amount: 999 });
    expect(validateHmac(tampered, header, secret)).toBe(false);
  });

  it('rejects missing or malformed header', () => {
    const body = '{}';
    expect(validateHmac(body, null, secret)).toBe(false);
    expect(validateHmac(body, 'garbage', secret)).toBe(false);
    expect(validateHmac(body, 't=123', secret)).toBe(false);
  });
});

describe('parseGgpixEvent', () => {
  it('parses a PIX_IN paid event with payer counterparty', () => {
    const body = JSON.stringify({
      transactionId: 'tx-1',
      externalId: 'cob-1',
      type: 'PIX_IN',
      status: 'COMPLETE',
      amount: 10000,
      netAmount: 9901,
      gatewayFee: 99,
      endToEndId: 'E1',
      payer: { name: 'Pagador', document: '111', bankName: 'Banco A' },
    });
    expect(parseGgpixEvent(body)).toEqual({
      externalId: 'cob-1',
      providerRef: 'tx-1',
      type: 'PIX_IN',
      status: 'paid',
      gatewayFeeCents: 99,
      netAmountCents: 9901,
      endToEndId: 'E1',
      counterparty: { name: 'Pagador', document: '111', bankName: 'Banco A' },
      failureReason: undefined,
    });
  });

  it('parses a PIX_OUT failed event with failureReason and recipient', () => {
    const body = JSON.stringify({
      transactionId: 'tx-2',
      externalId: 'out-1',
      type: 'PIX_OUT',
      status: 'FAILED',
      failureReason: 'chave inexistente',
      recipient: { name: 'Dest', document: '222', bankName: 'Banco B' },
    });
    const ev = parseGgpixEvent(body)!;
    expect(ev.type).toBe('PIX_OUT');
    expect(ev.status).toBe('failed');
    expect(ev.failureReason).toBe('chave inexistente');
    expect(ev.counterparty).toEqual({ name: 'Dest', document: '222', bankName: 'Banco B' });
  });

  it('returns null on malformed JSON', () => {
    expect(parseGgpixEvent('{not json')).toBeNull();
    expect(parseGgpixEvent('')).toBeNull();
  });

  it('returns null when externalId is missing', () => {
    expect(parseGgpixEvent(JSON.stringify({ status: 'COMPLETE' }))).toBeNull();
  });
});
