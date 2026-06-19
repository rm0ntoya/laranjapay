import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser, createCryptoWallet } from '@/test/factories';
import { getOrCreateWallet, requestDeposit, requestWithdraw, convertQuote, convertExecute } from '@/services/crypto-wallet';
import { createMockBspay } from '@/lib/bspay/mock';
import { cryptoWallets, contas } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { getCryptoSaldo } from '@/services/crypto-ledger';

describe('getOrCreateWallet', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria carteira na primeira vez e reusa depois', async () => {
    const { user } = await createUser();
    const w1 = await getOrCreateWallet(testDb, user.id, 'USDT', 'tron');
    const w2 = await getOrCreateWallet(testDb, user.id, 'USDT', 'tron');
    expect(w1.id).toBe(w2.id);
    const all = await testDb.select().from(cryptoWallets).where(eq(cryptoWallets.userId, user.id));
    expect(all).toHaveLength(1);
  });

  it('rejeita par ativo/rede inexistente', async () => {
    const { user } = await createUser();
    await expect(getOrCreateWallet(testDb, user.id, 'BTC', 'tron')).rejects.toThrow();
  });
});

describe('requestDeposit', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('gera endereço via BSPay e persiste na carteira', async () => {
    const { user } = await createUser();
    const bspay = createMockBspay();
    const r = await requestDeposit(testDb, bspay, { userId: user.id, asset: 'USDT', network: 'tron' });
    expect(r.depositAddress).toBeTruthy();
    const [w] = await testDb.select().from(cryptoWallets).where(eq(cryptoWallets.userId, user.id));
    expect(w.depositAddress).toBe(r.depositAddress);
  });
});

describe('requestWithdraw', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('valida endereço errado da rede ANTES de chamar BSPay', async () => {
    const { user } = await createUser();
    await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const bspay = createMockBspay();
    await expect(requestWithdraw(testDb, bspay, {
      userId: user.id, asset: 'USDT', network: 'tron',
      address: '0x52908400098527886E0F7030069857D2E4169EE7',
      amountHuman: '10',
    })).rejects.toThrow();
  });

  it('debita saldo (valor+taxa) e envia via BSPay', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const bspay = createMockBspay();
    const r = await requestWithdraw(testDb, bspay, {
      userId: user.id, asset: 'USDT', network: 'tron',
      address: 'TJYeasTPa6gpEEfYqW8aQurPDoZyz5GbWr', amountHuman: '10',
    });
    expect(r.transacaoId).toBeTruthy();
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n - 10_100_000n);
  });

  it('estorna saldo se BSPay rejeitar', async () => {
    const { user } = await createUser();
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const bspay = createMockBspay({ rejectPayment: true });
    await expect(requestWithdraw(testDb, bspay, {
      userId: user.id, asset: 'USDT', network: 'tron',
      address: 'TJYeasTPa6gpEEfYqW8aQurPDoZyz5GbWr', amountHuman: '10',
    })).rejects.toThrow();
    expect(await getCryptoSaldo(testDb, w.id)).toBe(100_000_000n);
  });
});

describe('conversão cripto->BRL', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('convertQuote devolve cotação simulada', async () => {
    const { user } = await createUser();
    await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const bspay = createMockBspay();
    const q = await convertQuote(testDb, bspay, { userId: user.id, fromAsset: 'USDT', fromNetwork: 'tron', toCurrency: 'BRL', amountHuman: '10' });
    expect(Number(q.toAmount)).toBeGreaterThan(0);
    expect(q.expiresAt).toBeTruthy();
  });

  it('convertExecute move saldo cripto->BRL no ledger', async () => {
    const { user } = await createUser({ saldo: 0 });
    const w = await createCryptoWallet(user.id, { asset: 'USDT', network: 'tron', saldo: 100_000_000n });
    const bspay = createMockBspay();
    await convertExecute(testDb, bspay, { userId: user.id, fromAsset: 'USDT', fromNetwork: 'tron', toCurrency: 'BRL', amountHuman: '10' });
    expect(await getCryptoSaldo(testDb, w.id)).toBe(90_000_000n);
    const [c] = await testDb.select().from(contas).where(eq(contas.userId, user.id));
    expect(c.saldoDisponivelCents).toBeGreaterThan(0);
  });
});

import { requestCryptoCharge } from '@/services/crypto-wallet';
import { cryptoTransactions } from '@/db/schema';

describe('requestCryptoCharge', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('gera endereço com valor esperado e persiste tx pending', async () => {
    const { user } = await createUser();
    const bspay = createMockBspay();
    const r = await requestCryptoCharge(testDb, bspay, {
      userId: user.id, asset: 'BTC', network: 'bitcoin', amountHuman: '0.001', descricao: 'Pedido 1',
    });
    expect(r.address).toBeTruthy();
    expect(r.amountHuman).toBe('0.001');
    const [tx] = await testDb.select().from(cryptoTransactions).where(eq(cryptoTransactions.userId, user.id));
    expect(tx.direcao).toBe('deposit');
    expect(tx.estado).toBe('pending');
    expect(tx.amountBaseUnits).toBe(100_000n);
    expect(tx.address).toBe(r.address);
  });

  it('rejeita valor <= 0', async () => {
    const { user } = await createUser();
    const bspay = createMockBspay();
    await expect(requestCryptoCharge(testDb, bspay, {
      userId: user.id, asset: 'BTC', network: 'bitcoin', amountHuman: '0', descricao: '',
    })).rejects.toThrow();
  });
});
