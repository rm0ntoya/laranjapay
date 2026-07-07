import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import {
  criarVendedorDestaque,
  editarVendedorDestaque,
  removerVendedorDestaque,
  projetarValorAtualCents,
  listarVendedoresDestaqueRanking,
} from '@/services/vendedor-destaque';

describe('projetarValorAtualCents', () => {
  it('sem media diaria, retorna sempre o valor base', () => {
    const v = { valorBaseCents: 20_000_000, mediaDiariaCents: 0, lastUpdatedAt: new Date('2026-01-01') };
    expect(projetarValorAtualCents(v, new Date('2026-01-10'))).toBe(20_000_000);
  });

  it('com media diaria, soma um dia inteiro por dia passado (arredondado pra baixo)', () => {
    const v = { valorBaseCents: 20_000_000, mediaDiariaCents: 150_000, lastUpdatedAt: new Date('2026-01-01T10:00:00Z') };
    // 2 dias e meio depois -> só 2 dias inteiros contam
    const agora = new Date('2026-01-03T22:00:00Z');
    expect(projetarValorAtualCents(v, agora)).toBe(20_000_000 + 2 * 150_000);
  });

  it('nunca retorna valor menor que o base (data no passado/agora igual a lastUpdatedAt)', () => {
    const v = { valorBaseCents: 5_000, mediaDiariaCents: 100, lastUpdatedAt: new Date('2026-01-05') };
    expect(projetarValorAtualCents(v, new Date('2026-01-05'))).toBe(5_000);
  });
});

describe('vendedor-destaque service', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('cria, edita e remove um vendedor', async () => {
    const v = await criarVendedorDestaque(testDb, {
      nomeExibicao: 'Vendedor 1', usernameExibicao: '@vendedor1', valorBaseCents: 20_000_000, mediaDiariaCents: 150_000,
    });
    expect(v.id).toBeTruthy();

    const editado = await editarVendedorDestaque(testDb, v.id, { nomeExibicao: 'Vendedor Um' });
    expect(editado.nomeExibicao).toBe('Vendedor Um');

    await removerVendedorDestaque(testDb, v.id);
    const ranking = await listarVendedoresDestaqueRanking(testDb);
    expect(ranking).toHaveLength(0);
  });

  it('rejeita o 6o vendedor', async () => {
    for (let i = 0; i < 5; i++) {
      await criarVendedorDestaque(testDb, { nomeExibicao: `V${i}`, usernameExibicao: `@v${i}`, valorBaseCents: 1000 });
    }
    await expect(
      criarVendedorDestaque(testDb, { nomeExibicao: 'V6', usernameExibicao: '@v6', valorBaseCents: 1000 }),
    ).rejects.toThrow('Máximo de 5 vendedores em destaque');
  });

  it('editar valorBaseCents/mediaDiariaCents projeta o acumulado e reseta lastUpdatedAt', async () => {
    const criado = await criarVendedorDestaque(testDb, {
      nomeExibicao: 'V', usernameExibicao: '@v', valorBaseCents: 1000, mediaDiariaCents: 100,
    });
    // força lastUpdatedAt 3 dias atrás direto no banco pra simular acumulo
    await testDb.execute(`update vendedores_destaque set last_updated_at = now() - interval '3 days' where id = '${criado.id}'`);

    const editado = await editarVendedorDestaque(testDb, criado.id, { mediaDiariaCents: 200 });
    // valor projetado antes de editar: 1000 + 3*100 = 1300 -> vira o novo valorBaseCents
    expect(editado.valorBaseCents).toBe(1300);
    expect(editado.mediaDiariaCents).toBe(200);
    // lastUpdatedAt resetado pra agora -> valor atual projetado deve ser igual ao base (sem dias passados)
    expect(projetarValorAtualCents(editado, new Date())).toBe(1300);
  });

  it('listarVendedoresDestaqueRanking ordena por valor atual desc, empate por createdAt asc', async () => {
    const a = await criarVendedorDestaque(testDb, { nomeExibicao: 'A', usernameExibicao: '@a', valorBaseCents: 1000 });
    await new Promise((r) => setTimeout(r, 5));
    const b = await criarVendedorDestaque(testDb, { nomeExibicao: 'B', usernameExibicao: '@b', valorBaseCents: 2000 });
    const c = await criarVendedorDestaque(testDb, { nomeExibicao: 'C', usernameExibicao: '@c', valorBaseCents: 1000 });

    const ranking = await listarVendedoresDestaqueRanking(testDb);
    expect(ranking.map((v) => v.id)).toEqual([b.id, a.id, c.id]);
  });
});
