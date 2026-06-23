import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { setSecurityKey } from '@/services/security-key';
import { getSaldo } from '@/services/ledger';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { criarEnvio } from '@/services/envio';
import { SecurityKeyError, NotVerifiedError } from '@/lib/errors';

const RECIPIENT = { pixKey: 'maria@example.com', pixKeyType: 'email' as const, recipientName: 'Maria Teste', recipientDocument: '52998224725' };

// Estes testes exercitam, no nível de serviço, exatamente as garantias que
// `criarEnvioFn` (src/lib/api/envio.functions.ts) delega para `criarEnvio`:
// gating de KYC, PIN de 6 dígitos (securityKey) e idempotência.
describe('criarEnvioFn (regras de segurança via criarEnvio)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('happy path: usuário aprovado, PIN correto e saldo suficiente -> debita e completa', async () => {
    const { user } = await createUser({ saldo: 100000, kycStatus: 'approved' });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockGgpix();

    const result = await criarEnvio(testDb, bspay, {
      userId: user.id,
      amountCents: 50000,
      securityKey: '246810',
      idempotencyKey: 'fn-env-1',
      ...RECIPIENT,
    });

    expect(['completed', 'processing']).toContain(result.status);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - result.totalDebitCents);
  });

  it('PIN incorreto -> SecurityKeyError, sem debitar', async () => {
    const { user } = await createUser({ saldo: 100000, kycStatus: 'approved' });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockGgpix();

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id,
      amountCents: 50000,
      securityKey: '999999',
      idempotencyKey: 'fn-env-2',
      ...RECIPIENT,
    })).rejects.toBeInstanceOf(SecurityKeyError);

    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });

  it('KYC não aprovado -> erro de gating, sem debitar', async () => {
    const { user } = await createUser({ saldo: 100000, kycStatus: 'pending' });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockGgpix();

    await expect(criarEnvio(testDb, bspay, {
      userId: user.id,
      amountCents: 50000,
      securityKey: '246810',
      idempotencyKey: 'fn-env-3',
      ...RECIPIENT,
    })).rejects.toBeInstanceOf(NotVerifiedError);

    expect(await getSaldo(testDb, user.id)).toBe(100000);
  });

  it('idempotência: mesma idempotencyKey duas vezes não debita em dobro e retorna a mesma transação', async () => {
    const { user } = await createUser({ saldo: 100000, kycStatus: 'approved' });
    await setSecurityKey(testDb, user.id, '246810');
    const bspay = createMockGgpix();

    const args = {
      userId: user.id,
      amountCents: 50000,
      securityKey: '246810',
      idempotencyKey: 'fn-env-4',
      ...RECIPIENT,
    };

    const first = await criarEnvio(testDb, bspay, args);
    const second = await criarEnvio(testDb, bspay, args);

    expect(second.transacaoId).toBe(first.transacaoId);
    expect(await getSaldo(testDb, user.id)).toBe(100000 - first.totalDebitCents);
  });
});
