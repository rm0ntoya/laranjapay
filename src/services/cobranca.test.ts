import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { cobrancas } from '@/db/schema';
import { getSaldo, getSaldoPorCarteira } from '@/services/ledger';
import { criarCobranca, getCobranca, getCobrancaById, processCobrancaWebhook, notifyCobrancaPaid } from './cobranca';
import { registerPushToken } from '@/services/push';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { createMockAsaas } from '@/lib/payments/asaas/mock';
import { setWalletSettings } from '@/services/platform-settings';
import { NotFoundError } from '@/lib/errors';
import { users } from '@/db/schema';

vi.mock('@/lib/email/send', () => ({
  sendTransferReceivedEmail: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/services/web-push', () => ({
  sendWebPushToUser: vi.fn().mockResolvedValue(undefined),
}));

function mockFetchOnce(status: number, body: unknown = { data: [{ status: 'ok' }] }) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  });
}

const POSTBACK = 'https://app.example/api/webhooks/bspay/tok';

describe('criarCobranca', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('locks fee/net values via cashInFace and stores qrCode from bspay', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();

    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, descricao: 'Pedido #1', postbackUrl: POSTBACK });

    expect(cob.valorBaseCents).toBe(10000);
    expect(cob.taxaCents).toBe(250); // 2% + 50 centavos (DEFAULT_FEE_CONFIG.cashIn)
    expect(cob.liquidoCents).toBe(9750);
    expect(cob.status).toBe('pending');
    expect(cob.qrCode).toBe(`00020126...${cob.id}`);
    expect(cob.providerRef).toMatch(/^mock-in-/);
    expect(cob.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('rejects non-positive amounts', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    await expect(criarCobranca(testDb, bspay, { userId: user.id, valorCents: 0, postbackUrl: POSTBACK }))
      .rejects.toThrow();
  });

  it('grava custoGatewayCents = taxa do fornecedor sobre o valor', async () => {
    const { setGlobalFeeConfig } = await import('./fee');
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    await setGlobalFeeConfig(testDb, {
      cashIn: { percentBps: 450, fixedCents: 0 }, cashOut: { percentBps: 450, fixedCents: 0 },
      supplierCashIn: { percentBps: 350, fixedCents: 0 }, supplierCashOut: { percentBps: 350, fixedCents: 0 },
    });

    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });
    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));

    expect(row.custoGatewayCents).toBe(350); // 3,5% de 10000
    expect(row.taxaCents).toBe(450);       // 4,5% de 10000
    // margem = 450 - 350 = 100
  });
});

describe('criarCobranca — remindersEnabled (opt-out por cobrança, Task 4)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('default é true quando não informado', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });
    expect(cob.remindersEnabled).toBe(true);
  });

  it('grava false quando explicitamente desabilitado', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, {
      userId: user.id, valorCents: 10000, postbackUrl: POSTBACK, remindersEnabled: false,
    });
    expect(cob.remindersEnabled).toBe(false);
  });
});

describe('criarCobranca — "Cobrar por Email"', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('grava recipientEmail/primaryColor/accentColor quando informados', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, {
      userId: user.id,
      valorCents: 10000,
      postbackUrl: POSTBACK,
      recipientEmail: 'cliente@example.com',
      primaryColor: '#123456',
      accentColor: '#654321',
    });

    expect(cob.recipientEmail).toBe('cliente@example.com');
    expect(cob.primaryColor).toBe('#123456');
    expect(cob.accentColor).toBe('#654321');
    expect(cob.emailSentAt).toBeNull();
  });

  it('rejeita email inválido com DomainError INVALID_EMAIL', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    await expect(
      criarCobranca(testDb, bspay, {
        userId: user.id,
        valorCents: 10000,
        postbackUrl: POSTBACK,
        recipientEmail: 'nao-e-um-email',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_EMAIL' });
  });

  it('cobrança sem recipientEmail não grava nada relacionado a email', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    expect(cob.recipientEmail).toBeNull();
    expect(cob.primaryColor).toBeNull();
    expect(cob.accentColor).toBeNull();
  });
});

describe('criarCobranca — "Cobrar por WhatsApp"', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('grava recipientPhone normalizado (digits-only, prefixado com 55) quando informado', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, {
      userId: user.id,
      valorCents: 10000,
      postbackUrl: POSTBACK,
      recipientPhone: '11952029464',
    });

    expect(cob.recipientPhone).toBe('5511952029464');
  });

  it('aceita recipientPhone já prefixado com 55', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, {
      userId: user.id,
      valorCents: 10000,
      postbackUrl: POSTBACK,
      recipientPhone: '5511952029464',
    });

    expect(cob.recipientPhone).toBe('5511952029464');
  });

  it('aceita recipientPhone com máscara (parênteses, espaço, hífen)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, {
      userId: user.id,
      valorCents: 10000,
      postbackUrl: POSTBACK,
      recipientPhone: '(11) 95202-9464',
    });

    expect(cob.recipientPhone).toBe('5511952029464');
  });

  it('rejeita telefone implausível com DomainError INVALID_PHONE', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    await expect(
      criarCobranca(testDb, bspay, {
        userId: user.id,
        valorCents: 10000,
        postbackUrl: POSTBACK,
        recipientPhone: '123',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_PHONE' });
  });

  it('cobrança sem recipientPhone não grava nada relacionado a WhatsApp', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    expect(cob.recipientPhone).toBeNull();
  });
});

describe('criarCobranca — extraFeeCents (fee diferenciado do WhatsApp)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sem extraFeeCents mantém taxaCents/liquidoCents normais', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    expect(cob.taxaCents).toBe(250);
    expect(cob.liquidoCents).toBe(9750);
    expect(cob.valorBaseCents - cob.taxaCents).toBe(cob.liquidoCents);
  });

  it('com extraFeeCents (own-number) soma ao taxaCents e subtrai do liquidoCents', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, {
      userId: user.id,
      valorCents: 10000,
      postbackUrl: POSTBACK,
      recipientPhone: '11952029464',
      extraFeeCents: 30, // ex.: fee own-number
    });

    expect(cob.taxaCents).toBe(280); // 250 + 30
    expect(cob.liquidoCents).toBe(9720); // 9750 - 30
    expect(cob.valorBaseCents - cob.taxaCents).toBe(cob.liquidoCents);
  });

  it('com extraFeeCents diferente (platform) reflete o valor passado', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, {
      userId: user.id,
      valorCents: 10000,
      postbackUrl: POSTBACK,
      recipientPhone: '11952029464',
      extraFeeCents: 15, // ex.: fee platform
    });

    expect(cob.taxaCents).toBe(265); // 250 + 15
    expect(cob.liquidoCents).toBe(9735); // 9750 - 15
    expect(cob.valorBaseCents - cob.taxaCents).toBe(cob.liquidoCents);
  });
});

describe('getCobrancaById', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('encontra a cobrança sem exigir userId (uso em rotas públicas)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 5000, postbackUrl: POSTBACK });

    const found = await getCobrancaById(testDb, cob.id);
    expect(found?.id).toBe(cob.id);
  });

  it('retorna null para id inexistente', async () => {
    expect(await getCobrancaById(testDb, '00000000-0000-0000-0000-000000000000')).toBeNull();
  });
});

describe('getCobranca', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('returns null when the cobrança belongs to another user', async () => {
    const { user: owner } = await createUser({ saldo: 0 });
    const { user: other } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: owner.id, valorCents: 5000, postbackUrl: POSTBACK });

    expect(await getCobranca(testDb, { id: cob.id, userId: owner.id })).not.toBeNull();
    expect(await getCobranca(testDb, { id: cob.id, userId: other.id })).toBeNull();
  });
});

describe('processCobrancaWebhook', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credits the user and marks the cobrança as paid', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const result = await processCobrancaWebhook(testDb, {
      providerEventId: 'bspay-evt-1', externalId: cob.id, status: 'PAID', contraparte: 'Pagador Teste',
    });
    expect(result.processed).toBe(true);

    expect(await getSaldo(testDb, user.id)).toBe(9750);

    const [updated] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(updated.status).toBe('paid');
    expect(updated.paidAt).not.toBeNull();
    expect(updated.transacaoId).not.toBeNull();
  });

  it('is idempotent for repeated provider events', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const ev = { providerEventId: 'bspay-evt-2', externalId: cob.id, status: 'PAID' as const };
    await processCobrancaWebhook(testDb, ev);
    const second = await processCobrancaWebhook(testDb, ev);

    expect(second.processed).toBe(false);
    expect(await getSaldo(testDb, user.id)).toBe(9750);
  });

  it('is a no-op (but acked) for non-PAID statuses', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    const result = await processCobrancaWebhook(testDb, { providerEventId: 'bspay-evt-3', externalId: cob.id, status: 'WAITING' });
    expect(result.processed).toBe(true);
    expect(await getSaldo(testDb, user.id)).toBe(0);

    const [row] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(row.status).toBe('pending');
  });

  it('throws NotFoundError when externalId does not match any cobrança', async () => {
    await expect(processCobrancaWebhook(testDb, { providerEventId: 'bspay-evt-4', externalId: 'does-not-exist', status: 'PAID' }))
      .rejects.toBeInstanceOf(NotFoundError);
  });

  it('credita saldoAsaasCents (não saldoOnlyupCents) pra cobrança provider=asaas (Task 11b — bug de roteamento no ternário de 2 vias)', async () => {
    const { user } = await createUser({ saldo: 0 });
    await setWalletSettings(testDb, { asaasEnabled: true });
    const fakeAsaas = createMockAsaas();
    const cob = await criarCobranca(testDb, fakeAsaas, {
      userId: user.id, valorCents: 10000, postbackUrl: POSTBACK, wallet: 'asaas',
      asaasPayer: { name: 'Pagador Asaas', cpfCnpj: '12345678909' },
    });

    const result = await processCobrancaWebhook(testDb, {
      providerEventId: 'asaas-evt-1', externalId: cob.id, status: 'PAID',
    });
    expect(result.processed).toBe(true);

    const saldo = await getSaldoPorCarteira(testDb, user.id);
    expect(saldo.asaas).toBe(9750);
    expect(saldo.onlyup).toBe(0);
    expect(saldo.ggpix).toBe(0);
  });
});

describe('notifyCobrancaPaid — push notification (Plano 4, Task 0.6)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('dispara push "PIX recebido" com valor e contraparte pro dono da cobrança paga', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });
    await processCobrancaWebhook(testDb, {
      providerEventId: 'push-evt-1', externalId: cob.id, status: 'PAID', contraparte: 'João da Silva',
    });
    await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]');

    const mockFetch = mockFetchOnce(200);
    vi.stubGlobal('fetch', mockFetch);

    await notifyCobrancaPaid(testDb, cob.id);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    const payload = JSON.parse(opts.body);
    expect(payload[0].to).toBe('ExponentPushToken[abc]');
    expect(payload[0].title).toBe('PIX recebido');
    expect(payload[0].body).toContain('João da Silva');
    expect(payload[0].body).toMatch(/R\$\s*100,00/);
  });

  it('não lança quando a cobrança não está paga (cobre no-op sem tentar enviar push)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });
    const mockFetch = mockFetchOnce(200);
    vi.stubGlobal('fetch', mockFetch);

    await notifyCobrancaPaid(testDb, cob.id);

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('push falho (fetch rejeita) nunca lança — best-effort', async () => {
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });
    await processCobrancaWebhook(testDb, {
      providerEventId: 'push-evt-2', externalId: cob.id, status: 'PAID', contraparte: 'Maria',
    });
    await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('expo fora do ar')));

    await expect(notifyCobrancaPaid(testDb, cob.id)).resolves.toBeUndefined();
  });

  it('dispara sendTransferReceivedEmail best-effort ao confirmar pagamento (notifyCobrancaPaid)', async () => {
    vi.clearAllMocks();
    const { sendTransferReceivedEmail } = await import('@/lib/email/send');
    const { user } = await createUser({ saldo: 0 });
    await testDb.update(users).set({ email: 'recebedor2@teste.com', fullName: 'Recebedor Dois' }).where(eq(users.id, user.id));

    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });

    await processCobrancaWebhook(testDb, {
      providerEventId: 'evt-cob-email-1', externalId: cob.id, status: 'PAID', contraparte: 'Cliente Y',
    });
    await notifyCobrancaPaid(testDb, cob.id);

    expect(sendTransferReceivedEmail).toHaveBeenCalledWith('recebedor2@teste.com', 'Recebedor Dois', expect.any(Number), 'Cliente Y');
  });

  it('dispara sendWebPushToUser best-effort junto do Expo push', async () => {
    vi.clearAllMocks();
    const { sendWebPushToUser } = await import('@/services/web-push');
    const { user } = await createUser({ saldo: 0 });
    const bspay = createMockGgpix();
    const cob = await criarCobranca(testDb, bspay, { userId: user.id, valorCents: 10000, postbackUrl: POSTBACK });
    await processCobrancaWebhook(testDb, {
      providerEventId: 'evt-webpush-1', externalId: cob.id, status: 'PAID', contraparte: 'Pagador Y',
    });

    await notifyCobrancaPaid(testDb, cob.id);

    expect(sendWebPushToUser).toHaveBeenCalledWith(testDb, user.id, 'PIX recebido', expect.stringContaining('Pagador Y'));
  });
});

describe('criarCobranca com carteira asaas (Task 9 — toggle enforcement + resolução de customer)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('carteira desativada (default) → WALLET_DISABLED', async () => {
    const { user } = await createUser({ saldo: 0 });
    const fakeAsaas = createMockAsaas();
    await expect(
      criarCobranca(testDb, fakeAsaas, {
        userId: user.id, valorCents: 10_000, postbackUrl: POSTBACK, wallet: 'asaas',
      }),
    ).rejects.toMatchObject({ code: 'WALLET_DISABLED' });
  });

  it('asaas habilitada + Cliente Fixo: resolve customer próprio e passa asaasCustomerId pro cashIn', async () => {
    const { user } = await createUser({ saldo: 0 });
    await setWalletSettings(testDb, { asaasEnabled: true });
    await testDb.update(users).set({ asaasCustomerId: 'cus_own' }).where(eq(users.id, user.id));
    const cashInSpy = vi.fn().mockResolvedValue({ providerRef: 'pay_1', copyPaste: 'qr', gatewayFeeCents: null });
    const fakeAsaas = { ...createMockAsaas(), cashIn: cashInSpy };

    const cob = await criarCobranca(testDb, fakeAsaas, {
      userId: user.id, valorCents: 10_000, postbackUrl: POSTBACK, wallet: 'asaas',
    });

    expect(cob.provider).toBe('asaas');
    expect(cashInSpy).toHaveBeenCalledWith(expect.objectContaining({ asaasCustomerId: 'cus_own' }));
  });

  it('asaas com asaasPayer: cria customer no grupo do usuário e usa o id (vence o Cliente Fixo)', async () => {
    const { user } = await createUser({ saldo: 0 });
    await setWalletSettings(testDb, { asaasEnabled: true });
    const cashInSpy = vi.fn().mockResolvedValue({ providerRef: 'pay_2', copyPaste: 'qr', gatewayFeeCents: null });
    const fakeAsaas = { ...createMockAsaas(), cashIn: cashInSpy };

    await criarCobranca(testDb, fakeAsaas, {
      userId: user.id, valorCents: 10_000, postbackUrl: POSTBACK, wallet: 'asaas',
      asaasPayer: { name: 'Pagador X', cpfCnpj: '12345678909' },
    });

    expect(cashInSpy).toHaveBeenCalledWith(
      expect.objectContaining({ asaasCustomerId: expect.stringMatching(/^cus_/) }),
    );
  });

  it('sem Cliente Fixo habilitado e sem asaasPayer → ASAAS_PAYER_REQUIRED', async () => {
    const { user } = await createUser({ saldo: 0 });
    await setWalletSettings(testDb, { asaasEnabled: true, asaasClienteFixoEnabled: false });
    const fakeAsaas = createMockAsaas();

    await expect(
      criarCobranca(testDb, fakeAsaas, {
        userId: user.id, valorCents: 10_000, postbackUrl: POSTBACK, wallet: 'asaas',
      }),
    ).rejects.toMatchObject({ code: 'ASAAS_PAYER_REQUIRED' });
  });

  it('onlyup continua passando sem asaasCustomerId (regressão)', async () => {
    const { user } = await createUser({ saldo: 0 });
    const cashInSpy = vi.fn().mockResolvedValue({ providerRef: 'ou_1', copyPaste: 'qr', gatewayFeeCents: null });
    const bspay = createMockGgpix();
    await criarCobranca(testDb, { ...bspay, cashIn: cashInSpy }, {
      userId: user.id, valorCents: 10_000, postbackUrl: POSTBACK,
    });
    expect(cashInSpy.mock.calls[0][0].asaasCustomerId).toBeUndefined();
  });
});
