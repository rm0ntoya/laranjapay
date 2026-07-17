import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { criarFunnel, atualizarStatus } from '@/services/funnels/funnel.service';
import { setAiModeEnabled, setAiApiKey } from '@/services/funnels/funnel.service';
import { atualizarConfig } from '@/services/funnels/funnel-config.service';
import { defaultFunnelConfig } from '@/domain/funnel/config-schema';
import { funnelBots, telegramBots, telegramContacts, messageLogs, funnelSales } from '@/db/schema';
import { encryptSecret } from '@/lib/crypto/secret-box';
import { eq } from 'drizzle-orm';
import * as openrouter from '@/lib/openrouter/client';
import * as funnelWebhook from '@/services/telegram/funnel-webhook.service';
import { createMockTelegram } from '@/lib/telegram/mock';
import { handleAiModeEvent, splitIntoTelegramChunks } from './ai-mode-runtime.service';

// Instância compartilhada do mock do Telegram — permite espionar/forçar falhas em
// tg.sendMessage a partir dos testes (a fábrica real telegramFor() criaria uma
// instância nova a cada chamada, inacessível de fora de handleAiModeEvent).
const sharedTg = createMockTelegram();
vi.mock('@/lib/telegram/client', () => ({ telegramFor: () => sharedTg }));

// Sem TELEGRAM_FAKE=1 o cliente do Telegram faria chamadas HTTP reais; forçamos
// o mock in-memory. Sem GGPIXAPI_API_KEY, getPix() devolve o provider mock (com
// cashIn funcional), igual ao padrão de funnel-sales.service.test.ts.
beforeAll(async () => {
  await ensureMigrated();
  process.env.TELEGRAM_FAKE = '1';
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 4).toString('base64');
  delete process.env.GGPIXAPI_API_KEY;
});

function msgEvent(over: Partial<import('@/lib/telegram/types').NormalizedEvent> & { telegramUserId: string; chatId: string }): import('@/lib/telegram/types').NormalizedEvent {
  return {
    kind: 'message', firstName: null, lastName: null, username: null, languageCode: null,
    text: 'oi', startParameter: null, callbackData: null, callbackQueryId: null,
    ...over,
  };
}

async function setupBotEFunil(userId: string) {
  const [bot] = await testDb.insert(telegramBots).values({
    userId, name: 'Bot Teste', username: 'testebot', telegramBotId: '1',
    tokenEncrypted: encryptSecret('123:fake-token'), tokenMask: '****', webhookSecret: 'sec',
  }).returning();
  const funnel = await criarFunnel(testDb, { userId, name: 'Funil IA' });
  await testDb.insert(funnelBots).values({ userId, funnelId: funnel.id, botId: bot.id });
  await setAiModeEnabled(testDb, userId, funnel.id, true);
  await setAiApiKey(testDb, userId, funnel.id, 'sk-or-fake');
  const cfg = { ...defaultFunnelConfig(), plans: [{
    id: 'p1', name: 'Básico', priceCents: 1000, duration: 'monthly' as const, buttonColor: 'default' as const,
    deliveryMode: 'default' as const, delivery: null, customOrderBump: null,
    priceVariation: { enabled: false, amountCents: 0, direction: 'random' as const },
  }] };
  await atualizarConfig(testDb, userId, funnel.id, cfg);
  await atualizarStatus(testDb, userId, funnel.id, 'active');
  return { bot, funnel };
}

describe('ai-mode-runtime', () => {
  beforeEach(async () => { await truncateAll(); sharedTg.sent.length = 0; });
  afterEach(() => vi.restoreAllMocks());

  it('responde em texto simples sem chamar nenhuma tool', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue({ text: 'Oi! Sou a Bia 😊', toolCalls: [] });

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u1', chatId: 'c1', firstName: 'João', text: 'quem é você?' }),
    });

    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Oi! Sou a Bia 😊')).toBe(true);
  });

  it('tool generate_pix cria venda com valor calculado pelo servidor, não pelo modelo', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion')
      .mockResolvedValueOnce({ text: '', toolCalls: [{ id: 'call_1', name: 'generate_pix', arguments: { planId: 'p1', includeOrderBump: false } }] })
      .mockResolvedValueOnce({ text: 'Aqui está seu PIX!', toolCalls: [] });

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u2', chatId: 'c2', firstName: 'Ana', text: 'quero o básico' }),
    });

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1);
    expect(sales[0].totalCents).toBe(1000); // preço do plano, não algo que o modelo poderia inventar
  });

  it('fallback: modelo falha, tenta modelo grátis curado, sucesso na 2ª tentativa', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await atualizarConfig(testDb, user.id, funnel.id, { ...defaultFunnelConfig(), aiMode: { name: 'Bia', personality: '', model: 'deepseek/deepseek-v4-pro', autoRetryEnabled: true } });
    vi.spyOn(openrouter, 'chatCompletion')
      .mockRejectedValueOnce(new (await import('@/lib/openrouter/client')).OpenRouterError('falhou', 500))
      .mockResolvedValueOnce({ text: 'Oi, tudo bem?', toolCalls: [] });

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u3', chatId: 'c3', firstName: 'Léo' }),
    });

    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u3'));
    expect(contact.aiDegradedAt).toBeNull();
  });

  // Bug real de produção: chatCompletion NÃO lança (200 normal), mas devolve
  // texto vazio e nenhuma tool call — o modelo "respondeu" sem dizer nada útil
  // (visto em prática com modelos free-tier sob carga). Sem o fix, isso caía no
  // `return` incondicional após o `if (finalText)`, deixando o cliente em
  // silêncio total. Com o fix, deve ser tratado como falha e cair pro próximo
  // modelo da lista.
  it('modelo devolve texto vazio sem tool call (sem lançar): tenta o próximo modelo e entrega a resposta dele', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await atualizarConfig(testDb, user.id, funnel.id, { ...defaultFunnelConfig(), aiMode: { name: 'Bia', personality: '', model: 'deepseek/deepseek-v4-pro', autoRetryEnabled: true } });
    vi.spyOn(openrouter, 'chatCompletion')
      .mockResolvedValueOnce({ text: '', toolCalls: [] })
      .mockResolvedValueOnce({ text: 'Oi, tudo bem?', toolCalls: [] });

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u13', chatId: 'c13', firstName: 'Bia' }),
    });

    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u13'));
    expect(contact.aiDegradedAt).toBeNull(); // conseguiu responder no 2º modelo, não degrada
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Oi, tudo bem?')).toBe(true);
  });

  // Mesmo bug, mas TODOS os modelos da lista devolvem vazio: deve cair no
  // fallback de exaustão já existente (degrada o contato + processa pelo motor
  // clássico), igual ao caso de todos os modelos lançarem exceção.
  it('todos os modelos devolvem texto vazio sem tool call: degrada o contato e cai pro motor clássico', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    // autoRetryEnabled false (padrão) -> só 1 modelo na lista, simplifica o teste
    // garantindo que TODAS as tentativas (aqui, a única) devolvam vazio.
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue({ text: '', toolCalls: [] });

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u14', chatId: 'c14', firstName: 'Zé' }),
    });

    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u14'));
    expect(contact.aiDegradedAt).not.toBeNull();
  });

  it('fallback esgotado: degrada o contato (ai_degraded_at) sem lançar exceção', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await atualizarConfig(testDb, user.id, funnel.id, { ...defaultFunnelConfig(), aiMode: { name: 'Bia', personality: '', model: 'deepseek/deepseek-v4-pro', autoRetryEnabled: true } });
    const { OpenRouterError } = await import('@/lib/openrouter/client');
    vi.spyOn(openrouter, 'chatCompletion').mockRejectedValue(new OpenRouterError('falhou', 500));

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u4', chatId: 'c4', firstName: 'Zé' }),
    });

    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u4'));
    expect(contact.aiDegradedAt).not.toBeNull();
  });

  it('contato já degradado não chama chatCompletion de novo', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    await testDb.insert(telegramContacts).values({
      userId: user.id, botId: bot.id, telegramUserId: 'u5', chatId: 'c5', aiDegradedAt: new Date(),
    });
    const spy = vi.spyOn(openrouter, 'chatCompletion');

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u5', chatId: 'c5' }),
    });

    expect(spy).not.toHaveBeenCalled();
  });

  // CRITICAL 1: generate_pix executa (venda + PIX + envio) e ENTÃO o follow-up
  // falha. NÃO pode reprocessar com outro modelo (isso geraria uma SEGUNDA venda).
  // Deve retornar sem lançar e deixar exatamente 1 venda.
  it('follow-up falha após generate_pix: NÃO duplica a venda e não lança', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await atualizarConfig(testDb, user.id, funnel.id, { ...defaultFunnelConfig(), aiMode: { name: 'Bia', personality: '', model: 'deepseek/deepseek-v4-pro', autoRetryEnabled: true } });
    const plans = [{
      id: 'p1', name: 'Básico', priceCents: 1000, duration: 'monthly' as const, buttonColor: 'default' as const,
      deliveryMode: 'default' as const, delivery: null, customOrderBump: null,
      priceVariation: { enabled: false, amountCents: 0, direction: 'random' as const },
    }];
    await atualizarConfig(testDb, user.id, funnel.id, { ...defaultFunnelConfig(), plans, aiMode: { name: 'Bia', personality: '', model: 'deepseek/deepseek-v4-pro', autoRetryEnabled: true } });
    await atualizarStatus(testDb, user.id, funnel.id, 'active');

    const { OpenRouterError } = await import('@/lib/openrouter/client');
    const pixToolCall = { text: '', toolCalls: [{ id: 'call_1', name: 'generate_pix', arguments: { planId: 'p1', includeOrderBump: false } }] };
    vi.spyOn(openrouter, 'chatCompletion')
      // 1ª chamada (inicial): modelo pede generate_pix
      .mockResolvedValueOnce(pixToolCall)
      // 2ª chamada (follow-up): FALHA
      .mockRejectedValueOnce(new OpenRouterError('falhou no follow-up', 500))
      // Qualquer retry com outro modelo pediria generate_pix DE NOVO -> 2ª venda.
      // Com o fix, essas chamadas nunca acontecem (retornamos após o follow-up falhar).
      .mockResolvedValue(pixToolCall);

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u7', chatId: 'c7', text: 'quero o básico' }),
    })).resolves.toBeUndefined();

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1); // NÃO duas
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u7'));
    expect(contact.aiDegradedAt).toBeNull(); // efeitos já entregues; não degrada
  });

  // CRITICAL 2: a falha acontece DENTRO da execução da tool, DEPOIS da venda já
  // ter sido comitada e o PIX entregue ao cliente (generate_pix chama
  // logOutboundMessage logo após tg.sendMessage). Um 500 intermitente do Neon
  // nesse logOutboundMessage NÃO pode reprocessar com outro modelo — isso
  // re-executaria generate_pix e geraria uma SEGUNDA venda/PIX. Deve retornar sem
  // lançar, deixar exatamente 1 venda e NÃO degradar (efeitos já entregues).
  it('falha durante a execução da tool (logOutboundMessage) NÃO duplica a venda e não lança', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    const plans = [{
      id: 'p1', name: 'Básico', priceCents: 1000, duration: 'monthly' as const, buttonColor: 'default' as const,
      deliveryMode: 'default' as const, delivery: null, customOrderBump: null,
      priceVariation: { enabled: false, amountCents: 0, direction: 'random' as const },
    }];
    await atualizarConfig(testDb, user.id, funnel.id, { ...defaultFunnelConfig(), plans, aiMode: { name: 'Bia', personality: '', model: 'deepseek/deepseek-v4-pro', autoRetryEnabled: true } });
    await atualizarStatus(testDb, user.id, funnel.id, 'active');

    const pixToolCall = { text: '', toolCalls: [{ id: 'call_1', name: 'generate_pix', arguments: { planId: 'p1', includeOrderBump: false } }] };
    // Se, apesar do fix, o turno fosse reprocessado, essa chamada pediria
    // generate_pix DE NOVO -> 2ª venda. Com o fix, nunca acontece.
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(pixToolCall);

    // Simula o 500 intermitente do Neon logo após a venda comitar e o PIX ser
    // enviado: logOutboundMessage lança DENTRO do branch generate_pix.
    vi.spyOn(funnelWebhook, 'logOutboundMessage').mockRejectedValue(new Error('Neon connection exhausted'));

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u8', chatId: 'c8', text: 'quero o básico' }),
    })).resolves.toBeUndefined();

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1); // NÃO duas
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u8'));
    expect(contact.aiDegradedAt).toBeNull(); // parada segura, não "IA falhou por completo"
  });

  // 6º cenário: erro "esperado" de tool (planId inexistente) devolve string de erro,
  // NÃO cria venda, NÃO degrada o contato e NÃO cai pra outro modelo — o modelo
  // apenas recebe o erro e responde em texto normalmente.
  it('tool com id inválido devolve erro sem degradar contato nem criar venda', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion')
      .mockResolvedValueOnce({ text: '', toolCalls: [{ id: 'call_x', name: 'generate_pix', arguments: { planId: 'nao-existe' } }] })
      .mockResolvedValueOnce({ text: 'Não achei esse plano, quer ver os disponíveis?', toolCalls: [] });

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u6', chatId: 'c6', text: 'quero o plano premium' }),
    });

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(0);
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u6'));
    expect(contact.aiDegradedAt).toBeNull();
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Não achei esse plano, quer ver os disponíveis?')).toBe(true);
  });

  // Hardening (Task 8 checkpoint): o modelo pode, num único response, devolver
  // DUAS tool calls mutantes (generate_pix/select_pack) — hoje ambas seriam
  // executadas, gerando 2 vendas/PIX reais pro mesmo turno do cliente, sem
  // nenhuma trava de idempotência a jusante. A SEGUNDA tool mutante do mesmo
  // turno deve ser pulada (não chamar executeTool) e devolver um erro JSON,
  // e a função não deve lançar.
  it('duas tool calls mutantes no mesmo turno: só a primeira executa, segunda é bloqueada', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion')
      .mockResolvedValueOnce({
        text: '',
        toolCalls: [
          { id: 'call_1', name: 'generate_pix', arguments: { planId: 'p1', includeOrderBump: false } },
          { id: 'call_2', name: 'generate_pix', arguments: { planId: 'p1', includeOrderBump: false } },
        ],
      })
      .mockResolvedValueOnce({ text: 'Aqui está seu PIX!', toolCalls: [] });

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u9', chatId: 'c9', text: 'quero o básico' }),
    })).resolves.toBeUndefined();

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1); // NÃO duas
  });

  // --- Rede de segurança de ENTREGA (diferente do retry de modelo acima) ---

  it('splitIntoTelegramChunks: texto dentro do limite não é quebrado', () => {
    expect(splitIntoTelegramChunks('oi, tudo bem?')).toEqual(['oi, tudo bem?']);
  });

  it('splitIntoTelegramChunks: texto acima de 4096 chars vira múltiplos pedaços, todos <= limite', () => {
    const longText = 'a'.repeat(9000);
    const chunks = splitIntoTelegramChunks(longText);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(4096);
    expect(chunks.join('')).toBe(longText); // nada perdido no corte
  });

  it('tg.sendMessage falha na 1ª tentativa e tem sucesso no retry: mensagem é entregue sem lançar', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue({ text: 'Oi! Tudo certo?', toolCalls: [] });
    const sendSpy = vi.spyOn(sharedTg, 'sendMessage')
      .mockRejectedValueOnce(new Error('blip transitório do Telegram'))
      .mockResolvedValue({ messageId: 999 });

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u10', chatId: 'c10', text: 'oi' }),
    })).resolves.toBeUndefined();

    // 1ª chamada falhou, 2ª (retry) foi a que efetivamente "entregou" — o mock
    // substitui a implementação, então checamos os argumentos recebidos em vez
    // do array `sent` (que só é populado pela implementação original).
    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(sendSpy.mock.calls.some(([arg]) => arg.text === 'Oi! Tudo certo?')).toBe(true);
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Oi! Tudo certo?')).toBe(true);
  });

  it('resposta da IA acima de 4096 chars é enviada em múltiplas mensagens (chunked), não uma só estourando o limite', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    const longReply = 'Frase bem longa sobre o plano. '.repeat(200); // > 4096 chars
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue({ text: longReply, toolCalls: [] });

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u11', chatId: 'c11', text: 'me conta tudo' }),
    });

    const sentToThisChat = sharedTg.sent.filter((m) => m.chatId === 'c11');
    expect(sentToThisChat.length).toBeGreaterThan(1);
    for (const m of sentToThisChat) expect(m.text.length).toBeLessThanOrEqual(4096);
    // histórico completo: cada pedaço enviado tem seu próprio log "out"
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    const outCount = outbound.filter((m) => m.direction === 'out' && m.chatId === 'c11').length;
    expect(outCount).toBe(sentToThisChat.length);
  });

  it('tg.sendMessage falha em TODAS as tentativas: não lança, não duplica chamada de chatCompletion por causa da entrega', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    const chatCompletionSpy = vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue({ text: 'Oi! Sou a Bia', toolCalls: [] });
    vi.spyOn(sharedTg, 'sendMessage').mockRejectedValue(new Error('Telegram fora do ar'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u12', chatId: 'c12', text: 'oi' }),
    })).resolves.toBeUndefined();

    // chatCompletion só deve ter sido chamado 1x — a falha de ENTREGA não é uma
    // falha de CHAMADA à IA, então não deve disparar o retry de modelo.
    expect(chatCompletionSpy).toHaveBeenCalledTimes(1);
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u12'));
    expect(contact.aiDegradedAt).toBeNull(); // não é falha de IA, então não degrada por isso
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });
});
