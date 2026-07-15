import { describe, it, expect } from 'vitest';
import { listEndpoints, getEndpoint } from './endpoints';

describe('endpoints', () => {
  it('lista os 11 endpoints com método, path e scope', () => {
    const list = listEndpoints();
    expect(list).toHaveLength(11);
    const cashin = list.find((e) => e.name === 'cashin');
    expect(cashin).toEqual({
      name: 'cashin',
      method: 'POST',
      path: '/api/v2/transactions/cashin',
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

  it('cashin e cashout documentam o campo wallet opcional e o erro INVALID_WALLET', () => {
    const cashin = getEndpoint('cashin');
    const cashout = getEndpoint('cashout');
    expect(cashin!.requestBody).toHaveProperty('wallet');
    expect(cashin!.requestBody!.wallet).toContain('principal');
    expect(cashin!.requestBody!.wallet).toContain('secundaria');
    expect(cashin!.errors).toContain('INVALID_WALLET');
    expect(cashout!.requestBody).toHaveProperty('wallet');
    expect(cashout!.errors).toContain('INVALID_WALLET');
  });

  it('balance documenta o objeto wallets aninhado em data', () => {
    const balance = getEndpoint('balance');
    const parsed = JSON.parse(balance!.responseExample);
    expect(parsed.data.wallets.principal.label).toBe('PIX Principal');
    expect(parsed.data.wallets.secundaria.label).toBe('PIX Plus');
    expect(typeof parsed.data.wallets.principal.available).toBe('number');
  });

  it('auth_login, auth_refresh e auth_logout não exigem Bearer/Basic Auth', () => {
    for (const name of ['auth_login', 'auth_refresh', 'auth_logout']) {
      const ep = getEndpoint(name);
      expect(ep).toBeDefined();
      expect(ep!.scope).toBeNull();
      expect(ep!.auth.toLowerCase()).toContain('nenhuma');
    }
  });

  it('auth_login documenta os erros do contrato e o shape de user na resposta', () => {
    const login = getEndpoint('auth_login')!;
    expect(login.errors).toEqual(
      expect.arrayContaining(['INVALID_CREDENTIALS', 'TWO_FACTOR_REQUIRED', 'ACCOUNT_SUSPENDED', 'RATE_LIMITED']),
    );
    const parsed = JSON.parse(login.responseExample);
    expect(typeof parsed.access_token).toBe('string');
    expect(typeof parsed.refresh_token).toBe('string');
    expect(parsed.user).toEqual(
      expect.objectContaining({ id: expect.any(String), email: expect.any(String), fullName: expect.any(String), username: expect.any(String) }),
    );
  });

  it('auth_refresh documenta REFRESH_INVALID e retorna novo par de tokens', () => {
    const refresh = getEndpoint('auth_refresh')!;
    expect(refresh.errors).toContain('REFRESH_INVALID');
    const parsed = JSON.parse(refresh.responseExample);
    expect(typeof parsed.access_token).toBe('string');
    expect(typeof parsed.refresh_token).toBe('string');
  });

  it('auth_logout exige refresh_token no body', () => {
    const logout = getEndpoint('auth_logout')!;
    expect(logout.requestBody).toHaveProperty('refresh_token');
  });
});
