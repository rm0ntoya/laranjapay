import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/src/test/db';
import { createUser } from '@/src/test/factories';
import { getSaldo, debitCashOut } from '@/src/services/ledger';
import { processPaymentEvent, processTransferEvent } from '@/src/services/webhook';
import { listarNotificacoes } from '@/src/services/notificacoes';

describe('processPaymentEvent (cash-in via webhook)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('credits once and dedupes repeated events', async () => {
    const { user } = await createUser({ saldo: 0 });
    const ev = { providerEventId: 'evt-1', idempotencyKey: 'qr-7', userId: user.id, valorBaseCents: 100000, taxaCents: 2050, custoBspayCents: 1000, contraparte: 'João' };
    await processPaymentEvent(testDb, ev);
    await processPaymentEvent(testDb, ev); // duplicado: ignorado
    expect(await getSaldo(testDb, user.id)).toBe(97950);
  });

  it('notifies user on pix received', async () => {
    const { user } = await createUser({ saldo: 0 });
    const ev = { providerEventId: 'evt-1', idempotencyKey: 'qr-7', userId: user.id, valorBaseCents: 100000, taxaCents: 2050, custoBspayCents: 1000, contraparte: 'João' };
    await processPaymentEvent(testDb, ev);
    const notificacoes = await listarNotificacoes(testDb, user.id);
    expect(notificacoes).toHaveLength(1);
    expect(notificacoes[0].tipo).toBe('pix_recebido');
  });
});

describe('processTransferEvent (cash-out confirmation)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('completes on success', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-1', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    await processTransferEvent(testDb, { providerEventId: 'evt-2', transacaoId, status: 'success', bspayRef: 'b-1' });
    expect(await getSaldo(testDb, user.id)).toBe(100000 - 51050);
  });

  it('reverses on failure', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-2', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    await processTransferEvent(testDb, { providerEventId: 'evt-3', transacaoId, status: 'failed' });
    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });

  it('notifies user on pix sent success', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-1', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    await processTransferEvent(testDb, { providerEventId: 'evt-2', transacaoId, status: 'success', bspayRef: 'b-1' });
    expect((await listarNotificacoes(testDb, user.id)).some((n) => n.tipo === 'pix_enviado_concluido')).toBe(true);
  });

  it('notifies user on pix sent failure', async () => {
    const { user } = await createUser({ saldo: 100000 });
    const { transacaoId } = await debitCashOut(testDb, { userId: user.id, idempotencyKey: 's-2', amountCents: 50000, taxaCents: 1050, custoBspayCents: 0 });
    await processTransferEvent(testDb, { providerEventId: 'evt-3', transacaoId, status: 'failed' });
    expect((await listarNotificacoes(testDb, user.id)).some((n) => n.tipo === 'pix_enviado_falhou')).toBe(true);
  });
});
