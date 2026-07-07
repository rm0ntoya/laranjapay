import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { listarUsuarios, detalheUsuario, suspenderUsuario, reativarUsuario, ajustarLimiteDiario, revisarKyc, montarDossie } from './usuarios';
import { DomainError } from '@/lib/errors';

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
