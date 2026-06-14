import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { ensureMigrated, truncateAll } from '@/src/test/db';
import { createUser } from '@/src/test/factories';

let currentUserId: string | null = null;
vi.mock('@/src/lib/session', () => ({
  requireUserId: async () => {
    if (!currentUserId) throw new Error('UNAUTHENTICATED');
    return currentUserId;
  },
}));

import { GET } from './route';

describe('GET /api/dashboard', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); currentUserId = null; });

  it('401 sem sessão', async () => {
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it('retorna o resumo do usuário autenticado', async () => {
    const { user } = await createUser({ saldo: 12345, dailyLimit: 500000 });
    currentUserId = user.id;
    const res = await GET();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.saldoDisponivelCents).toBe(12345);
    expect(json.limiteDiarioRestanteCents).toBe(500000);
  });
});
