import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { transacoes } from '@/db/schema';
import { listarTransacoes, obterTransacao } from '@/services/extrato';
import { toTxView } from '@/adapters/transacao';

describe('extrato.functions (service-level behavior backing listarTransacoesFn/obterTransacaoFn)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lista transações do usuário mapeadas para TxView (valores em reais)', async () => {
    const { user } = await createUser();

    await testDb.insert(transacoes).values({
      userId: user.id,
      direcao: 'cash_in',
      estado: 'completed',
      valorBaseCents: 5000,
      taxaCents: 100,
      liquidoCents: 4900,
      contraparte: 'Cliente X',
      idempotencyKey: 'idem-1',
    });

    const r = await listarTransacoes(testDb, user.id, {});
    expect(r.items).toHaveLength(1);

    const view = r.items.map(toTxView);
    expect(view[0]).toMatchObject({
      id: expect.any(String),
      tipo: 'recebido',
      status: 'concluido',
      contraparte: 'Cliente X',
      valor: 50,
      data: expect.any(String),
    });
  });

  it('anti-IDOR: obterTransacao não retorna transação de outro usuário', async () => {
    const { user: userA } = await createUser();
    const { user: userB } = await createUser();

    const [txA] = await testDb.insert(transacoes).values({
      userId: userA.id,
      direcao: 'cash_in',
      estado: 'completed',
      valorBaseCents: 1000,
      taxaCents: 0,
      liquidoCents: 1000,
      contraparte: 'Alguém',
      idempotencyKey: 'idem-a',
    }).returning();

    const asOwner = await obterTransacao(testDb, userA.id, txA.id);
    expect(asOwner).not.toBeNull();
    expect(asOwner?.id).toBe(txA.id);

    const asOther = await obterTransacao(testDb, userB.id, txA.id);
    expect(asOther).toBeNull();
  });

  it('filtro busca restringe por contraparte', async () => {
    const { user } = await createUser();

    await testDb.insert(transacoes).values([
      {
        userId: user.id,
        direcao: 'cash_in',
        estado: 'completed',
        valorBaseCents: 1000,
        taxaCents: 0,
        liquidoCents: 1000,
        contraparte: 'Mercado São João',
        idempotencyKey: 'idem-1',
      },
      {
        userId: user.id,
        direcao: 'cash_out',
        estado: 'completed',
        valorBaseCents: 2000,
        taxaCents: 0,
        liquidoCents: -2000,
        contraparte: 'Fornecedor ABC',
        idempotencyKey: 'idem-2',
      },
    ]);

    const r = await listarTransacoes(testDb, user.id, { busca: 'mercado' });
    expect(r.items).toHaveLength(1);
    expect(r.items[0].contraparte).toBe('Mercado São João');
  });
});
