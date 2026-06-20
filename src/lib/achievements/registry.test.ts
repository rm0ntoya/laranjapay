import { describe, it, expect } from 'vitest';
import { evaluateAchievements, type AchievementStats } from '@/lib/achievements/registry';

const baseStats: AchievementStats = {
  totalRecebidoCents: 0, numRecebimentos: 0,
  temPrimeiraCobranca: false, temVendaLink: false, temPrimeiroSaque: false, contaVerificada: false,
};

describe('evaluateAchievements', () => {
  it('tudo bloqueado no estado zero', () => {
    const out = evaluateAchievements(baseStats);
    expect(out.every((a) => !a.desbloqueada)).toBe(true);
    expect(out.length).toBeGreaterThanOrEqual(13);
  });
  it('placa de volume 10k desbloqueia em 1M centavos', () => {
    const out = evaluateAchievements({ ...baseStats, totalRecebidoCents: 1_000_000 });
    const placa = out.find((a) => a.id === 'volume_10k')!;
    expect(placa.desbloqueada).toBe(true);
  });
  it('conta verificada desbloqueia', () => {
    const out = evaluateAchievements({ ...baseStats, contaVerificada: true });
    expect(out.find((a) => a.id === 'conta_verificada')!.desbloqueada).toBe(true);
  });
  it('progresso de 100 transações', () => {
    const out = evaluateAchievements({ ...baseStats, numRecebimentos: 47 });
    const c = out.find((a) => a.id === 'recebimentos_100')!;
    expect(c.desbloqueada).toBe(false);
    expect(c.progressoPct).toBe(47);
    expect(c.progressoLabel).toBe('47/100');
  });
});
