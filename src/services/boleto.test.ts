import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { boletoCobrancas } from '@/db/schema';
import { setWalletSettings } from '@/services/platform-settings';
import { NotFoundError } from '@/lib/errors';
import type { AsaasBoletoClient, AsaasBoletoInput, AsaasBoletoResult } from '@/lib/payments/asaas/boleto';
import type { AsaasCustomersClient } from '@/lib/payments/asaas/customers';
import {
  criarBoleto,
  getBoleto,
  getBoletoById,
  cancelarBoleto,
  listBoletos,
  deriveBoletoStatus,
  MIN_BOLETO_CENTS,
} from './boleto';

vi.mock('@/lib/email/send', () => ({
  sendBoletoEmail: vi.fn().mockResolvedValue(undefined),
}));

function fakeBoletoClient(opts: { throwOnCreate?: Error } = {}): AsaasBoletoClient & {
  calls: { create: AsaasBoletoInput[]; cancel: string[] };
} {
  const calls = { create: [] as AsaasBoletoInput[], cancel: [] as string[] };
  let seq = 0;
  return {
    calls,
    async create(input: AsaasBoletoInput): Promise<AsaasBoletoResult> {
      calls.create.push(input);
      if (opts.throwOnCreate) throw opts.throwOnCreate;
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
    async cancel(paymentId: string) {
      calls.cancel.push(paymentId);
    },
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

function futureDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function pastDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

const BASE_INPUT = {
  payerName: 'Fulano Pagador',
  payerCpfCnpj: '123.456.789-09',
  valorCents: 10000,
  dueDate: futureDate(5),
};

describe('criarBoleto', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
  });

  it('happy path: cria linha pending, chama boletoClient.create com externalReference=boleto:<id>, trava taxa/liquido e grava dados retornados', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();

    const boleto = await criarBoleto(testDb, boletoClient, customersClient, {
      userId: user.id,
      ...BASE_INPUT,
    });

    expect(boleto.status).toBe('pending');
    expect(boleto.valorCents).toBe(10000);
    expect(boleto.taxaCents).toBe(250); // 2% + 50 centavos (DEFAULT_FEE_CONFIG.cashIn)
    expect(boleto.liquidoCents).toBe(9750);
    expect(boleto.asaasPaymentId).toBe('pay_fake_1');
    expect(boleto.bankSlipUrl).toBe('https://fake.local/b/1');
    expect(boleto.invoiceUrl).toBe('https://fake.local/i/1');
    expect(boleto.payerCpfCnpj).toBe('12345678909');

    expect(boletoClient.calls.create).toHaveLength(1);
    expect(boletoClient.calls.create[0].externalReference).toBe(`boleto:${boleto.id}`);
    expect(boletoClient.calls.create[0].valueReais).toBe(100);
  });

  it('rejeita valor abaixo do mínimo com AMOUNT_BELOW_MIN', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();

    await expect(
      criarBoleto(testDb, boletoClient, customersClient, {
        userId: user.id,
        ...BASE_INPUT,
        valorCents: MIN_BOLETO_CENTS - 1,
      }),
    ).rejects.toMatchObject({ code: 'AMOUNT_BELOW_MIN' });
  });

  it('rejeita CPF/CNPJ inválido com INVALID_PAYER_DOCUMENT', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();

    await expect(
      criarBoleto(testDb, boletoClient, customersClient, {
        userId: user.id,
        ...BASE_INPUT,
        payerCpfCnpj: '123',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_PAYER_DOCUMENT' });
  });

  it('rejeita dueDate no passado com INVALID_DUE_DATE', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();

    await expect(
      criarBoleto(testDb, boletoClient, customersClient, {
        userId: user.id,
        ...BASE_INPUT,
        dueDate: pastDate(1),
      }),
    ).rejects.toMatchObject({ code: 'INVALID_DUE_DATE' });
  });

  it('sendEmailOnCreate sem payerEmail é rejeitado com PAYER_EMAIL_REQUIRED', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();

    await expect(
      criarBoleto(testDb, boletoClient, customersClient, {
        userId: user.id,
        ...BASE_INPUT,
        sendEmailOnCreate: true,
      }),
    ).rejects.toMatchObject({ code: 'PAYER_EMAIL_REQUIRED' });
  });

  it('hasDelivery sem deliveryContent é rejeitado com DELIVERY_CONTENT_REQUIRED', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();

    await expect(
      criarBoleto(testDb, boletoClient, customersClient, {
        userId: user.id,
        ...BASE_INPUT,
        payerEmail: 'pagador@example.com',
        hasDelivery: true,
      }),
    ).rejects.toMatchObject({ code: 'DELIVERY_CONTENT_REQUIRED' });
  });

  it('hasDelivery sem payerEmail é rejeitado com PAYER_EMAIL_REQUIRED', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();

    await expect(
      criarBoleto(testDb, boletoClient, customersClient, {
        userId: user.id,
        ...BASE_INPUT,
        hasDelivery: true,
        deliveryContent: 'conteúdo de entrega',
      }),
    ).rejects.toMatchObject({ code: 'PAYER_EMAIL_REQUIRED' });
  });

  it('rollback: se boletoClient.create lança, nenhuma linha órfã fica em boleto_cobrancas', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient({ throwOnCreate: new Error('asaas indisponível') });
    const customersClient = fakeCustomersClient();

    await expect(
      criarBoleto(testDb, boletoClient, customersClient, {
        userId: user.id,
        ...BASE_INPUT,
      }),
    ).rejects.toThrow('asaas indisponível');

    const rows = await testDb.select().from(boletoCobrancas).where(eq(boletoCobrancas.userId, user.id));
    expect(rows).toHaveLength(0);
  });

  it('WALLET_DISABLED quando carteira asaas está desligada', async () => {
    await setWalletSettings(testDb, { asaasEnabled: false });
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();

    await expect(
      criarBoleto(testDb, boletoClient, customersClient, {
        userId: user.id,
        ...BASE_INPUT,
      }),
    ).rejects.toMatchObject({ code: 'WALLET_DISABLED' });
  });
});

describe('cancelarBoleto', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
  });

  it('cancela boleto pending: chama boletoClient.cancel e marca canceled', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();
    const boleto = await criarBoleto(testDb, boletoClient, customersClient, { userId: user.id, ...BASE_INPUT });

    await cancelarBoleto(testDb, boletoClient, { id: boleto.id, userId: user.id });

    expect(boletoClient.calls.cancel).toEqual([boleto.asaasPaymentId]);
    const found = await getBoleto(testDb, { id: boleto.id, userId: user.id });
    expect(found?.status).toBe('canceled');
    expect(found?.canceledAt).not.toBeNull();
  });

  it('boleto paid não pode ser cancelado: INVALID_STATE', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();
    const boleto = await criarBoleto(testDb, boletoClient, customersClient, { userId: user.id, ...BASE_INPUT });
    await testDb.update(boletoCobrancas).set({ status: 'paid' }).where(eq(boletoCobrancas.id, boleto.id));

    await expect(cancelarBoleto(testDb, boletoClient, { id: boleto.id, userId: user.id }))
      .rejects.toMatchObject({ code: 'INVALID_STATE' });
  });

  it('boleto inexistente lança NotFoundError', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();

    await expect(
      cancelarBoleto(testDb, boletoClient, { id: '00000000-0000-0000-0000-000000000000', userId: user.id }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe('listBoletos', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    await setWalletSettings(testDb, { asaasEnabled: true });
  });

  it('filtra por status derivado e agrega resumo', async () => {
    const { user } = await createUser({ saldo: 0 });
    const boletoClient = fakeBoletoClient();
    const customersClient = fakeCustomersClient();

    const vencido = await criarBoleto(testDb, boletoClient, customersClient, {
      userId: user.id, ...BASE_INPUT, dueDate: futureDate(1),
    });
    // força vencido: due_date no passado direto no banco (criarBoleto exige futuro)
    await testDb.update(boletoCobrancas).set({ dueDate: pastDate(2) }).where(eq(boletoCobrancas.id, vencido.id));

    const aVencer = await criarBoleto(testDb, boletoClient, customersClient, {
      userId: user.id, ...BASE_INPUT, dueDate: futureDate(20),
    });

    const pago = await criarBoleto(testDb, boletoClient, customersClient, {
      userId: user.id, ...BASE_INPUT, dueDate: futureDate(10),
    });
    await testDb.update(boletoCobrancas).set({ status: 'paid', paidAt: new Date() }).where(eq(boletoCobrancas.id, pago.id));

    const all = await listBoletos(testDb, user.id, 'todos');
    expect(all.items).toHaveLength(3);

    const vencidos = await listBoletos(testDb, user.id, 'vencido');
    expect(vencidos.items.map((i) => i.id)).toEqual([vencido.id]);

    const pagos = await listBoletos(testDb, user.id, 'pago');
    expect(pagos.items.map((i) => i.id)).toEqual([pago.id]);

    expect(all.resumo.vencidoCount).toBe(1);
    expect(all.resumo.vencidoTotalCents).toBe(10000);
    expect(all.resumo.pendenteCount).toBe(2); // vencido + a_vencer
    expect(all.resumo.pagoMesCents).toBe(10000);

    const aVencerList = await listBoletos(testDb, user.id, 'todos');
    expect(aVencerList.items.find((i) => i.id === aVencer.id)?.statusDerivado).toBe('a_vencer');
  });
});

describe('deriveBoletoStatus (pure, sem DB)', () => {
  it("status 'paid' vira 'pago' independente da due_date", () => {
    expect(deriveBoletoStatus({ status: 'paid', dueDate: '2020-01-01' })).toBe('pago');
  });

  it("status 'canceled' vira 'cancelado'", () => {
    expect(deriveBoletoStatus({ status: 'canceled', dueDate: futureDate(5) })).toBe('cancelado');
  });

  it("pending com due_date no passado vira 'vencido'", () => {
    const today = new Date('2026-07-10T12:00:00-03:00');
    expect(deriveBoletoStatus({ status: 'pending', dueDate: '2026-07-05' }, today)).toBe('vencido');
  });

  it("pending com due_date hoje vira 'vencendo'", () => {
    const today = new Date('2026-07-10T12:00:00-03:00');
    expect(deriveBoletoStatus({ status: 'pending', dueDate: '2026-07-10' }, today)).toBe('vencendo');
  });

  it("pending com due_date em 3 dias vira 'vencendo'", () => {
    const today = new Date('2026-07-10T12:00:00-03:00');
    expect(deriveBoletoStatus({ status: 'pending', dueDate: '2026-07-13' }, today)).toBe('vencendo');
  });

  it("pending com due_date em 4+ dias vira 'a_vencer'", () => {
    const today = new Date('2026-07-10T12:00:00-03:00');
    expect(deriveBoletoStatus({ status: 'pending', dueDate: '2026-07-14' }, today)).toBe('a_vencer');
  });

  it("pending com due_date distante no futuro vira 'a_vencer'", () => {
    const today = new Date('2026-07-10T12:00:00-03:00');
    expect(deriveBoletoStatus({ status: 'pending', dueDate: '2026-08-10' }, today)).toBe('a_vencer');
  });

  // Regressão: o dia "hoje" tem que ser o dia-CALENDÁRIO em São Paulo, não o dia UTC
  // nem o do fuso do host. Instante 02:30Z = 23:30 do dia ANTERIOR em SP (-03:00).
  // due em +3 dias-calendário-SP deve dar 'vencendo' independente do TZ do processo.
  it('usa o dia-calendário de São Paulo, não o instante UTC/host (boundary de meia-noite)', () => {
    const today = new Date('2026-07-10T02:30:00Z'); // = 2026-07-09 23:30 em SP
    // hoje-SP = 09/07; due 12/07 = +3 dias → vencendo
    expect(deriveBoletoStatus({ status: 'pending', dueDate: '2026-07-12' }, today)).toBe('vencendo');
    // due 13/07 = +4 dias → a_vencer
    expect(deriveBoletoStatus({ status: 'pending', dueDate: '2026-07-13' }, today)).toBe('a_vencer');
    // due 08/07 = -1 dia → vencido
    expect(deriveBoletoStatus({ status: 'pending', dueDate: '2026-07-08' }, today)).toBe('vencido');
  });
});
