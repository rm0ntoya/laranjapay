import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarAfiliado, getAfiliadoByCode, resolverAtribuicao } from './affiliate';

describe('affiliate núcleo', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria afiliado com código único', async () => {
    const { user } = await createUser({});
    const a = await criarAfiliado(testDb, { userId: user.id });
    expect(a.code).toBeTruthy();
    expect((await getAfiliadoByCode(testDb, a.code))!.id).toBe(a.id);
  });

  it('código manual vence o cookie', async () => {
    const { user: aff1 } = await createUser({});
    const { user: aff2 } = await createUser({});
    const a1 = await criarAfiliado(testDb, { userId: aff1.id });
    const a2 = await criarAfiliado(testDb, { userId: aff2.id });
    const { user: novo } = await createUser({});
    const r = await resolverAtribuicao(testDb, {
      newUserId: novo.id, newUserEmail: 'x@x.com', newUserCpf: '99999999999',
      manualCode: a2.code, cookieCode: a1.code,
    });
    expect(r!.affiliateId).toBe(a2.id); // manual vence
  });

  it('cookie usado quando não há código manual', async () => {
    const { user: aff1 } = await createUser({});
    const a1 = await criarAfiliado(testDb, { userId: aff1.id });
    const { user: novo } = await createUser({});
    const r = await resolverAtribuicao(testDb, { newUserId: novo.id, newUserEmail: 'y@y.com', newUserCpf: '88888888888', cookieCode: a1.code });
    expect(r!.affiliateId).toBe(a1.id);
  });

  it('bloqueia autoindicação (mesmo usuário)', async () => {
    const { user } = await createUser({});
    const a = await criarAfiliado(testDb, { userId: user.id });
    const r = await resolverAtribuicao(testDb, { newUserId: user.id, newUserEmail: user.email, newUserCpf: user.cpf, manualCode: a.code });
    expect(r).toBeNull();
  });

  it('marca needsReview quando CPF do indicado = CPF do afiliado', async () => {
    const { user: affUser } = await createUser({});
    const a = await criarAfiliado(testDb, { userId: affUser.id });
    const { user: novo } = await createUser({});
    const r = await resolverAtribuicao(testDb, { newUserId: novo.id, newUserEmail: 'z@z.com', newUserCpf: affUser.cpf, manualCode: a.code });
    expect(r!.needsReview).toBe(true);
  });
});
