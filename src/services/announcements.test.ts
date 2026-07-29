import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarAnuncio, listarAnuncios, desativarAnuncio, getAnuncioAtivo, dismissAnuncio } from './announcements';
import { DomainError, NotFoundError } from '@/lib/errors';

describe('announcements', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('criarAnuncio global fica visível pra qualquer usuário', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user } = await createUser({});
    const a = await criarAnuncio(testDb, { message: 'manutenção às 22h', scope: 'global', createdBy: admin.id });
    const ativo = await getAnuncioAtivo(testDb, user.id);
    expect(ativo?.id).toBe(a.id);
  });

  it('criarAnuncio individual só aparece pro usuário alvo', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: alvo } = await createUser({});
    const { user: outro } = await createUser({});
    await criarAnuncio(testDb, { message: 'aviso pessoal', scope: 'user', targetUserId: alvo.id, createdBy: admin.id });
    expect((await getAnuncioAtivo(testDb, alvo.id))?.message).toBe('aviso pessoal');
    expect(await getAnuncioAtivo(testDb, outro.id)).toBeNull();
  });

  it('criarAnuncio individual sem targetUserId lança DomainError', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    await expect(criarAnuncio(testDb, { message: 'x', scope: 'user', createdBy: admin.id })).rejects.toBeInstanceOf(DomainError);
  });

  it('dismissAnuncio faz o aviso nunca mais aparecer pra quem fechou, mas continua pra quem não viu', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: u1 } = await createUser({});
    const { user: u2 } = await createUser({});
    const a = await criarAnuncio(testDb, { message: 'global', scope: 'global', createdBy: admin.id });

    await dismissAnuncio(testDb, u1.id, a.id);

    expect(await getAnuncioAtivo(testDb, u1.id)).toBeNull();
    expect((await getAnuncioAtivo(testDb, u2.id))?.id).toBe(a.id);
  });

  it('dismissAnuncio é idempotente', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user } = await createUser({});
    const a = await criarAnuncio(testDb, { message: 'global', scope: 'global', createdBy: admin.id });
    await dismissAnuncio(testDb, user.id, a.id);
    await expect(dismissAnuncio(testDb, user.id, a.id)).resolves.not.toThrow();
  });

  it('desativarAnuncio para de aparecer pra quem ainda não viu', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user } = await createUser({});
    const a = await criarAnuncio(testDb, { message: 'global', scope: 'global', createdBy: admin.id });
    await desativarAnuncio(testDb, a.id);
    expect(await getAnuncioAtivo(testDb, user.id)).toBeNull();
  });

  it('desativarAnuncio em id inexistente lança NotFoundError', async () => {
    await expect(desativarAnuncio(testDb, '00000000-0000-0000-0000-000000000000')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('listarAnuncios traz o email do usuário-alvo quando individual', async () => {
    const { user: admin } = await createUser({ role: 'admin' });
    const { user: alvo } = await createUser({});
    const { users } = await import('@/db/schema');
    const { eq } = await import('drizzle-orm');
    await testDb.update(users).set({ email: 'alvo@teste.com' }).where(eq(users.id, alvo.id));
    await criarAnuncio(testDb, { message: 'x', scope: 'user', targetUserId: alvo.id, createdBy: admin.id });
    const lista = await listarAnuncios(testDb);
    expect(lista.length).toBe(1);
    expect(lista[0].targetUserEmail).toBe('alvo@teste.com');
  });
});
