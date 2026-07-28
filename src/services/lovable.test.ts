import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { lovableAccounts, platformSettings, linkPlans } from '@/db/schema';

describe('schema lovable', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('lovable_accounts existe e aceita insert mínimo', async () => {
    const [u] = await testDb.execute(sql`
      INSERT INTO users (email, password_hash, full_name, cpf)
      VALUES ('dono@x.com', 'x', 'Dono', '00000000001') RETURNING id
    `).then((r) => r as unknown as { id: string }[]);

    const [row] = await testDb.insert(lovableAccounts).values({
      userId: u.id, email: 'conta@lovable.com', accessDays: 30,
    }).returning();

    expect(row.source).toBe('manual');
    expect(row.status).toBe('active');
    expect(row.lovableUserId).toBeNull();
    expect(row.accessExpiresAt).toBeNull();
  });

  it('platform_settings tem os defaults de Lovable', async () => {
    const [row] = await testDb.insert(platformSettings).values({ id: 'global' }).returning();
    expect(row.lovableFeeBps).toBe(2000);
    expect(row.lovableExtensionUrl).toBe('');
  });

  it('link_plans aceita delivery_type lovable_account com dias de acesso', async () => {
    // o enum precisa aceitar o valor novo; a coluna precisa existir
    const cols = await testDb.execute(sql`
      SELECT column_name FROM information_schema.columns
       WHERE table_name = 'link_plans' AND column_name = 'lovable_access_days'
    `);
    expect((cols as unknown as unknown[]).length).toBe(1);
    expect(linkPlans.lovableAccessDays).toBeDefined();
  });
});

vi.mock('@/lib/lovable/client', () => ({
  adminCreateUser: vi.fn(),
  adminListUsers: vi.fn(),
  adminPatchUser: vi.fn(),
  adminDeleteUser: vi.fn(),
}));

import * as client from '@/lib/lovable/client';
import {
  gerarSenha, criarConta, listarContas, estenderAcesso, desvincularDispositivo, deletarConta,
} from './lovable';
import { DomainError, NotFoundError } from '@/lib/errors';

const LOVABLE_ID = '22222222-2222-2222-2222-222222222222';

function fakeUser(over: Partial<client.LovableUser> = {}): client.LovableUser {
  return {
    id: LOVABLE_ID, email: 'conta@lovable.com', name: 'Conta', isActive: true,
    accessExpiresAt: null, deviceId: null, boundAt: null, lastSeenAt: null, ...over,
  };
}

let cpfSeq = 0;

/** Cria um usuário LaranjaPay e devolve o id. Cada chamada usa um CPF novo (coluna
 *  única) — não dá pra fixar um CPF fixo, os testes criam vários donos por caso. */
async function criarDono(email = 'dono@x.com'): Promise<string> {
  const cpf = String(++cpfSeq).padStart(11, '0');
  const rows = await testDb.execute(sql`
    INSERT INTO users (email, password_hash, full_name, cpf)
    VALUES (${email}, 'x', 'Dono', ${cpf}) RETURNING id
  `);
  return (rows as unknown as { id: string }[])[0].id;
}

describe('services/lovable — contas manuais', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); vi.resetAllMocks(); });

  it('gerarSenha devolve senha de pelo menos 12 caracteres, diferente a cada chamada', () => {
    const a = gerarSenha();
    const b = gerarSenha();
    expect(a.length).toBeGreaterThanOrEqual(12);
    expect(a).not.toBe(b);
  });

  it('criarConta chama a Lambda, grava a posse e devolve a senha uma vez', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser({ accessExpiresAt: new Date('2026-09-01') }));

    const { conta, password } = await criarConta(testDb, {
      userId: dono, email: 'conta@lovable.com', name: 'Conta', accessDays: 30,
    });

    expect(client.adminCreateUser).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'conta@lovable.com', accessDays: 30 }),
    );
    expect(password.length).toBeGreaterThanOrEqual(12);
    expect(conta.source).toBe('manual');
    expect(conta.status).toBe('active');

    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.userId).toBe(dono);
    expect(row.lovableUserId).toBe(LOVABLE_ID);
    // a senha NUNCA é persistida
    expect(JSON.stringify(row)).not.toContain(password);
  });

  it('criarConta usa a senha informada quando ela vem preenchida', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { password } = await criarConta(testDb, {
      userId: dono, email: 'c@l.com', password: 'minhasenha123', accessDays: null,
    });
    expect(password).toBe('minhasenha123');
    expect(vi.mocked(client.adminCreateUser).mock.calls[0][0].password).toBe('minhasenha123');
  });

  it('criarConta recusa senha curta sem chamar a Lambda', async () => {
    const dono = await criarDono();
    await expect(criarConta(testDb, { userId: dono, email: 'c@l.com', password: 'curta', accessDays: null }))
      .rejects.toBeInstanceOf(DomainError);
    expect(client.adminCreateUser).not.toHaveBeenCalled();
  });

  it('criarConta recusa email inválido sem chamar a Lambda', async () => {
    const dono = await criarDono();
    await expect(criarConta(testDb, { userId: dono, email: 'nao-e-email', accessDays: null }))
      .rejects.toBeInstanceOf(DomainError);
    expect(client.adminCreateUser).not.toHaveBeenCalled();
  });

  it('criarConta não grava nada se a Lambda falhar', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockRejectedValue(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));
    await expect(criarConta(testDb, { userId: dono, email: 'c@l.com', accessDays: null })).rejects.toThrow();
    expect(await testDb.select().from(lovableAccounts)).toHaveLength(0);
  });

  it('listarContas enriquece com o estado remoto e some com contas de outro dono', async () => {
    const dono = await criarDono('a@x.com');
    const outro = await criarDono('b@x.com');
    // a Lambda ecoa o e-mail recebido (ela usa citext) — o mock precisa refletir isso,
    // senão as duas contas colidem no mesmo e-mail fixo.
    vi.mocked(client.adminCreateUser).mockImplementation(async (args) => fakeUser({ email: args.email }));
    await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    await criarConta(testDb, { userId: outro, email: 'dele@l.com', accessDays: 30 });

    vi.mocked(client.adminListUsers).mockResolvedValue([
      fakeUser({ deviceId: 'dev_abc', lastSeenAt: new Date('2026-07-20') }),
    ]);

    const { contas, stale } = await listarContas(testDb, dono);
    expect(contas).toHaveLength(1);
    expect(contas[0].email).toBe('minha@l.com');
    expect(contas[0].deviceBound).toBe(true);
    expect(stale).toBe(false);
  });

  it('listarContas marca stale quando a Lambda está fora, sem estourar', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminListUsers).mockRejectedValue(new DomainError('fora', 'LOVABLE_UNAVAILABLE'));

    const { contas, stale } = await listarContas(testDb, dono);
    expect(stale).toBe(true);
    expect(contas).toHaveLength(1);
    expect(contas[0].deviceBound).toBe(false);
  });

  it('estenderAcesso de conta de outro dono dá NotFoundError e não chama a Lambda', async () => {
    const dono = await criarDono('a@x.com');
    const invasor = await criarDono('b@x.com');
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });

    await expect(estenderAcesso(testDb, { userId: invasor, id: conta.id, accessDays: 90 }))
      .rejects.toBeInstanceOf(NotFoundError);
    expect(client.adminPatchUser).not.toHaveBeenCalled();
  });

  it('estenderAcesso com accessDays null pede vitalício', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminPatchUser).mockResolvedValue(fakeUser({ accessExpiresAt: null }));

    const out = await estenderAcesso(testDb, { userId: dono, id: conta.id, accessDays: null });
    expect(client.adminPatchUser).toHaveBeenCalledWith(LOVABLE_ID, { lifetime: true });
    expect(out.accessExpiresAt).toBeNull();
  });

  it('desvincularDispositivo repassa unbindDevice', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminPatchUser).mockResolvedValue(fakeUser({ deviceId: null }));

    const out = await desvincularDispositivo(testDb, { userId: dono, id: conta.id });
    expect(client.adminPatchUser).toHaveBeenCalledWith(LOVABLE_ID, { unbindDevice: true });
    expect(out.deviceBound).toBe(false);
  });

  it('deletarConta apaga na Lambda e marca deleted localmente (some da lista)', async () => {
    const dono = await criarDono();
    vi.mocked(client.adminCreateUser).mockResolvedValue(fakeUser());
    const { conta } = await criarConta(testDb, { userId: dono, email: 'minha@l.com', accessDays: 30 });
    vi.mocked(client.adminListUsers).mockResolvedValue([]);

    await deletarConta(testDb, { userId: dono, id: conta.id });

    expect(client.adminDeleteUser).toHaveBeenCalledWith(LOVABLE_ID);
    const [row] = await testDb.select().from(lovableAccounts);
    expect(row.status).toBe('deleted');
    const { contas } = await listarContas(testDb, dono);
    expect(contas).toHaveLength(0);
  });
});
