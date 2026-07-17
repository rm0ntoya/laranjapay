import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { setSecurityKey } from '@/services/security-key';
import { getSaldo } from '@/services/ledger';
import { createMockGgpix } from '@/lib/payments/ggpix/mock';
import { criarEnvio } from '@/services/envio';
import { SecurityKeyError, NotVerifiedError } from '@/lib/errors';
import { setKycEnabled } from '@/services/platform-settings';

const RECIPIENT = { pixKey: 'maria@example.com', pixKeyType: 'email' as const, recipientName: 'Maria Teste', recipientDocument: '52998224725' };

// `criarEnvioFn` é um TanStack Start server function: sem a transformação babel
// de build, chamá-lo diretamente em Vitest não exercita o validator do zod nem
// o middleware junto com o handler (o pipeline client/server se divide de um
// jeito que não reproduz o comportamento real fora do runtime compilado — ver
// node_modules/@tanstack/start-client-core/src/createServerFn.ts). Por isso,
// assim como os outros testes deste arquivo, a asserção de contrato roda no
// nível de código-fonte: garante que o handler resolve o provedor via
// `getPixProvider(wallet)` — nunca mais importando `pix` (OnlyUp) hardcoded —
// e que `wallet` tem default 'onlyup' (PIX Principal volta a ser a carteira
// padrão agora que o cash-out via OnlyUp funciona, Task 4).
describe('criarEnvioFn resolve o provedor via getPixProvider(wallet)', () => {
  it('não importa mais `pix` hardcoded — usa getPixProvider(data.wallet), com default "onlyup"', async () => {
    const path = fileURLToPath(new URL('./envio.functions.ts', import.meta.url));
    const src = await readFile(path, 'utf-8');

    expect(src).not.toMatch(/\{\s*pix\s*\}\s*=\s*await import\(\s*['"]@\/lib\/payments\/instance['"]\s*\)/);
    expect(src).toMatch(/getPixProvider\s*\(\s*data\.wallet\s*\)/);
    expect(src).toMatch(/wallet:\s*z\.enum\(\['onlyup',\s*'ggpix',\s*'asaas',\s*'efi'\]\)\.optional\(\)\.default\(['"]onlyup['"]\)/);
  });

  it('NÃO checa assertWalletEnabled — toggle de carteira só bloqueia cash-in, saldo existente continua sacável mesmo com a carteira desativada', async () => {
    const path = fileURLToPath(new URL('./envio.functions.ts', import.meta.url));
    const src = await readFile(path, 'utf-8');

    expect(src).not.toMatch(/assertWalletEnabled\s*\(/);
  });
});

// Estes testes exercitam, no nível de serviço, exatamente as garantias que
// `criarEnvioFn` (src/lib/api/envio.functions.ts) delega para `criarEnvio`:
// gating de KYC, PIN de 6 dígitos (securityKey) e idempotência.
describe('criarEnvioFn (regras de segurança via criarEnvio)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('happy path: usuário aprovado, PIN correto e saldo suficiente -> debita e completa', async () => {
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000, kycStatus: 'approved' });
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
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000, kycStatus: 'approved' });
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
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000, kycStatus: 'pending' });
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
    const { user } = await createUser({ saldo: 100000, saldoGgpix: 100000, kycStatus: 'approved' });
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
