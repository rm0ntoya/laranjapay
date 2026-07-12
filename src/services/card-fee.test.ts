import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { getCardSettings, getCardFeeTiers, setCardFeeConfig, resolveCardFee } from './card-fee';

// card_settings/card_fee_tiers são singletons globais sem FK pra `users` — truncateAll()
// não os limpa (TRUNCATE nessas tabelas com testes paralelos contra o mesmo Postgres real
// causa deadlock entre workers). setCardFeeConfig muda esses valores permanentemente; sem
// reset explícito, o teste de baixo (que seta margem/min diferentes) vaza pros outros
// arquivos de teste que dependem dos defaults do seed da migration 0076.
async function resetCardFeeDefaults() {
  await setCardFeeConfig(testDb, {
    tiers: [
      { id: 'a_vista', costPercentBps: 299, costFixedCents: 49 },
      { id: 'p2_6', costPercentBps: 349, costFixedCents: 49 },
      { id: 'p7_12', costPercentBps: 399, costFixedCents: 49 },
      { id: 'p13_21', costPercentBps: 429, costFixedCents: 49 },
    ],
    marginPercentBps: 0,
    marginFixedCents: 0,
    holdDays: 2,
    minAmountCents: 500,
  });
}

describe('card-fee', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => {
    await truncateAll();
    await resetCardFeeDefaults();
  });

  it('getCardSettings retorna defaults do seed (margem 0, hold 2, min 500)', async () => {
    const s = await getCardSettings(testDb);
    expect(s).toEqual({ marginPercentBps: 0, marginFixedCents: 0, holdDays: 2, minAmountCents: 500 });
  });

  it('getCardFeeTiers retorna as 4 faixas seedadas com custos Asaas', async () => {
    const tiers = await getCardFeeTiers(testDb);
    expect(tiers).toHaveLength(4);
    const aVista = tiers.find(t => t.id === 'a_vista')!;
    expect(aVista.costPercentBps).toBe(299);
    expect(aVista.costFixedCents).toBe(49);
  });

  it('resolveCardFee escolhe a faixa por installmentCount', async () => {
    expect((await resolveCardFee(testDb, 1)).charged).toEqual({ percentBps: 299, fixedCents: 49 });
    expect((await resolveCardFee(testDb, 6)).charged).toEqual({ percentBps: 349, fixedCents: 49 });
    expect((await resolveCardFee(testDb, 7)).charged).toEqual({ percentBps: 399, fixedCents: 49 });
    expect((await resolveCardFee(testDb, 12)).charged).toEqual({ percentBps: 399, fixedCents: 49 });
    expect((await resolveCardFee(testDb, 1)).cost).toEqual({ percentBps: 299, fixedCents: 49 });
  });

  it('resolveCardFee faz fallback pra faixa à vista se installmentCount não cair em nenhuma', async () => {
    // 99x não existe faixa — fallback à vista (não deixa a cobrança sem taxa)
    expect((await resolveCardFee(testDb, 99)).charged).toEqual({ percentBps: 299, fixedCents: 49 });
  });

  it('setCardFeeConfig recalcula charged = cost + margem e persiste settings', async () => {
    await setCardFeeConfig(testDb, {
      tiers: [
        { id: 'a_vista', costPercentBps: 299, costFixedCents: 49 },
        { id: 'p2_6', costPercentBps: 349, costFixedCents: 49 },
        { id: 'p7_12', costPercentBps: 399, costFixedCents: 49 },
        { id: 'p13_21', costPercentBps: 429, costFixedCents: 49 },
      ],
      marginPercentBps: 150, marginFixedCents: 20, holdDays: 3, minAmountCents: 1000,
    });
    const aVista = await resolveCardFee(testDb, 1);
    expect(aVista.charged).toEqual({ percentBps: 299 + 150, fixedCents: 49 + 20 });
    expect(aVista.cost).toEqual({ percentBps: 299, fixedCents: 49 });
    expect(await getCardSettings(testDb)).toEqual({ marginPercentBps: 150, marginFixedCents: 20, holdDays: 3, minAmountCents: 1000 });
  });
});
