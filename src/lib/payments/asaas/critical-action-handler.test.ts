import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { transacoes, temporaryPixKeys } from '@/db/schema';
import { debitCashOut, setCashOutProviderRef } from '@/services/ledger';
import { handleAsaasCriticalAction } from './critical-action-handler';

async function jsonOf(res: Response) {
  return JSON.parse(await res.text());
}

describe('handleAsaasCriticalAction', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  describe('TRANSFER', () => {
    it('aprova quando externalReference e valor batem com uma transação em processing', async () => {
      const { user } = await createUser({ saldo: 10000, saldoOnlyup: 10000 });
      const { transacaoId } = await debitCashOut(testDb, {
        userId: user.id, amountCents: 5000, taxaCents: 0, custoGatewayCents: 0,
        provider: 'onlyup', idempotencyKey: 'idem-1', pixKey: 'a@a.com', pixKeyType: 'email',
      });
      await setCashOutProviderRef(testDb, transacaoId, 'transfer_abc');

      const res = await handleAsaasCriticalAction(JSON.stringify({
        type: 'TRANSFER',
        transfer: { id: 'transfer_abc', value: 50, externalReference: transacaoId, pixAddressKey: 'a@a.com' },
      }), testDb);

      expect(res.status).toBe(200);
      expect(await jsonOf(res)).toEqual({ status: 'APPROVED' });
    });

    it('recusa quando o valor não confere com a transação registrada', async () => {
      const { user } = await createUser({ saldo: 10000, saldoOnlyup: 10000 });
      const { transacaoId } = await debitCashOut(testDb, {
        userId: user.id, amountCents: 5000, taxaCents: 0, custoGatewayCents: 0,
        provider: 'onlyup', idempotencyKey: 'idem-2', pixKey: 'a@a.com', pixKeyType: 'email',
      });

      const res = await handleAsaasCriticalAction(JSON.stringify({
        type: 'TRANSFER',
        transfer: { id: 'transfer_xyz', value: 999, externalReference: transacaoId, pixAddressKey: 'a@a.com' },
      }), testDb);

      const body = await jsonOf(res);
      expect(res.status).toBe(200);
      expect(body.status).toBe('REFUSED');
      expect(body.refuseReason).toMatch(/valor/);
    });

    it('SEGURANÇA: recusa quando a chave Pix de destino é diferente da registrada (redirecionamento)', async () => {
      const { user } = await createUser({ saldo: 10000, saldoOnlyup: 10000 });
      const { transacaoId } = await debitCashOut(testDb, {
        userId: user.id, amountCents: 5000, taxaCents: 0, custoGatewayCents: 0,
        provider: 'onlyup', idempotencyKey: 'idem-dest', pixKey: 'vitima@a.com', pixKeyType: 'email',
      });

      // mesmo externalReference e valor, mas pixAddressKey trocada pra outra chave —
      // é exatamente o ataque que esse mecanismo existe pra impedir.
      const res = await handleAsaasCriticalAction(JSON.stringify({
        type: 'TRANSFER',
        transfer: { id: 'transfer_evil', value: 50, externalReference: transacaoId, pixAddressKey: 'atacante@evil.com' },
      }), testDb);

      const body = await jsonOf(res);
      expect(body.status).toBe('REFUSED');
      expect(body.refuseReason).toMatch(/destino/);
    });

    it('recusa quando falta pixAddressKey no payload', async () => {
      const { user } = await createUser({ saldo: 10000, saldoOnlyup: 10000 });
      const { transacaoId } = await debitCashOut(testDb, {
        userId: user.id, amountCents: 5000, taxaCents: 0, custoGatewayCents: 0,
        provider: 'onlyup', idempotencyKey: 'idem-nodest', pixKey: 'a@a.com', pixKeyType: 'email',
      });

      const res = await handleAsaasCriticalAction(JSON.stringify({
        type: 'TRANSFER',
        transfer: { id: 'transfer_nodest', value: 50, externalReference: transacaoId },
      }), testDb);

      expect((await jsonOf(res)).status).toBe('REFUSED');
    });

    it('recusa quando externalReference não corresponde a nenhuma transação', async () => {
      const res = await handleAsaasCriticalAction(JSON.stringify({
        type: 'TRANSFER',
        transfer: { id: 'transfer_ghost', value: 10, externalReference: '00000000-0000-0000-0000-000000000000', pixAddressKey: 'x@x.com' },
      }), testDb);

      const body = await jsonOf(res);
      expect(body.status).toBe('REFUSED');
      expect(body.refuseReason).toMatch(/não encontrada/);
    });

    it('recusa quando falta externalReference (não dá pra correlacionar)', async () => {
      const res = await handleAsaasCriticalAction(JSON.stringify({
        type: 'TRANSFER',
        transfer: { id: 'transfer_no_ref', value: 10, pixAddressKey: 'x@x.com' },
      }), testDb);

      expect((await jsonOf(res)).status).toBe('REFUSED');
    });
  });

  describe('exclusão de chave Pix (tipo não documentado)', () => {
    it('aprova quando o payload referencia uma chave nossa aguardando exclusão (EXPIRING)', async () => {
      const [key] = await testDb.insert(temporaryPixKeys).values({
        providerKeyId: 'addr_expiring_1', pixKey: 'evp-1', status: 'EXPIRING',
      }).returning();

      const res = await handleAsaasCriticalAction(JSON.stringify({
        type: 'PIX_ADDRESS_KEY_DELETION',
        addressKey: { id: key.providerKeyId },
      }), testDb);

      expect(await jsonOf(res)).toEqual({ status: 'APPROVED' });
    });

    it('aprova quando a chave está em DELETION_REQUESTED', async () => {
      const [key] = await testDb.insert(temporaryPixKeys).values({
        providerKeyId: 'addr_del_req_1', pixKey: 'evp-2', status: 'DELETION_REQUESTED',
      }).returning();

      const res = await handleAsaasCriticalAction(JSON.stringify({
        type: 'SOME_UNKNOWN_TYPE',
        payload: { key: key.providerKeyId },
      }), testDb);

      expect(await jsonOf(res)).toEqual({ status: 'APPROVED' });
    });

    it('NUNCA aprova uma chave ainda ASSIGNED/AVAILABLE via esse caminho', async () => {
      const [key] = await testDb.insert(temporaryPixKeys).values({
        providerKeyId: 'addr_assigned_1', pixKey: 'evp-3', status: 'ASSIGNED',
      }).returning();

      const res = await handleAsaasCriticalAction(JSON.stringify({
        type: 'PIX_ADDRESS_KEY_DELETION',
        addressKey: { id: key.providerKeyId },
      }), testDb);

      expect((await jsonOf(res)).status).toBe('REFUSED');
    });

    it('recusa tipo desconhecido sem nenhum id reconhecível', async () => {
      const res = await handleAsaasCriticalAction(JSON.stringify({
        type: 'BILL',
        bill: { id: 999, value: 20 },
      }), testDb);

      const body = await jsonOf(res);
      expect(body.status).toBe('REFUSED');
      expect(body.refuseReason).toMatch(/não reconhecido/);
    });
  });

  it('recusa payload JSON inválido sem lançar exceção', async () => {
    const res = await handleAsaasCriticalAction('{not json', testDb);
    expect(res.status).toBe(200);
    expect((await jsonOf(res)).status).toBe('REFUSED');
  });

  it('SEGURANÇA: erro inesperado (ex.: falha de DB) nunca escapa como exceção — sempre 200 REFUSED', async () => {
    const brokenDb = {
      select: () => { throw new Error('conexão perdida'); },
    } as unknown as typeof testDb;

    const res = await handleAsaasCriticalAction(JSON.stringify({
      type: 'TRANSFER',
      transfer: { id: 't1', value: 10, externalReference: 'x', pixAddressKey: 'a@a.com' },
    }), brokenDb);

    expect(res.status).toBe(200);
    expect((await jsonOf(res)).status).toBe('REFUSED');
  });
});
