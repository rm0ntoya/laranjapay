import { describe, it, expect, vi } from 'vitest';
import { deriveIdEnvio, createEfiSendPix } from './send-pix';
import { createEfiProvider } from './provider';
import type { EfiSendPixClient } from './send-pix';

describe('efi send-pix / provider cash-out', () => {
  it('deriveIdEnvio é determinístico e respeita 1-35 chars alfanuméricos', () => {
    const uuid = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
    const a = deriveIdEnvio(uuid);
    const b = deriveIdEnvio(uuid);
    expect(a).toBe(b);                       // estável entre chamadas (retry seguro)
    expect(a).toMatch(/^[A-Za-z0-9]{1,35}$/); // formato aceito pela Efí
    expect(a).toBe('3f2504e04f8941d39a0c0305e82c3301'); // 32 hex, hífens removidos
  });

  it('sendPix chama PUT /v3/gn/pix/:idEnvio com valor em reais decimais e as chaves corretas', async () => {
    let seenUrl = '';
    let seenBody: Record<string, unknown> = {};
    const client = createEfiSendPix({
      clientId: 'c', clientSecret: 's', pfxBase64: '', sandbox: true,
      fetchImpl: (async (url: string, init: RequestInit) => {
        // auth token + a chamada de envio passam pelo mesmo fetch mTLS (Efí exige cert em ambas)
        if (String(url).includes('/oauth/token')) {
          return new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 });
        }
        seenUrl = String(url);
        seenBody = JSON.parse(String(init.body));
        return new Response(JSON.stringify({ idEnvio: 'ID-ABC', e2eId: 'E2E-9', status: 'REALIZADO' }), { status: 200 });
      }) as unknown as typeof fetch,
    });
    const r = await client.sendPix({ idEnvio: 'ID-ABC', amountCents: 5000, payerKey: 'minha-evp', destinationKey: 'destino@x.com' });
    expect(seenUrl).toContain('/v3/gn/pix/ID-ABC');
    expect(seenBody).toMatchObject({
      valor: '50.00',
      pagador: { chave: 'minha-evp' },
      favorecido: { chavePix: 'destino@x.com' },
    });
    expect(r.status).toBe('REALIZADO');
    expect(r.e2eId).toBe('E2E-9');
  });

  it('IDEMPOTÊNCIA cash-out: mesma transação (mesmo externalId) => mesmo idEnvio, NÃO envia 2x lógicos', async () => {
    const calls: string[] = [];
    const fake: EfiSendPixClient = {
      sendPix: vi.fn(async (i) => {
        calls.push(i.idEnvio);
        return { idEnvio: i.idEnvio, e2eId: 'E2E', status: 'EM_PROCESSAMENTO' };
      }),
    };
    const provider = createEfiProvider({
      clientId: 'c', clientSecret: 's', pfxBase64: '', sandbox: true, payerKey: 'minha-evp', sendPixClient: fake,
    });
    const externalId = 'txn-uuid-1234';
    await provider.cashOut({ amountCents: 5000, externalId, pixKey: 'k', pixKeyType: 'EVP', recipientName: 'x' });
    await provider.cashOut({ amountCents: 5000, externalId, pixKey: 'k', pixKeyType: 'EVP', recipientName: 'x' });
    // dois retries da MESMA transação -> idEnvio idêntico -> a Efí dedupe do lado dela.
    expect(calls).toEqual([deriveIdEnvio(externalId), deriveIdEnvio(externalId)]);
    expect(new Set(calls).size).toBe(1);
  });

  it('mapEfiStatus: só REALIZADO=paid; falha explícita=failed; resto=pending (nunca assume sucesso)', async () => {
    const mk = (status: string) => ({
      sendPix: async () => ({ idEnvio: 'i', e2eId: null, status }),
    } as EfiSendPixClient);
    const base = { clientId: 'c', clientSecret: 's', pfxBase64: '', sandbox: true, payerKey: 'p' };
    const out = async (status: string) =>
      (await createEfiProvider({ ...base, sendPixClient: mk(status) })
        .cashOut({ amountCents: 100, externalId: 'e', pixKey: 'k', pixKeyType: 'EVP' })).status;
    expect(await out('REALIZADO')).toBe('paid');
    expect(await out('EM_PROCESSAMENTO')).toBe('pending');
    expect(await out('DEVOLVIDO')).toBe('failed');
    expect(await out('COISA_DESCONHECIDA')).toBe('pending');
  });

  it('cashIn/getBalance lançam DomainError claro (Efí não gera cobrança direta)', async () => {
    const provider = createEfiProvider({
      clientId: 'c', clientSecret: 's', pfxBase64: '', sandbox: true, payerKey: 'p',
      sendPixClient: { sendPix: async () => ({ idEnvio: 'i', e2eId: null, status: null }) },
    });
    await expect(provider.cashIn({ amountCents: 100, externalId: 'e', description: '', payer: { name: 'a', document: 'b' } }))
      .rejects.toThrow(/chave PIX temporária/);
    await expect(provider.getBalance()).rejects.toThrow(/chave PIX temporária/);
  });
});
