import { describe, it, expect, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { resumoLinks } from './payment-link-stats';
import { criarLink } from './payment-link';
import { linkPayments, paymentLinkClicks, users } from '@/db/schema';

beforeEach(async () => {
  await ensureMigrated();
  await truncateAll();
});

describe('resumoLinks', () => {
  it('retorna zeros quando o usuário não tem links', async () => {
    const [u] = await testDb.insert(users).values({ email: 'a@a.com', cpf: '11144477735', passwordHash: 'x', username: 'ana' }).returning({ id: users.id });
    const r = await resumoLinks(testDb, u.id);
    expect(r).toEqual({ totalLinks: 0, ativos: 0, receitaTotalCents: 0, cliquesTotais: 0, taxaConversaoPct: 0 });
  });

  it('calcula taxa de conversão sem dividir por zero quando há pagamentos mas nenhum clique registrado', async () => {
    const [u] = await testDb.insert(users).values({ email: 'b@b.com', cpf: '52998224725', passwordHash: 'x', username: 'bruno' }).returning({ id: users.id });
    await criarLink(testDb, { userId: u.id, title: 'Link', planos: [{ name: null, priceMode: 'fixed', amountCents: 5000, deliveryType: 'none' }] });
    const r = await resumoLinks(testDb, u.id);
    expect(r.totalLinks).toBe(1);
    expect(r.taxaConversaoPct).toBe(0);
    expect(Number.isFinite(r.taxaConversaoPct)).toBe(true);
  });
});
