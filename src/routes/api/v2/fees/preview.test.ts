import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { createApp, issueToken } from '@/services/api-apps';
import { signMobileAccessToken } from '@/services/mobile-auth';
import { setWalletFeeConfig } from '@/services/fee';
import { cashInFace, cashInNet, cashOut } from '@/domain/fee/fee-engine';
import { Route } from './preview';

const ENC_KEY = 'a'.repeat(64);

const handlers = Route.options.server!.handlers as unknown as { POST: (ctx: { request: Request }) => Promise<Response> };
const POST = handlers.POST;

function req(body: unknown, token?: string) {
  return new Request('http://localhost/api/v2/fees/preview', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

const CASH_IN = { percentBps: 300, fixedCents: 100 };
const CASH_OUT = { percentBps: 250, fixedCents: 75 };
const ZERO = { percentBps: 0, fixedCents: 0 };

async function setup() {
  const { user } = await createUser({});
  const token = await signMobileAccessToken(user.id);
  await setWalletFeeConfig(testDb, 'onlyup', {
    cashIn: CASH_IN, cashOut: CASH_OUT, supplierCashIn: ZERO, supplierCashOut: ZERO,
  });
  return { user, token };
}

describe('POST /api/v2/fees/preview', () => {
  beforeAll(async () => {
    await ensureMigrated();
    process.env.MOBILE_JWT_SECRET = 'test-mobile-jwt-secret-not-for-prod-use-only-in-tests';
    process.env.APP_ENCRYPTION_KEY = ENC_KEY;
  });
  beforeEach(async () => { await truncateAll(); });

  it('401 sem token de autenticação', async () => {
    const res = await POST({ request: req({ amount: 100, wallet: 'onlyup', direction: 'cashin' }) });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('UNAUTHORIZED');
  });

  it('403 quando autenticado via token de API app (não é fluxo mobile)', async () => {
    const { user } = await createUser({});
    const { app, clientSecret } = await createApp(testDb, { userId: user.id, name: 'App', scopes: [] });
    const { accessToken } = await issueToken(testDb, app.clientId, clientSecret);
    const res = await POST({ request: req({ amount: 100, wallet: 'onlyup', direction: 'cashin' }, accessToken) });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('FORBIDDEN');
  });

  it('422 INVALID_AMOUNT quando amount ausente ou não positivo', async () => {
    const { token } = await setup();
    const res1 = await POST({ request: req({ wallet: 'onlyup', direction: 'cashin' }, token) });
    expect(res1.status).toBe(422);
    expect((await res1.json()).error).toBe('INVALID_AMOUNT');

    const res2 = await POST({ request: req({ amount: -5, wallet: 'onlyup', direction: 'cashin' }, token) });
    expect(res2.status).toBe(422);
    expect((await res2.json()).error).toBe('INVALID_AMOUNT');
  });

  it('422 INVALID_DIRECTION quando direction inválida', async () => {
    const { token } = await setup();
    const res = await POST({ request: req({ amount: 100, direction: 'invalid' }, token) });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('INVALID_DIRECTION');
  });

  it('422 INVALID_WALLET quando wallet inválida', async () => {
    const { token } = await setup();
    const res = await POST({ request: req({ amount: 100, direction: 'cashin', wallet: 'bogus' }, token) });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('INVALID_WALLET');
  });

  it('422 INVALID_FEE_MODE quando fee_mode inválido', async () => {
    const { token } = await setup();
    const res = await POST({ request: req({ amount: 100, direction: 'cashin', fee_mode: 'bogus' }, token) });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('INVALID_FEE_MODE');
  });

  it('cashin, fee_mode default (absorb) — bate numericamente com cashInFace', async () => {
    const { token } = await setup();
    const res = await POST({ request: req({ amount: 100, wallet: 'onlyup', direction: 'cashin' }, token) });
    expect(res.status).toBe(200);
    const body = await res.json();

    const expected = cashInFace(10000, CASH_IN);
    expect(body.success).toBe(true);
    expect(body.fee).toBeCloseTo(expected.feeCents / 100, 5);
    expect(body.net).toBeCloseTo(expected.netCreditCents / 100, 5);
    expect(body.payer_pays).toBeCloseTo(expected.payerPaysCents / 100, 5);
    // Sanity numérica direta: 10000 * 300/10000 + 100 = 400 centavos de taxa
    expect(expected.feeCents).toBe(400);
    expect(body.fee).toBe(4.0);
    expect(body.payer_pays).toBe(100);
    expect(body.net).toBe(96);
  });

  it('cashin, fee_mode=pass — bate numericamente com cashInNet (payer paga mais, net = valor de face)', async () => {
    const { token } = await setup();
    const res = await POST({ request: req({ amount: 100, wallet: 'onlyup', direction: 'cashin', fee_mode: 'pass' }, token) });
    expect(res.status).toBe(200);
    const body = await res.json();

    const expected = cashInNet(10000, CASH_IN);
    expect(body.fee).toBeCloseTo(expected.feeCents / 100, 5);
    expect(body.net).toBeCloseTo(expected.netCreditCents / 100, 5);
    expect(body.payer_pays).toBeCloseTo(expected.payerPaysCents / 100, 5);
    // net deve ser o valor de face pedido (100), payer paga mais que 100 pra cobrir a taxa
    expect(body.net).toBe(100);
    expect(body.payer_pays).toBeGreaterThan(100);
  });

  it('cashout — bate numericamente com cashOut (net = valor informado, payer_pays = valor + taxa)', async () => {
    const { token } = await setup();
    const res = await POST({ request: req({ amount: 100, wallet: 'onlyup', direction: 'cashout' }, token) });
    expect(res.status).toBe(200);
    const body = await res.json();

    const expected = cashOut(10000, CASH_OUT);
    expect(body.fee).toBeCloseTo(expected.feeCents / 100, 5);
    expect(body.net).toBeCloseTo(expected.amountCents / 100, 5);
    expect(body.payer_pays).toBeCloseTo(expected.totalDebitCents / 100, 5);
    // Sanity numérica direta: 10000 * 250/10000 + 75 = 325 centavos de taxa
    expect(expected.feeCents).toBe(325);
    expect(body.fee).toBe(3.25);
    expect(body.net).toBe(100);
    expect(body.payer_pays).toBe(103.25);
  });

  it('usa a taxa configurada por usuário (override) em vez da global da wallet', async () => {
    const { user, token } = await setup();
    const { setUserFees } = await import('@/services/fee');
    await setUserFees(testDb, user.id, 'onlyup', { cashInPercentBps: 0, cashInFixedCents: 0 });
    const res = await POST({ request: req({ amount: 100, wallet: 'onlyup', direction: 'cashin' }, token) });
    const body = await res.json();
    expect(body.fee).toBe(0);
    expect(body.net).toBe(100);
  });

  it('respeita a wallet informada — ggpix com taxa diferente da onlyup', async () => {
    const { token } = await setup();
    await setWalletFeeConfig(testDb, 'ggpix', {
      cashIn: { percentBps: 1000, fixedCents: 0 }, cashOut: ZERO, supplierCashIn: ZERO, supplierCashOut: ZERO,
    });
    const res = await POST({ request: req({ amount: 100, wallet: 'ggpix', direction: 'cashin' }, token) });
    const body = await res.json();
    // 10000 * 1000/10000 = 1000 centavos = R$10
    expect(body.fee).toBe(10);
  });
});
