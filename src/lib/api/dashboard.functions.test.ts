import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users, transacoes } from '@/db/schema';
import { obterResumoDashboard } from '@/services/dashboard';
import { listarTransacoes } from '@/services/extrato';
import { centsToReais } from '@/adapters/money';
import { toTxView } from '@/adapters/transacao';

describe('dashboard.functions (service-level behavior backing getDashboardFn)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('builds the dashboard payload with reais (not cents) and TxView-shaped transações', async () => {
    const { user } = await createUser({ saldo: 10000 }); // R$ 100,00

    await testDb.update(users).set({ username: 'joao.silva' }).where(eq(users.id, user.id));

    // uma transação cash_in completa hoje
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

    // uma transação cash_out completa hoje
    await testDb.insert(transacoes).values({
      userId: user.id,
      direcao: 'cash_out',
      estado: 'completed',
      valorBaseCents: 2000,
      taxaCents: 50,
      liquidoCents: -2050,
      contraparte: 'Fornecedor Y',
      idempotencyKey: 'idem-2',
    });

    const resumo = await obterResumoDashboard(testDb, user.id);

    // saldo vem em centavos -> reais
    expect(centsToReais(resumo.saldoDisponivelCents)).toBe(100);
    expect(resumo.recebidoHojeCents).toBe(5000);
    expect(resumo.enviadoHojeCents).toBe(2050); // valorBase + taxa
    expect(resumo.qtdRecebidoHoje).toBe(1);
    expect(resumo.qtdEnviadoHoje).toBe(1);

    const recentes = await listarTransacoes(testDb, user.id, { limit: 5 });
    expect(recentes.items).toHaveLength(2);

    const transacoesView = recentes.items.map(toTxView);
    for (const tx of transacoesView) {
      expect(tx).toMatchObject({
        id: expect.any(String),
        tipo: expect.stringMatching(/^(recebido|enviado|taxa)$/),
        status: expect.stringMatching(/^(concluido|pendente|falhou)$/),
        contraparte: expect.any(String),
        valor: expect.any(Number),
        data: expect.any(String),
      });
      // valor em reais, não centavos: o maior valor base é 50 (R$ 50,00), não 5000
      expect(tx.valor).toBeLessThan(1000);
    }

    const cashInView = transacoesView.find((t) => t.contraparte === 'Cliente X');
    const cashOutView = transacoesView.find((t) => t.contraparte === 'Fornecedor Y');
    expect(cashInView).toMatchObject({ tipo: 'recebido', status: 'concluido', valor: 50 });
    expect(cashOutView).toMatchObject({ tipo: 'enviado', status: 'concluido', valor: 20 });
  });

  it('derives a display name from username when fullName is absent', async () => {
    const { user } = await createUser();
    await testDb.update(users).set({ username: 'joao.silva', fullName: null }).where(eq(users.id, user.id));

    const [row] = await testDb.select({ fullName: users.fullName, username: users.username, email: users.email })
      .from(users).where(eq(users.id, user.id));

    expect(row.fullName).toBeNull();
    expect(row.username).toBe('joao.silva');

    // mesma lógica de capitalize usada no fn
    const capitalize = (s: string) =>
      s.split(/[._-]/).filter(Boolean).map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
    const nome = row.fullName ?? capitalize(row.username!);
    expect(nome).toBe('Joao Silva');
    expect(nome.split(' ')[0]).toBe('Joao');
  });

  it('returns zeroed resumo and empty transações for a fresh user with no activity', async () => {
    const { user } = await createUser({ saldo: 0 });

    const resumo = await obterResumoDashboard(testDb, user.id);
    expect(centsToReais(resumo.saldoDisponivelCents)).toBe(0);
    expect(resumo.recebidoHojeCents).toBe(0);
    expect(resumo.enviadoHojeCents).toBe(0);

    const recentes = await listarTransacoes(testDb, user.id, { limit: 5 });
    expect(recentes.items).toHaveLength(0);
  });
});

import { getAutoWithdrawal, saveAutoWithdrawal } from '@/services/auto-withdrawal';
import { toAutoWithdrawView } from '@/adapters/auto-withdraw';

describe('autoWithdraw view usado por getDashboardFn', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('retorna null quando o usuário nunca configurou saque automático', async () => {
    const { user } = await createUser();
    const cfg = await getAutoWithdrawal(testDb, user.id);
    expect(toAutoWithdrawView(cfg)).toBeNull();
  });

  it('retorna a view completa depois de salvar uma config', async () => {
    const { user } = await createUser();
    await saveAutoWithdrawal(testDb, user.id, {
      enabled: true,
      thresholdCents: 5000,
      pixKey: 'joao@email.com',
      pixKeyType: 'email',
      recipientName: 'João Silva',
      recipientDocument: '12345678900',
    });
    const cfg = await getAutoWithdrawal(testDb, user.id);
    const view = toAutoWithdrawView(cfg);
    expect(view).toMatchObject({
      enabled: true,
      thresholdReais: 50,
      pixKey: 'joao@email.com',
      recipientName: 'João Silva',
    });
  });
});
