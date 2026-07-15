import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { cobrancas, transacoes, users, contas } from '@/db/schema';
import { criarCobranca } from '@/services/cobranca';
import { createMockAsaas } from '@/lib/payments/asaas/mock';
import { setWalletSettings } from '@/services/platform-settings';
import { getSaldo, debitCashOut } from '@/services/ledger';
import { handleAsaasWebhook } from './webhook-handler';
import { formatBRL } from '@/domain/money';

const processBoletoWebhookMock = vi.fn(
  async (..._args: unknown[]): Promise<{ processed: boolean; creditedUserId?: string }> => ({ processed: true, creditedUserId: undefined }),
);
const fulfillBoletoDeliveryMock = vi.fn(async (..._args: unknown[]) => {});
vi.mock('@/services/boleto', () => ({
  processBoletoWebhook: (...args: unknown[]) => processBoletoWebhookMock(...args),
  fulfillBoletoDelivery: (...args: unknown[]) => fulfillBoletoDeliveryMock(...args),
}));

const processTemporaryPixKeyPaymentMock = vi.fn(
  async (..._args: unknown[]): Promise<{ processed: boolean; creditedUserId?: string; netAmountCents?: number; payerName?: string }> =>
    ({ processed: true, creditedUserId: undefined }),
);
vi.mock('@/services/temporary-pix-key-credit', () => ({
  processTemporaryPixKeyPayment: (...args: unknown[]) => processTemporaryPixKeyPaymentMock(...args),
}));

const processCardWebhookMock = vi.fn(
  async (..._args: unknown[]): Promise<{ processed: boolean; creditedUserId?: string }> => ({ processed: true, creditedUserId: undefined }),
);
const sendCardDeliveryIfEnabledMock = vi.fn(async (..._args: unknown[]) => {});
vi.mock('@/services/card-checkout', () => ({
  processCardWebhook: (...args: unknown[]) => processCardWebhookMock(...args),
  sendCardDeliveryIfEnabled: (...args: unknown[]) => sendCardDeliveryIfEnabledMock(...args),
}));

// Hooks best-effort pós-pagamento — mockados p/ testar resiliência do ack-200 sem DB.
// maybeAutoWithdraw default no-op (não usa pix); getPix/getAsaasAddressKeys dummies (evitam
// getCredential→DB). importActual preserva os demais exports de instance usados pelo fluxo PIX.
const maybeAutoWithdrawMock = vi.fn(async (..._args: unknown[]) => {});
vi.mock('@/services/auto-withdrawal', () => ({
  maybeAutoWithdraw: (...args: unknown[]) => maybeAutoWithdrawMock(...args),
}));
const criarNotificacaoMock = vi.fn(async (..._args: unknown[]) => ({}));
vi.mock('@/services/notificacoes', () => ({
  criarNotificacao: (...args: unknown[]) => criarNotificacaoMock(...args),
}));
const sendPushToUserMock = vi.fn(async (..._args: unknown[]) => {});
vi.mock('@/services/push', () => ({
  sendPushToUser: (...args: unknown[]) => sendPushToUserMock(...args),
}));
const sendWebPushToUserMock = vi.fn(async (..._args: unknown[]) => {});
vi.mock('@/services/web-push', () => ({
  sendWebPushToUser: (...args: unknown[]) => sendWebPushToUserMock(...args),
}));
vi.mock('@/lib/payments/instance', async (orig) => ({
  ...(await (orig as () => Promise<Record<string, unknown>>)()),
  getPix: vi.fn(async () => ({})),
  getAsaasAddressKeys: vi.fn(async () => ({})),
}));

const POSTBACK = 'https://app.example/api/webhooks/asaas/tok';

/** Factory: usuário + cobrança 'pending' com provider: 'asaas', criada pelo pipeline real
 *  de criarCobranca (mesmo padrão de src/services/cobranca.test.ts, describe "criarCobranca
 *  com carteira asaas"). */
async function criarCobrancaPendente() {
  const { user } = await createUser({ saldo: 0 });
  await setWalletSettings(testDb, { asaasEnabled: true });
  await testDb.update(users).set({ asaasCustomerId: 'cus_test' }).where(eq(users.id, user.id));
  const asaas = createMockAsaas();
  const cob = await criarCobranca(testDb, asaas, {
    userId: user.id,
    valorCents: 10_000,
    postbackUrl: POSTBACK,
    wallet: 'asaas',
  });
  return { user, cob };
}

/** Factory: usuário + transação de cash-out 'processing' com provider: 'asaas' (mesmo padrão
 *  de src/services/webhook.test.ts, describe "processTransferEvent"). */
async function criarTransferPendente(idempotencyKey: string) {
  const { user } = await createUser({ saldo: 100_000 });
  // createUser só popula saldoOnlyupCents (default) — debitCashOut(provider:'asaas') exige
  // saldoAsaasCents suficiente (filtro por carteira em ledger.ts). Movemos o saldo pra carteira
  // asaas à mão, preservando o CHECK saldo_wallets_sum_total (onlyup+ggpix+asaas = disponivel).
  await testDb
    .update(contas)
    .set({ saldoOnlyupCents: 0, saldoAsaasCents: 100_000 })
    .where(eq(contas.userId, user.id));
  const { transacaoId } = await debitCashOut(testDb, {
    userId: user.id,
    idempotencyKey,
    amountCents: 50_000,
    taxaCents: 1_050,
    custoGatewayCents: 0,
    provider: 'asaas',
  });
  return { user, transacaoId };
}

describe('handleAsaasWebhook', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
    processBoletoWebhookMock.mockClear();
    fulfillBoletoDeliveryMock.mockClear();
    processTemporaryPixKeyPaymentMock.mockClear();
    processCardWebhookMock.mockClear();
    sendCardDeliveryIfEnabledMock.mockClear();
  });

  it('PAYMENT_RECEIVED liquida a cobrança (status paid + crédito)', async () => {
    const { user, cob } = await criarCobrancaPendente();
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_1',
        event: 'PAYMENT_RECEIVED',
        payment: { id: 'pay_1', externalReference: cob.id, netValue: cob.liquidoCents / 100 },
      }),
    );
    expect(res.status).toBe(200);

    const [after] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(after.status).toBe('paid');
    expect(after.paidAt).not.toBeNull();
    expect(after.transacaoId).not.toBeNull();
    expect(await getSaldo(testDb, user.id)).toBe(cob.liquidoCents);
  });

  it('evento duplicado é idempotente (segundo não credita de novo)', async () => {
    const { user, cob } = await criarCobrancaPendente();
    const body = JSON.stringify({
      id: 'evt_dup',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_1', externalReference: cob.id },
    });

    const res1 = await handleAsaasWebhook(body);
    const res2 = await handleAsaasWebhook(body);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200); // idempotente: 200, sem crédito duplicado
    expect(await getSaldo(testDb, user.id)).toBe(cob.liquidoCents);

    const creditos = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, cob.id));
    expect(creditos).toHaveLength(1);
  });

  it('PAYMENT_CONFIRMED depois de RECEIVED não liquida duas vezes', async () => {
    const { user, cob } = await criarCobrancaPendente();

    await handleAsaasWebhook(
      JSON.stringify({ id: 'evt_a', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', externalReference: cob.id } }),
    );
    const res = await handleAsaasWebhook(
      JSON.stringify({ id: 'evt_b', event: 'PAYMENT_CONFIRMED', payment: { id: 'pay_1', externalReference: cob.id } }),
    );

    expect(res.status).toBe(200);
    expect(await getSaldo(testDb, user.id)).toBe(cob.liquidoCents); // não dobrou

    const creditos = await testDb.select().from(transacoes).where(eq(transacoes.idempotencyKey, cob.id));
    expect(creditos).toHaveLength(1);
  });

  it('evento desconhecido → 200 (nunca 5xx: Asaas pausa a fila)', async () => {
    const res = await handleAsaasWebhook(JSON.stringify({ id: 'evt_x', event: 'INVOICE_CREATED', invoice: {} }));
    expect(res.status).toBe(200);
  });

  it('cobrança inexistente → 200 (webhook de teste/retry)', async () => {
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_y',
        event: 'PAYMENT_RECEIVED',
        payment: { id: 'pay_z', externalReference: '00000000-0000-0000-0000-000000000000' },
      }),
    );
    expect(res.status).toBe(200);
  });

  it('corpo não-JSON → 200', async () => {
    const res = await handleAsaasWebhook('not json');
    expect(res.status).toBe(200);
  });

  it('TRANSFER_DONE conclui o cash-out (status success)', async () => {
    const { user, transacaoId } = await criarTransferPendente('asaas-out-1');
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_t1',
        event: 'TRANSFER_DONE',
        transfer: { id: 'tra_1', externalReference: transacaoId, failReason: null },
      }),
    );
    expect(res.status).toBe(200);
    expect(await getSaldo(testDb, user.id)).toBe(100_000 - 51_050);
    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    expect(tx.estado).toBe('completed');
  });

  it('TRANSFER_FAILED estorna o cash-out (status failed)', async () => {
    const { user, transacaoId } = await criarTransferPendente('asaas-out-2');
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_t2',
        event: 'TRANSFER_FAILED',
        transfer: { id: 'tra_2', externalReference: transacaoId, failReason: 'insufficient_funds' },
      }),
    );
    expect(res.status).toBe(200);
    expect(await getSaldo(testDb, user.id)).toBe(100_000); // devolvido
    const [tx] = await testDb.select().from(transacoes).where(eq(transacoes.id, transacaoId));
    expect(tx.estado).toBe('failed');
  });

  it('REGRESSÃO: externalReference puro (uuid, sem prefixo) segue pro fluxo PIX (cobrança), não pro boleto', async () => {
    const { user, cob } = await criarCobrancaPendente();
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_pix_regression',
        event: 'PAYMENT_RECEIVED',
        payment: { id: 'pay_regression', externalReference: cob.id, netValue: cob.liquidoCents / 100 },
      }),
    );
    expect(res.status).toBe(200);
    expect(processBoletoWebhookMock).not.toHaveBeenCalled();

    const [after] = await testDb.select().from(cobrancas).where(eq(cobrancas.id, cob.id));
    expect(after.status).toBe('paid');
    expect(await getSaldo(testDb, user.id)).toBe(cob.liquidoCents);
  });

  it('transação inexistente em TRANSFER_DONE → 200 (não deve escapar como 5xx)', async () => {
    // processTransferEvent lança DomainError('transação não encontrada', 'TRANSACAO_NOT_FOUND') —
    // NÃO é instanceof NotFoundError. O handler precisa tratar esse caso também, senão o erro
    // escaparia como exceção não capturada (quebrando a garantia de sempre-200 da Asaas).
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_t3',
        event: 'TRANSFER_DONE',
        transfer: { id: 'tra_3', externalReference: '00000000-0000-0000-0000-000000000000', failReason: null },
      }),
    );
    expect(res.status).toBe(200);
  });
});

// Roteamento por prefixo é lógica pura (parse de string + dispatch) — não toca o banco,
// então roda num describe SEM ensureMigrated pra dar sinal real mesmo sem Postgres local.
describe('handleAsaasWebhook — roteamento boleto (sem DB)', () => {
  beforeEach(() => {
    processBoletoWebhookMock.mockClear();
    fulfillBoletoDeliveryMock.mockClear();
    maybeAutoWithdrawMock.mockClear();
    processBoletoWebhookMock.mockResolvedValue({ processed: true, creditedUserId: undefined });
    maybeAutoWithdrawMock.mockResolvedValue(undefined);
    fulfillBoletoDeliveryMock.mockResolvedValue(undefined);
  });

  it('externalReference "boleto:<uuid>" roteia pro processBoletoWebhook com o UUID sem prefixo', async () => {
    const boletoId = '11111111-1111-1111-1111-111111111111';
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_boleto_1',
        event: 'PAYMENT_RECEIVED',
        payment: { id: 'pay_boleto_1', externalReference: `boleto:${boletoId}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(processBoletoWebhookMock).toHaveBeenCalledTimes(1);
    expect(processBoletoWebhookMock).toHaveBeenCalledWith(expect.anything(), {
      providerEventId: 'evt_boleto_1',
      externalId: boletoId,
      event: 'PAYMENT_RECEIVED',
      contraparte: undefined,
    });
  });

  it('creditou (creditedUserId truthy): dispara os hooks best-effort e continua 200 mesmo se AMBOS lançarem', async () => {
    const boletoId = '22222222-2222-2222-2222-222222222222';
    processBoletoWebhookMock.mockResolvedValueOnce({ processed: true, creditedUserId: 'u1' });
    maybeAutoWithdrawMock.mockRejectedValueOnce(new Error('withdraw boom'));
    fulfillBoletoDeliveryMock.mockRejectedValueOnce(new Error('delivery boom'));

    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_boleto_paid',
        event: 'PAYMENT_RECEIVED',
        payment: { id: 'pay_boleto_2', externalReference: `boleto:${boletoId}` },
      }),
    );

    // Ack-200 preservado apesar dos dois hooks lançarem (garantia: Asaas não pausa a fila).
    expect(res.status).toBe(200);
    expect(maybeAutoWithdrawMock).toHaveBeenCalledTimes(1);
    expect(fulfillBoletoDeliveryMock).toHaveBeenCalledTimes(1);
    expect(fulfillBoletoDeliveryMock).toHaveBeenCalledWith(expect.anything(), boletoId);
  });

  it('não creditou (creditedUserId undefined): NÃO dispara hooks best-effort', async () => {
    const boletoId = '33333333-3333-3333-3333-333333333333';
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_boleto_nopay',
        event: 'PAYMENT_OVERDUE',
        payment: { id: 'pay_boleto_3', externalReference: `boleto:${boletoId}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(maybeAutoWithdrawMock).not.toHaveBeenCalled();
    expect(fulfillBoletoDeliveryMock).not.toHaveBeenCalled();
  });
});

describe('handleAsaasWebhook — roteamento chave pix temporária (sem DB)', () => {
  beforeEach(() => {
    processTemporaryPixKeyPaymentMock.mockClear();
    processTemporaryPixKeyPaymentMock.mockResolvedValue({ processed: true, creditedUserId: undefined });
  });

  it('PAYMENT_RECEIVED sem externalReference e com pixTransaction roteia pra processTemporaryPixKeyPayment', async () => {
    const res = await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_1',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_1', billingType: 'PIX', pixTransaction: 'tx_1' },
    }));
    expect(res.status).toBe(200);
    expect(processTemporaryPixKeyPaymentMock).toHaveBeenCalledTimes(1);
    expect(processTemporaryPixKeyPaymentMock).toHaveBeenCalledWith(expect.anything(), expect.anything(), {
      providerEventId: 'evt_temp_1', paymentId: 'pay_temp_1', pixTransactionId: 'tx_1',
    });
  });

  it('creditou (creditedUserId truthy): dispara maybeAutoWithdraw best-effort mesmo se ele lançar', async () => {
    processTemporaryPixKeyPaymentMock.mockResolvedValueOnce({ processed: true, creditedUserId: 'u1' });
    maybeAutoWithdrawMock.mockClear();
    maybeAutoWithdrawMock.mockRejectedValueOnce(new Error('withdraw boom'));
    const res = await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_2',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_2', billingType: 'PIX', pixTransaction: 'tx_2' },
    }));
    expect(res.status).toBe(200); // ack preservado apesar do hook lançar
    expect(maybeAutoWithdrawMock).toHaveBeenCalledTimes(1);
  });

  it('cria notificação com nome do pagador ao creditar', async () => {
    criarNotificacaoMock.mockClear();
    sendPushToUserMock.mockClear();
    sendWebPushToUserMock.mockClear();
    processTemporaryPixKeyPaymentMock.mockResolvedValueOnce({
      processed: true, creditedUserId: 'u1', netAmountCents: 4800, payerName: 'ELIANE CRISTINA PINTO',
    });
    const res = await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_notif1',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_n1', billingType: 'PIX', pixTransaction: 'tx_n1' },
    }));
    expect(res.status).toBe(200);
    expect(criarNotificacaoMock).toHaveBeenCalledWith(expect.anything(), 'u1', {
      tipo: 'pix_recebido', titulo: 'PIX recebido',
      mensagem: `Você recebeu ${formatBRL(4800)} de ELIANE CRISTINA PINTO`,
    });
    expect(sendPushToUserMock).toHaveBeenCalledWith(expect.anything(), 'u1', 'PIX recebido', `Você recebeu ${formatBRL(4800)} de ELIANE CRISTINA PINTO`);
    expect(sendWebPushToUserMock).toHaveBeenCalledTimes(1);
  });

  it('sem payerName a mensagem omite o "de Fulano"; notificação falhando não quebra o ack', async () => {
    criarNotificacaoMock.mockClear();
    criarNotificacaoMock.mockRejectedValueOnce(new Error('notif boom'));
    processTemporaryPixKeyPaymentMock.mockResolvedValueOnce({
      processed: true, creditedUserId: 'u1', netAmountCents: 4800,
    });
    const res = await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_notif2',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_n2', billingType: 'PIX', pixTransaction: 'tx_n2' },
    }));
    expect(res.status).toBe(200);
    expect(criarNotificacaoMock).toHaveBeenCalledWith(expect.anything(), 'u1', {
      tipo: 'pix_recebido', titulo: 'PIX recebido', mensagem: `Você recebeu ${formatBRL(4800)}`,
    });
  });

  it('não creditou: nenhuma notificação', async () => {
    criarNotificacaoMock.mockClear();
    processTemporaryPixKeyPaymentMock.mockResolvedValueOnce({ processed: true, creditedUserId: undefined });
    await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_notif3',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_n3', billingType: 'PIX', pixTransaction: 'tx_n3' },
    }));
    expect(criarNotificacaoMock).not.toHaveBeenCalled();
  });

  it('sem pixTransaction: loga e faz ack, não chama processTemporaryPixKeyPayment', async () => {
    const res = await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_3',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_3', billingType: 'PIX' },
    }));
    expect(res.status).toBe(200);
    expect(processTemporaryPixKeyPaymentMock).not.toHaveBeenCalled();
  });

  it('cobrança normal (com externalReference) continua no fluxo antigo, não roteia pra chave temporária', async () => {
    const res = await handleAsaasWebhook(JSON.stringify({
      id: 'evt_temp_4',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_temp_4', billingType: 'PIX', externalReference: '00000000-0000-0000-0000-000000000000', pixTransaction: 'tx_4' },
    }));
    expect(res.status).toBe(200);
    expect(processTemporaryPixKeyPaymentMock).not.toHaveBeenCalled();
  });
});

// Roteamento por prefixo 'card:' é lógica pura de dispatch — sem DB, mesmo padrão do
// describe de roteamento boleto acima. processCardWebhook/sendCardDeliveryIfEnabled mockados.
describe('handleAsaasWebhook — roteamento cartão (sem DB)', () => {
  const cardId = '44444444-4444-4444-4444-444444444444';

  beforeEach(() => {
    processCardWebhookMock.mockClear();
    sendCardDeliveryIfEnabledMock.mockClear();
    processBoletoWebhookMock.mockClear();
    processCardWebhookMock.mockResolvedValue({ processed: true, creditedUserId: undefined });
    sendCardDeliveryIfEnabledMock.mockResolvedValue(undefined);
  });

  it('PAYMENT_CONFIRMED com externalReference "card:<uuid>" roteia pro processCardWebhook com event CONFIRMED e dispara sendCardDeliveryIfEnabled', async () => {
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_card_confirmed',
        event: 'PAYMENT_CONFIRMED',
        payment: { id: 'pay_card_1', externalReference: `card:${cardId}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(processCardWebhookMock).toHaveBeenCalledTimes(1);
    expect(processCardWebhookMock).toHaveBeenCalledWith(expect.anything(), {
      providerEventId: 'evt_card_confirmed',
      cardCobrancaId: cardId,
      event: 'CONFIRMED',
    });
    expect(sendCardDeliveryIfEnabledMock).toHaveBeenCalledTimes(1);
    expect(sendCardDeliveryIfEnabledMock).toHaveBeenCalledWith(expect.anything(), cardId);
  });

  it('PAYMENT_RECEIVED com externalReference "card:<uuid>" roteia com event RECEIVED e NÃO dispara entrega', async () => {
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_card_received',
        event: 'PAYMENT_RECEIVED',
        payment: { id: 'pay_card_2', externalReference: `card:${cardId}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(processCardWebhookMock).toHaveBeenCalledTimes(1);
    expect(processCardWebhookMock).toHaveBeenCalledWith(expect.anything(), {
      providerEventId: 'evt_card_received',
      cardCobrancaId: cardId,
      event: 'RECEIVED',
    });
    expect(sendCardDeliveryIfEnabledMock).not.toHaveBeenCalled();
  });

  it('PAYMENT_CHARGEBACK_REQUESTED com externalReference "card:<uuid>" roteia com event CHARGEBACK', async () => {
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_card_chargeback',
        event: 'PAYMENT_CHARGEBACK_REQUESTED',
        payment: { id: 'pay_card_3', externalReference: `card:${cardId}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(processCardWebhookMock).toHaveBeenCalledTimes(1);
    expect(processCardWebhookMock).toHaveBeenCalledWith(expect.anything(), {
      providerEventId: 'evt_card_chargeback',
      cardCobrancaId: cardId,
      event: 'CHARGEBACK',
    });
    expect(sendCardDeliveryIfEnabledMock).not.toHaveBeenCalled();
  });

  it('PAYMENT_REFUNDED com externalReference "card:<uuid>" roteia com event REFUNDED', async () => {
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_card_refunded',
        event: 'PAYMENT_REFUNDED',
        payment: { id: 'pay_card_4', externalReference: `card:${cardId}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(processCardWebhookMock).toHaveBeenCalledTimes(1);
    expect(processCardWebhookMock).toHaveBeenCalledWith(expect.anything(), {
      providerEventId: 'evt_card_refunded',
      cardCobrancaId: cardId,
      event: 'REFUNDED',
    });
  });

  it('evento card:* SEM mapeamento (ex. PAYMENT_UPDATED) é ack silencioso — não chama processCardWebhook nem cai no fluxo PIX/boleto', async () => {
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_card_unmapped',
        event: 'PAYMENT_UPDATED',
        payment: { id: 'pay_card_5', externalReference: `card:${cardId}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(processCardWebhookMock).not.toHaveBeenCalled();
    expect(processBoletoWebhookMock).not.toHaveBeenCalled();
  });

  it('evento card:* NÃO cai no fluxo de cobrança PIX/boleto (processBoletoWebhook não é chamado em PAYMENT_CONFIRMED)', async () => {
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_card_no_pix',
        event: 'PAYMENT_CONFIRMED',
        payment: { id: 'pay_card_6', externalReference: `card:${cardId}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(processBoletoWebhookMock).not.toHaveBeenCalled();
    expect(processCardWebhookMock).toHaveBeenCalledTimes(1);
  });

  it('falha em sendCardDeliveryIfEnabled não quebra o ack-200', async () => {
    sendCardDeliveryIfEnabledMock.mockRejectedValueOnce(new Error('delivery boom'));
    const res = await handleAsaasWebhook(
      JSON.stringify({
        id: 'evt_card_delivery_fail',
        event: 'PAYMENT_CONFIRMED',
        payment: { id: 'pay_card_7', externalReference: `card:${cardId}` },
      }),
    );
    expect(res.status).toBe(200);
    expect(sendCardDeliveryIfEnabledMock).toHaveBeenCalledTimes(1);
  });
});
