import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { setWalletSettings } from '@/services/platform-settings';
import { criarLink, atualizarLink, criarBoletoCheckout, getCheckoutStatus } from './payment-link';
import { linkPayments, boletoCobrancas } from '@/db/schema';
import type { AsaasBoletoClient, AsaasBoletoInput, AsaasBoletoResult } from '@/lib/payments/asaas/boleto';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';

function fakeBoletoClient(): AsaasBoletoClient & { calls: { create: AsaasBoletoInput[] } } {
  const calls = { create: [] as AsaasBoletoInput[] };
  let seq = 0;
  return {
    calls,
    async create(input: AsaasBoletoInput): Promise<AsaasBoletoResult> {
      calls.create.push(input);
      seq += 1;
      return {
        paymentId: `pay_fake_${seq}`,
        bankSlipUrl: `https://fake.local/b/${seq}`,
        invoiceUrl: `https://fake.local/i/${seq}`,
        status: 'PENDING',
      };
    },
    async getIdentificationField(paymentId: string) {
      return { identificationField: `field-${paymentId}`, barCode: `bar-${paymentId}`, nossoNumero: `nn-${paymentId}` };
    },
    async getPixQrCode() {
      return { encodedImage: "aW1n", payload: "pix-copia-e-cola" };
    },
    async cancel() {},
  };
}

function fakeCustomersClient(): AsaasCustomersClient {
  let seq = 0;
  return {
    async create() {
      seq += 1;
      return `cus_fake_${seq}`;
    },
    async find() {
      return null;
    },
  };
}

describe('payment-link + boleto (Task 13)', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
  });

  describe('acceptsBoleto exige carteira asaas', () => {
    it('rejeita criarLink com acceptsBoleto=true e wallet padrão (onlyup)', async () => {
      const { user } = await createUser({});
      await expect(
        criarLink(testDb, {
          userId: user.id,
          title: 'X',
          planos: [{ name: null, priceMode: 'fixed', amountCents: 5000, deliveryType: 'none' }],
          acceptsBoleto: true,
        }),
      ).rejects.toMatchObject({ code: 'BOLETO_REQUIRES_ASAAS' });
    });

    it('rejeita criarLink com acceptsBoleto=true e wallet=ggpix', async () => {
      const { user } = await createUser({});
      await expect(
        criarLink(testDb, {
          userId: user.id,
          title: 'X',
          planos: [{ name: null, priceMode: 'fixed', amountCents: 5000, deliveryType: 'none' }],
          wallet: 'ggpix',
          acceptsBoleto: true,
        }),
      ).rejects.toMatchObject({ code: 'BOLETO_REQUIRES_ASAAS' });
    });

    it('aceita criarLink com acceptsBoleto=true e wallet=asaas', async () => {
      const { user } = await createUser({});
      const { link: l } = await criarLink(testDb, {
        userId: user.id,
        title: 'X',
        planos: [{ name: null, priceMode: 'fixed', amountCents: 5000, deliveryType: 'none' }],
        wallet: 'asaas',
        acceptsBoleto: true,
      });
      expect(l.acceptsBoleto).toBe(true);
      expect(l.wallet).toBe('asaas');
    });

    it('rejeita atualizarLink ligando acceptsBoleto num link com wallet onlyup', async () => {
      const { user } = await createUser({});
      const { link: l } = await criarLink(testDb, {
        userId: user.id,
        title: 'X',
        planos: [{ name: null, priceMode: 'fixed', amountCents: 5000, deliveryType: 'none' }],
      });
      await expect(
        atualizarLink(testDb, { userId: user.id, id: l.id, acceptsBoleto: true }),
      ).rejects.toMatchObject({ code: 'BOLETO_REQUIRES_ASAAS' });
    });

    it('permite atualizarLink ligando acceptsBoleto junto com wallet=asaas na mesma chamada', async () => {
      const { user } = await createUser({});
      const { link: l } = await criarLink(testDb, {
        userId: user.id,
        title: 'X',
        planos: [{ name: null, priceMode: 'fixed', amountCents: 5000, deliveryType: 'none' }],
      });
      const updated = await atualizarLink(testDb, {
        userId: user.id,
        id: l.id,
        wallet: 'asaas',
        acceptsBoleto: true,
      });
      expect(updated.link.wallet).toBe('asaas');
      expect(updated.link.acceptsBoleto).toBe(true);
    });
  });

  describe('criarBoletoCheckout', () => {
    async function criarLinkComBoleto(userId: string, overrides: Partial<Parameters<typeof criarLink>[1]> = {}) {
      return criarLink(testDb, {
        userId,
        title: 'Produto Boleto',
        planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
        wallet: 'asaas',
        acceptsBoleto: true,
        ...overrides,
      });
    }

    it('cria boleto_cobrancas + link_payments com boletoCobrancaId (não cobrancaId)', async () => {
      const { user } = await createUser({});
      const { link: l, planos } = await criarLinkComBoleto(user.id);
      const boletoClient = fakeBoletoClient();
      const customersClient = fakeCustomersClient();

      const r = await criarBoletoCheckout(testDb, boletoClient, customersClient, {
        slug: l.slug,
        planId: planos[0].id,
        payerName: 'Fulano Comprador',
        payerCpf: '529.982.247-25',
        postbackUrl: 'https://app.example/api/webhook/ggpix',
      });

      expect(r.boletoId).toBeTruthy();
      expect(boletoClient.calls.create).toHaveLength(1);

      const [boleto] = await testDb.select().from(boletoCobrancas).where(eq(boletoCobrancas.id, r.boletoId));
      expect(boleto).toBeTruthy();
      expect(boleto.valorCents).toBe(10000);

      const [lp] = await testDb.select().from(linkPayments).where(eq(linkPayments.boletoCobrancaId, r.boletoId));
      expect(lp).toBeTruthy();
      expect(lp.cobrancaId).toBeNull();
      expect(lp.boletoCobrancaId).toBe(r.boletoId);
      expect(lp.grossAmountCents).toBe(10000);
      expect(lp.payerName).toBe('Fulano Comprador');
      expect(lp.payerCpf).toBe('52998224725');

      const status = await getCheckoutStatus(testDb, r.boletoId);
      expect(status.status).toBe('pending');
    });

    it('rejeita checkout de boleto sem CPF do pagador', async () => {
      const { user } = await createUser({});
      const { link: l, planos } = await criarLinkComBoleto(user.id);
      const boletoClient = fakeBoletoClient();
      const customersClient = fakeCustomersClient();

      await expect(
        criarBoletoCheckout(testDb, boletoClient, customersClient, {
          slug: l.slug,
          planId: planos[0].id,
          payerName: 'Fulano Comprador',
          postbackUrl: 'https://app.example/api/webhook/ggpix',
        }),
      ).rejects.toThrow();
      expect(boletoClient.calls.create).toHaveLength(0);
    });

    it('rejeita checkout de boleto sem nome do pagador', async () => {
      const { user } = await createUser({});
      const { link: l, planos } = await criarLinkComBoleto(user.id);
      const boletoClient = fakeBoletoClient();
      const customersClient = fakeCustomersClient();

      await expect(
        criarBoletoCheckout(testDb, boletoClient, customersClient, {
          slug: l.slug,
          planId: planos[0].id,
          payerCpf: '529.982.247-25',
          postbackUrl: 'https://app.example/api/webhook/ggpix',
        }),
      ).rejects.toThrow();
    });

    it('rejeita checkout de boleto quando o link não aceita boleto', async () => {
      const { user } = await createUser({});
      const { link: l, planos } = await criarLink(testDb, {
        userId: user.id,
        title: 'Só PIX',
        planos: [{ name: null, priceMode: 'fixed', amountCents: 10000, deliveryType: 'none' }],
      });
      const boletoClient = fakeBoletoClient();
      const customersClient = fakeCustomersClient();

      await expect(
        criarBoletoCheckout(testDb, boletoClient, customersClient, {
          slug: l.slug,
          planId: planos[0].id,
          payerName: 'Fulano',
          payerCpf: '529.982.247-25',
          postbackUrl: 'https://app.example/api/webhook/ggpix',
        }),
      ).rejects.toMatchObject({ code: 'BOLETO_NOT_ACCEPTED' });
    });
  });
});
