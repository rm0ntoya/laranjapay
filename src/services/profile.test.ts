import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { users } from '@/db/schema';
import { atualizarPerfil } from '@/services/profile';

describe('atualizarPerfil (profile service backing atualizarPerfilFn)', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('grava whatsapp na linha do usuário', async () => {
    const { user } = await createUser();
    expect(user.whatsapp).toBeNull();

    await atualizarPerfil(testDb, user.id, { whatsapp: '11988887777' });

    const [row] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(row!.whatsapp).toBe('11988887777');
  });

  it('não altera whatsapp quando não informado (ex.: chamada só de avatar)', async () => {
    const { user } = await createUser();
    await atualizarPerfil(testDb, user.id, { whatsapp: '11988887777' });

    await atualizarPerfil(testDb, user.id, {});

    const [row] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(row!.whatsapp).toBe('11988887777');
  });

  it('atualiza whatsapp existente para um novo valor', async () => {
    const { user } = await createUser();
    await atualizarPerfil(testDb, user.id, { whatsapp: '11988887777' });

    await atualizarPerfil(testDb, user.id, { whatsapp: '21977776666' });

    const [row] = await testDb.select().from(users).where(eq(users.id, user.id));
    expect(row!.whatsapp).toBe('21977776666');
  });
});
