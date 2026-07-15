import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { lookupPixKey } from '@/services/pix-dict-lookup';
import type { AsaasAddressKeysClient } from '@/lib/payments/asaas/address-keys';

function fakeAsaas(impl: Partial<AsaasAddressKeysClient>): AsaasAddressKeysClient {
  return {
    create: vi.fn(), get: vi.fn(), list: vi.fn(), delete: vi.fn(),
    getPixTransaction: vi.fn(), lookupExternalKey: vi.fn(),
    ...impl,
  } as unknown as AsaasAddressKeysClient;
}

const HIT = { ownerName: 'FULANO', ownerDocument: '***.1-**', bankName: 'Nubank', ispb: '1', keyType: 'EMAIL' };

describe('lookupPixKey', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('encontra e cacheia — 2ª chamada não bate na Asaas', async () => {
    const spy = vi.fn().mockResolvedValue(HIT);
    const asaas = fakeAsaas({ lookupExternalKey: spy });
    const r1 = await lookupPixKey(testDb, asaas, 'a@b.com');
    expect(r1).toMatchObject({ found: true, ownerName: 'FULANO' });
    const r2 = await lookupPixKey(testDb, asaas, 'a@b.com');
    expect(r2).toMatchObject({ found: true });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('11 dígitos: PHONE 404 → tenta CPF → encontra', async () => {
    const spy = vi.fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...HIT, keyType: 'CPF' });
    const asaas = fakeAsaas({ lookupExternalKey: spy });
    const r = await lookupPixKey(testDb, asaas, '02868612679');
    expect(r).toMatchObject({ found: true, keyType: 'CPF' });
    expect(spy).toHaveBeenNthCalledWith(1, '+5502868612679', 'PHONE');
    expect(spy).toHaveBeenNthCalledWith(2, '02868612679', 'CPF');
  });

  it('todos os candidatos 404 → found:false (e cacheia negativo)', async () => {
    const spy = vi.fn().mockResolvedValue(null);
    const asaas = fakeAsaas({ lookupExternalKey: spy });
    expect(await lookupPixKey(testDb, asaas, 'nao@existe.com')).toEqual({ found: false });
    expect(await lookupPixKey(testDb, asaas, 'nao@existe.com')).toEqual({ found: false });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('janela estourada → { found: null, reason: RATE_LIMITED } sem chamar a Asaas', async () => {
    const spy = vi.fn().mockResolvedValue(HIT);
    const asaas = fakeAsaas({ lookupExternalKey: spy });
    for (const k of ['a@1.com', 'a@2.com', 'a@3.com', 'a@4.com']) await lookupPixKey(testDb, asaas, k);
    const r = await lookupPixKey(testDb, asaas, 'a@5.com');
    expect(r).toEqual({ found: null, reason: 'RATE_LIMITED' });
    expect(spy).toHaveBeenCalledTimes(4);
  });

  it('erro de rede da Asaas → { found: null, reason: UNAVAILABLE }', async () => {
    const asaas = fakeAsaas({
      lookupExternalKey: vi.fn().mockRejectedValue(new Error('asaas: GET x falhou (500): boom')),
    });
    expect(await lookupPixKey(testDb, asaas, 'a@b.com')).toEqual({ found: null, reason: 'UNAVAILABLE' });
  });
});
