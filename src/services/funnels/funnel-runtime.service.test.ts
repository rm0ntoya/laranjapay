// src/services/funnels/funnel-runtime.service.test.ts
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { telegramBots, funnelBots, funnelSales, funnelEvents } from '@/db/schema';
import { encryptSecret } from '@/lib/crypto/secret-box';
import { criarFunnel } from './funnel.service';
import { atualizarConfig } from './funnel-config.service';
import { handleFunnelEvent } from './funnel-runtime.service';
import { defaultFunnelConfig } from '@/domain/funnel/config-schema';
import type { NormalizedEvent } from '@/lib/telegram/types';

let userId: string; let funnelId: string; let botId: string; let planId: string;
beforeAll(async () => { await ensureMigrated(); process.env.TELEGRAM_FAKE = '1'; process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 7).toString('base64'); delete process.env.GGPIXAPI_API_KEY; });
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser(); userId = user.id;
  const f = await criarFunnel(testDb, { userId, name: 'F' }); funnelId = f.id;
  const [b] = await testDb.insert(telegramBots).values({ userId, name: 'B', tokenEncrypted: encryptSecret('1:TOK'), tokenMask: '****0', webhookSecret: 's', status: 'active' }).returning(); botId = b.id;
  await testDb.insert(funnelBots).values({ userId, funnelId, botId });
  const cfg = defaultFunnelConfig(); planId = 'plan1';
  cfg.bots.linkedBotIds = [botId];
  cfg.plans = [{ id: planId, name: 'VIP', priceCents: 4990, duration: 'monthly', buttonColor: 'default', deliveryMode: 'default', delivery: { type: 'message', message: 'Bem-vindo VIP' }, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' } }];
  await atualizarConfig(testDb, userId, funnelId, cfg);
  const { atualizarStatus } = await import('./funnel.service');
  await atualizarStatus(testDb, userId, funnelId, 'active');
});

const start: NormalizedEvent = { kind: 'start', telegramUserId: '900', chatId: '900', firstName: 'Bia', lastName: null, username: 'bia', languageCode: 'pt', text: '/start', startParameter: null, callbackData: null, callbackQueryId: null };
const cb = (data: string): NormalizedEvent => ({ ...start, kind: 'callback_query', callbackData: data, callbackQueryId: 'q1', text: null });

describe('funnel-runtime', () => {
  it('/start envia boas-vindas e registra evento', async () => {
    await handleFunnelEvent(testDb, { botId, ev: start });
    const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
    expect(evs.some((e) => e.type === 'telegram.start')).toBe(true);
    expect(evs.some((e) => e.type === 'welcome.sent')).toBe(true);
  });
  it('plan:<id> cria venda pix_created com cobrança', async () => {
    await handleFunnelEvent(testDb, { botId, ev: start });
    await handleFunnelEvent(testDb, { botId, ev: cb('show_plans') });
    await handleFunnelEvent(testDb, { botId, ev: cb(`plan:${planId}`) });
    const sales = await testDb.select().from(funnelSales).where(eq(funnelSales.funnelId, funnelId));
    expect(sales.length).toBe(1);
    expect(sales[0].status).toBe('pix_created');
    expect(sales[0].providerChargeId).toBeTruthy();
  });

  describe('packs', () => {
    const packId = 'pack1';
    const enablePacks = async () => {
      const cfg = defaultFunnelConfig();
      cfg.bots.linkedBotIds = [botId];
      cfg.plans = [{ id: planId, name: 'VIP', priceCents: 4990, duration: 'monthly', buttonColor: 'default', deliveryMode: 'default', delivery: { type: 'message', message: 'Bem-vindo VIP' }, customOrderBump: null, priceVariation: { enabled: false, amountCents: 0, direction: 'random' } }];
      cfg.packs = { enabled: true, items: [
        { id: packId, enabled: true, name: 'Pack Fotos', priceCents: 2990, description: 'Coleção', media: [], delivery: { type: 'message', message: 'Aqui está seu pack' }, buttonText: 'Comprar' },
        { id: 'packOff', enabled: false, name: 'Off', priceCents: 1000, description: '', media: [], delivery: { type: 'message', message: 'x' }, buttonText: 'Comprar' },
      ] };
      await atualizarConfig(testDb, userId, funnelId, cfg);
    };

    it('show_packs envia botões dos packs habilitados e registra packs.shown', async () => {
      await enablePacks();
      await handleFunnelEvent(testDb, { botId, ev: cb('show_packs') });
      const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
      expect(evs.some((e) => e.type === 'packs.shown')).toBe(true);
    });

    it('pack:<id> cria venda source=pack pix_created', async () => {
      await enablePacks();
      await handleFunnelEvent(testDb, { botId, ev: cb(`pack:${packId}`) });
      const sales = await testDb.select().from(funnelSales).where(eq(funnelSales.funnelId, funnelId));
      expect(sales.length).toBe(1);
      expect(sales[0].source).toBe('pack');
      expect(sales[0].packId).toBe(packId);
      expect(sales[0].status).toBe('pix_created');
      expect(sales[0].providerChargeId).toBeTruthy();
      expect(sales[0].totalCents).toBe(2990);
    });

    it('pack:<id> de pack desabilitado não cria venda', async () => {
      await enablePacks();
      await handleFunnelEvent(testDb, { botId, ev: cb('pack:packOff') });
      const sales = await testDb.select().from(funnelSales).where(eq(funnelSales.funnelId, funnelId));
      expect(sales.length).toBe(0);
    });
  });

  describe('order bump', () => {
    const enableCustomBump = async () => {
      const cfg = defaultFunnelConfig();
      cfg.bots.linkedBotIds = [botId];
      cfg.plans = [{ id: planId, name: 'VIP', priceCents: 4990, duration: 'monthly', buttonColor: 'default', deliveryMode: 'default', delivery: { type: 'message', message: 'Bem-vindo VIP' },
        customOrderBump: { enabled: true, name: 'eBook Bônus', priceCents: 1000, description: 'Material extra', ctaMessage: 'Quer adicionar?', acceptButtonText: 'Sim', refuseButtonText: 'Não', media: [], delivery: null },
        priceVariation: { enabled: false, amountCents: 0, direction: 'random' } }];
      await atualizarConfig(testDb, userId, funnelId, cfg);
    };

    it('plan:<id> com bump custom envia oferta e NÃO cria venda', async () => {
      await enableCustomBump();
      await handleFunnelEvent(testDb, { botId, ev: cb(`plan:${planId}`) });
      const sales = await testDb.select().from(funnelSales).where(eq(funnelSales.funnelId, funnelId));
      expect(sales.length).toBe(0);
      const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
      expect(evs.some((e) => e.type === 'order_bump.shown')).toBe(true);
    });

    it('bump_yes cria venda com 2 itens (plano + bump)', async () => {
      await enableCustomBump();
      await handleFunnelEvent(testDb, { botId, ev: cb(`plan:${planId}`) });
      await handleFunnelEvent(testDb, { botId, ev: cb(`bump_yes:${planId}`) });
      const sales = await testDb.select().from(funnelSales).where(eq(funnelSales.funnelId, funnelId));
      expect(sales.length).toBe(1);
      expect(sales[0].itemsJson.length).toBe(2);
      expect(sales[0].totalCents).toBe(4990 + 1000);
      const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
      expect(evs.some((e) => e.type === 'order_bump.accepted')).toBe(true);
    });

    it('bump_no cria venda só com plano (1 item)', async () => {
      await enableCustomBump();
      await handleFunnelEvent(testDb, { botId, ev: cb(`plan:${planId}`) });
      await handleFunnelEvent(testDb, { botId, ev: cb(`bump_no:${planId}`) });
      const sales = await testDb.select().from(funnelSales).where(eq(funnelSales.funnelId, funnelId));
      expect(sales.length).toBe(1);
      expect(sales[0].itemsJson.length).toBe(1);
      expect(sales[0].totalCents).toBe(4990);
      const evs = await testDb.select().from(funnelEvents).where(eq(funnelEvents.funnelId, funnelId));
      expect(evs.some((e) => e.type === 'order_bump.refused')).toBe(true);
    });
  });
});
