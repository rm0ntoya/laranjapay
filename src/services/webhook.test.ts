import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { getSaldo, debitCashOut } from '@/services/ledger';
import { processPaymentEvent, processTransferEvent } from '@/services/webhook';
import { listarNotificacoes } from '@/services/notificacoes';
import { registerPushToken } from '@/services/push';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users } from '@/db/schema';

vi.mock('@/lib/email/send', () => ({
  sendTransferReceivedEmail: vi.fn().mockResolvedValue(undefined),
}));

function mockFetchOnce(status: number, body: unknown = { data: [{ status: 'ok' }] }) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  });
}

describe('processPaymentEvent (cash-in via webhook)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credits once and dedupes repeated events', async () => {
    const { user } = await createUser({ saldo: 0 });
    const ev = { providerEventId: 'evt-1', idempotencyKey: 'qr-7', userId: user.id, valorBaseCents: 100000, taxaCents: 2050, custoGatewayCents: 1000, provider: 'onlyup' as const, contraparte: 'João' };
    await processPaymentEvent(testDb, ev);
    await processPaymentEvent(testDb, ev); // duplicado: ignorado
    expect(await getSaldo(testDb, user.id)).toBe(97950);
  });

  it('notifies user on pix received', async () => {
    const { user } = await createUser({ saldo: 0 });
    const ev = { providerEventId: 'evt-1', idempotencyKey: 'qr-7', userId: user.id, valorBaseCents: 100000, taxaCents: 2050, custoGatewayCents: 1000, provider: 'onlyup' as const, contraparte: 'João' };
    await processPaymentEvent(testDb, ev);
    const notificacoes = await listarNotificacoes(testDb, user.id);
    expect(notificacoes).toHaveLength(1);
    expect(notificacoes[0].tipo).toBe('pix_recebido');
  });

  it('dispara sendTransferReceivedEmail best-effort após creditar o cash-in', async () => {
    vi.clearAllMocks();
    const { sendTransferReceivedEmail } = await import('@/lib/email/send');
    const { user } = await createUser({});
    await testDb.update(users).set({ email: 'recebedor@teste.com', fullName: 'Recebedor Teste' }).where(eq(users.id, user.id));

    await processPaymentEvent(testDb, {
      providerEventId: 'evt-1', idempotencyKey: 'idem-1', userId: user.id,
      valorBaseCents: 5000, taxaCents: 100, custoGatewayCents: 0, contraparte: 'Pagador X',
    });

    expect(sendTransferReceivedEmail).toHaveBeenCalledWith('recebedor@teste.com', 'Recebedor Teste', 50, 'Pagador X');
  });
});

describe('processTransferEvent (cash-out confirmation)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('completes on success', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await processTransferEvent(testDb, { providerEventId: 'evt-2', transacaoId, status: 'success', providerRef: 'b-1' });
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('reverses on failure', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-2', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await processTransferEvent(testDb, { providerEventId: 'evt-3', transacaoId, status: 'failed' });
    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });

  it('notifies user on pix sent success', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await processTransferEvent(testDb, { providerEventId: 'evt-2', transacaoId, status: 'success', providerRef: 'b-1' });
    expect((await listarNotificacoes(testDb, user.id)).some((n) => n.tipo === 'pix_enviado_concluido')).toBe(true);
  });

  it('notifies user on pix sent failure', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-2', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await processTransferEvent(testDb, { providerEventId: 'evt-3', transacaoId, status: 'failed' });
    expect((await listarNotificacoes(testDb, user.id)).some((n) => n.tipo === 'pix_enviado_falhou')).toBe(true);
  });

  it('push notification (Plano 4, Task 0.6): envio confirmado -> "Seu PIX de R$ X,XX foi concluído"', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-push-1', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]');
    const mockFetch = mockFetchOnce(200);
    vi.stubGlobal('fetch', mockFetch);

    await processTransferEvent(testDb, { providerEventId: 'evt-push-1', transacaoId, status: 'success', providerRef: 'b-1' });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    const payload = JSON.parse(opts.body);
    expect(payload[0].to).toBe('ExponentPushToken[abc]');
    expect(payload[0].title).toBe('PIX enviado');
    expect(payload[0].body).toMatch(/R\$\s*500,00/);
    expect(payload[0].body).toContain('concluído');
  });

  it('push notification (Plano 4, Task 0.6): envio falhou -> "Seu PIX falhou — valor devolvido ao saldo"', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-push-2', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]');
    const mockFetch = mockFetchOnce(200);
    vi.stubGlobal('fetch', mockFetch);

    await processTransferEvent(testDb, { providerEventId: 'evt-push-2', transacaoId, status: 'failed' });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(payload[0].title).toBe('PIX não concluído');
    expect(payload[0].body).toBe('Seu PIX falhou — valor devolvido ao saldo');
  });

  it('evento duplicado (dedupe) não dispara push de novo', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-push-3', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]');
    const mockFetch = mockFetchOnce(200);
    vi.stubGlobal('fetch', mockFetch);

    const ev = { providerEventId: 'evt-push-4', transacaoId, status: 'success' as const, providerRef: 'b-1' };
    await processTransferEvent(testDb, ev);
    await processTransferEvent(testDb, ev); // duplicado: ignorado, sem novo push

    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('push falho (fetch rejeita) nunca lança e não impede o processamento do cash-out — best-effort', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-push-5', amountCents: 50000, taxaCents: 1050, custoGatewayCents: 0, provider: 'onlyup' });
    await registerPushToken(testDb, user.id, 'ExponentPushToken[abc]');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('expo fora do ar')));

    const result = await processTransferEvent(testDb, { providerEventId: 'evt-push-5', transacaoId, status: 'success', providerRef: 'b-1' });

    expect(result.processed).toBe(true);
    // saldo já foi debitado normalmente — o push falho não reverteu o cash-out
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });
});
