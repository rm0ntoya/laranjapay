import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { testDb, ensureMigrated, truncateAll } from '@/test/db';
import { createUser } from '@/test/factories';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { listarUsuarios, detalheUsuario } from './usuarios';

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
