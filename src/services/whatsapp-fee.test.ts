import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { getWhatsappFeeConfig, setWhatsappFeeConfig, aplicarFeeWhatsapp } from './whatsapp-fee';

describe('whatsapp-fee', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  describe('getWhatsappFeeConfig', () => {
    it('retorna defaults zerados quando não há config salva', async () => {
      const cfg = await getWhatsappFeeConfig(testDb);
      expect(cfg.platformNumberPercentBps).toBe(0);
      expect(cfg.platformNumberFixedCents).toBe(0);
      expect(cfg.ownNumberPercentBps).toBe(0);
      expect(cfg.ownNumberFixedCents).toBe(0);
    });
  });

  describe('setWhatsappFeeConfig / getWhatsappFeeConfig', () => {
    it('grava e relê a config', async () => {
      await setWhatsappFeeConfig(testDb, {
        platformNumberPercentBps: 100,
        platformNumberFixedCents: 20,
        ownNumberPercentBps: 150,
        ownNumberFixedCents: 50,
      });

      const cfg = await getWhatsappFeeConfig(testDb);
      expect(cfg.platformNumberPercentBps).toBe(100);
      expect(cfg.platformNumberFixedCents).toBe(20);
      expect(cfg.ownNumberPercentBps).toBe(150);
      expect(cfg.ownNumberFixedCents).toBe(50);
    });

    it('upsert: uma segunda chamada atualiza a linha global existente', async () => {
      await setWhatsappFeeConfig(testDb, {
        platformNumberPercentBps: 100,
        platformNumberFixedCents: 20,
        ownNumberPercentBps: 150,
        ownNumberFixedCents: 50,
      });
      await setWhatsappFeeConfig(testDb, {
        platformNumberPercentBps: 200,
        platformNumberFixedCents: 30,
        ownNumberPercentBps: 300,
        ownNumberFixedCents: 60,
      });

      const cfg = await getWhatsappFeeConfig(testDb);
      expect(cfg.platformNumberPercentBps).toBe(200);
      expect(cfg.platformNumberFixedCents).toBe(30);
      expect(cfg.ownNumberPercentBps).toBe(300);
      expect(cfg.ownNumberFixedCents).toBe(60);
    });
  });

  describe('aplicarFeeWhatsapp', () => {
    const cfg = {
      id: 'global',
      platformNumberPercentBps: 80,
      platformNumberFixedCents: 30,
      ownNumberPercentBps: 150,
      ownNumberFixedCents: 50,
      updatedAt: new Date(),
    };

    it('own number: 150bps + 50c sobre base 10000 => 200', () => {
      expect(aplicarFeeWhatsapp(10000, cfg, true)).toBe(200);
    });

    it('platform number: usa o par platform_*', () => {
      // 80bps de 10000 = 80, + 30 fixo = 110
      expect(aplicarFeeWhatsapp(10000, cfg, false)).toBe(110);
    });

    it('arredonda pra baixo (floor) o componente percentual', () => {
      // 150bps de 333 = 4.995 -> floor 4, + 50 fixo = 54
      expect(aplicarFeeWhatsapp(333, cfg, true)).toBe(54);
    });

    it('base zero retorna apenas o fixo', () => {
      expect(aplicarFeeWhatsapp(0, cfg, true)).toBe(50);
    });
  });
});
