import { describe, it, expect } from 'vitest';
import { listEndpoints, getEndpoint } from './endpoints';

describe('endpoints', () => {
  it('lista os 6 endpoints com método, path e scope', () => {
    const list = listEndpoints();
    expect(list).toHaveLength(6);
    const cashin = list.find((e) => e.name === 'cashin');
    expect(cashin).toEqual({
      name: 'cashin',
      method: 'POST',
      path: '/v2/transactions/cashin',
      scope: 'pix.receive',
      summary: 'Cria cobrança PIX (gera QR code) para receber pagamento.',
    });
    expect(Object.keys(cashin!)).toEqual(['name', 'method', 'path', 'scope', 'summary']);
  });

  it('get_endpoint retorna detalhes completos do cashout, incluindo headers de assinatura', () => {
    const cashout = getEndpoint('cashout');
    expect(cashout).toBeDefined();
    expect(cashout!.scope).toBe('pix.send');
    expect(cashout!.auth).toContain('X-Signature');
    expect(cashout!.auth).toContain('Bearer access_token');
    expect(cashout!.errors).toContain('INSUFFICIENT_FUNDS');
  });

  it('get_endpoint retorna undefined pra nome inexistente', () => {
    expect(getEndpoint('nao_existe')).toBeUndefined();
  });

  it('oauth_token não exige scope (usa Basic Auth)', () => {
    const token = getEndpoint('oauth_token');
    expect(token!.scope).toBeNull();
    expect(token!.auth).toContain('Basic');
  });
});
