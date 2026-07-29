import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import {
  listarUsuarios, detalheUsuario, suspenderUsuario, reativarUsuario, ajustarLimiteDiario, revisarKyc, montarDossie,
  creditarSaldoManual, debitarSaldoManual, saldoPorCarteira,
} from './usuarios';
import { DomainError, InsufficientFundsError } from '@/lib/errors';

vi.mock('@/lib/email/send', () => ({
  sendAccountDeactivatedEmail: vi.fn().mockResolvedValue(undefined),
}));

describe('admin/usuarios listar+detalhe', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('listarUsuarios busca por email e pagina', async () => {
    const { user } = await createUser({ saldo: 5000 });
    await testDb.update(users).set({ email: 'alvo@test.com', fullName: 'Fulano', username: 'fulano' }).where(eq(users.id, user.id));
    await createUser({});
    const res = await listarUsuarios(testDb, { q: 'alvo@test.com', limit: 10, offset: 0 });
    expect(res.total).toBe(1);
    expect(res.items[0].email).toBe('alvo@test.com');
    expect(res.items[0].saldoDisponivelCents).toBe(5000);
  });

  it('detalheUsuario retorna cadastro + saldo', async () => {
    const { user } = await createUser({ saldo: 12345, dailyLimit: 700000 });
    const d = await detalheUsuario(testDb, user.id);
    expect(d).not.toBeNull();
    expect(d!.saldoDisponivelCents).toBe(12345);
    expect(d!.dailyLimitCents).toBe(700000);
  });
});

describe('admin/usuarios ações', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('suspende e reativa', async () => {
    const { user } = await createUser({});
    await suspenderUsuario(testDb, user.id);
    let [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.status).toBe('suspended');
    await reativarUsuario(testDb, user.id);
    [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.status).toBe('active');
  });

  it('ajustarLimiteDiario valida >= 0', async () => {
    const { user } = await createUser({});
    await ajustarLimiteDiario(testDb, user.id, 999999);
    expect((await detalheUsuario(testDb, user.id))!.dailyLimitCents).toBe(999999);
    await expect(ajustarLimiteDiario(testDb, user.id, -1)).rejects.toBeInstanceOf(DomainError);
  });

  it('revisarKyc força o status', async () => {
    const { user } = await createUser({ kycStatus: 'in_review' });
    await revisarKyc(testDb, user.id, 'approved');
    const [u] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(u.kycStatus).toBe('approved');
  });

  it('dispara sendAccountDeactivatedEmail best-effort ao suspender', async () => {
    vi.clearAllMocks();
    const { sendAccountDeactivatedEmail } = await import('@/lib/email/send');
    const { user } = await createUser({});
    await testDb.update(users).set({ email: 'suspenso@teste.com', fullName: 'Suspenso Teste' }).where(eq(users.id, user.id));

    await suspenderUsuario(testDb, user.id);

    expect(sendAccountDeactivatedEmail).toHaveBeenCalledWith('suspenso@teste.com', 'Suspenso Teste');
  });
});

describe('admin/usuarios crédito/débito manual por carteira', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('saldoPorCarteira reflete o saldo real de cada carteira', async () => {
    const { user } = await createUser({ saldo: 30000, saldoOnlyup: 10000, saldoGgpix: 20000 });
    const s = await saldoPorCarteira(testDb, user.id);
    expect(s).toEqual({ onlyup: 10000, ggpix: 20000, asaas: 0, efi: 0 });
  });

  it('creditarSaldoManual credita a carteira escolhida e some no saldo total', async () => {
    const { user } = await createUser({ saldo: 0 });
    await creditarSaldoManual(testDb, user.id, 'asaas', 5000, 'crédito de teste');
    expect(await saldoPorCarteira(testDb, user.id)).toEqual({ onlyup: 0, ggpix: 0, asaas: 5000, efi: 0 });
  });

  it('debitarSaldoManual debita a carteira escolhida', async () => {
    const { user } = await createUser({ saldo: 20000, saldoOnlyup: 20000 });
    await debitarSaldoManual(testDb, user.id, 'onlyup', 8000, 'correção de crédito indevido');
    expect(await saldoPorCarteira(testDb, user.id)).toEqual({ onlyup: 12000, ggpix: 0, asaas: 0, efi: 0 });
  });

  it('debitarSaldoManual nunca deixa a carteira negativa', async () => {
    const { user } = await createUser({ saldo: 5000, saldoOnlyup: 5000 });
    await expect(debitarSaldoManual(testDb, user.id, 'onlyup', 9000, 'teste')).rejects.toBeInstanceOf(InsufficientFundsError);
    expect((await saldoPorCarteira(testDb, user.id)).onlyup).toBe(5000);
  });
});

describe('admin/usuarios montarDossie', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('montarDossie reúne cadastro, dispositivos, logins e transações', async () => {
    const { user } = await createUser({ saldo: 10000 });
    const { recordLoginEvent } = await import('./login-events');
    await recordLoginEvent(testDb, { userId: user.id, identifier: 'x', ip: '1.1.1.1', userAgent: 'Chrome', success: true });
    const d = await montarDossie(testDb, user.id);
    expect(d).not.toBeNull();
    expect(d!.cadastro.id).toBe(user.id);
    expect(d!.dispositivos.length).toBe(1);
    expect(d!.logins.length).toBe(1);
    expect(Array.isArray(d!.transacoes)).toBe(true);
    expect(typeof d!.geradoEm).toBe('string');
  });
});
