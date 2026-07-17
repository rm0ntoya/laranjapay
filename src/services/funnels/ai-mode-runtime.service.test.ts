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
import { handleAiModeEvent, splitIntoTelegramChunks, toTelegramMarkdownV2, replyClaimsPix, loadHistory } from './ai-mode-runtime.service';
import * as funnelRuntime from './funnel-runtime.service';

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

// Helper: o motor agora espera UM objeto JSON por turno em `result.text` (contrato
// { reply, tool, intendsToChargeNow, args }). `toolCalls` fica sempre [] — o
// protocolo nativo foi removido do uso deste serviço. Este helper monta a resposta
// mockada do chatCompletion no novo formato. `intendsToChargeNow` é OBRIGATÓRIO no
// schema; por padrão o helper o deriva da tool (true para generate_pix/select_pack,
// false caso contrário), mas os testes podem passá-lo explicitamente para exercitar
// combinações incoerentes (o guard estrutural).
function aiTurn(
  reply: string,
  tool: string | null = null,
  args: Record<string, unknown> = {},
  intendsToChargeNow: boolean = tool === 'generate_pix' || tool === 'select_pack',
): openrouter.ChatCompletionResult {
  return { text: JSON.stringify({ reply, tool, intendsToChargeNow, args }), toolCalls: [] };
}
// JSON malformado / shape inválido — força a validação Zod a falhar (consome uma
// tentativa de JSON válido do modelo atual).
const invalidJson: openrouter.ChatCompletionResult = { text: 'isto não é json {{{', toolCalls: [] };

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

// Config com um plano p1 + autoRetry ligado (pra habilitar troca de modelo).
async function configComRetry(userId: string, funnelId: string) {
  await atualizarConfig(testDb, userId, funnelId, { ...defaultFunnelConfig(), plans: [{
    id: 'p1', name: 'Básico', priceCents: 1000, duration: 'monthly' as const, buttonColor: 'default' as const,
    deliveryMode: 'default' as const, delivery: null, customOrderBump: null,
    priceVariation: { enabled: false, amountCents: 0, direction: 'random' as const },
  }], aiMode: { name: 'Bia', personality: '', model: 'deepseek/deepseek-v4-pro', autoRetryEnabled: true } });
  await atualizarStatus(testDb, userId, funnelId, 'active');
}

// Config com DOIS planos + autoRetry ligado — para exercitar o resgate
// determinístico ambíguo (múltiplos planos => manda botões, não adivinha).
async function configDoisPlanos(userId: string, funnelId: string) {
  const mkPlan = (id: string, name: string, priceCents: number) => ({
    id, name, priceCents, duration: 'monthly' as const, buttonColor: 'default' as const,
    deliveryMode: 'default' as const, delivery: null, customOrderBump: null,
    priceVariation: { enabled: false, amountCents: 0, direction: 'random' as const },
  });
  await atualizarConfig(testDb, userId, funnelId, { ...defaultFunnelConfig(),
    plans: [mkPlan('p1', 'Básico', 1000), mkPlan('p2', 'Premium', 3000)],
    aiMode: { name: 'Bia', personality: '', model: 'deepseek/deepseek-v4-pro', autoRetryEnabled: true } });
  await atualizarStatus(testDb, userId, funnelId, 'active');
}

describe('ai-mode-runtime', () => {
  beforeEach(async () => { await truncateAll(); sharedTg.sent.length = 0; });
  afterEach(() => vi.restoreAllMocks());

  it('responde em texto simples sem chamar nenhuma tool', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(aiTurn('Oi! Sou a Bia 😊', null));

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u1', chatId: 'c1', firstName: 'João', text: 'quem é você?' }),
    });

    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Oi! Sou a Bia 😊')).toBe(true);
  });

  it('JSON válido pedindo generate_pix cria venda com valor do servidor, não do modelo', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    // O JSON do modelo poderia até "mentir" um preço em args; a tool ignora e usa
    // o preço configurado (1000). Um único turno JSON dispara a venda.
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(
      aiTurn('Boa escolha! Já vou gerar seu PIX', 'generate_pix', { planId: 'p1', includeOrderBump: false, priceCents: 999999 }),
    );

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u2', chatId: 'c2', firstName: 'Ana', text: 'quero o básico' }),
    });

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1);
    expect(sales[0].totalCents).toBe(1000); // preço do plano, não o que o modelo pôs no JSON
    // o reply do modelo também foi entregue (antes da msg autoritativa do PIX)
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Boa escolha! Já vou gerar seu PIX')).toBe(true);
  });

  // 5 retries de JSON no MESMO modelo: 4 respostas inválidas, a 5ª válida.
  it('JSON inválido nas 4 primeiras tentativas, válido na 5ª (mesmo modelo): 5 chamadas, honra a 5ª', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id); // autoRetry false -> só 1 modelo
    const spy = vi.spyOn(openrouter, 'chatCompletion')
      .mockResolvedValueOnce(invalidJson)
      .mockResolvedValueOnce(invalidJson)
      .mockResolvedValueOnce(invalidJson)
      .mockResolvedValueOnce(invalidJson)
      .mockResolvedValueOnce(aiTurn('Consegui responder na 5ª!', null));

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u3', chatId: 'c3', text: 'oi' }),
    });

    expect(spy).toHaveBeenCalledTimes(5);
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Consegui responder na 5ª!')).toBe(true);
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u3'));
    expect(contact.aiDegradedAt).toBeNull();
  });

  // Troca de modelo SÓ acontece depois de esgotar as 5 tentativas do modelo atual.
  it('JSON inválido nas 5 tentativas do 1º modelo, válido no 2º: troca só após 5 tentativas', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await configComRetry(user.id, funnel.id);
    const spy = vi.spyOn(openrouter, 'chatCompletion')
      .mockResolvedValueOnce(invalidJson) // modelo 1, tentativa 1
      .mockResolvedValueOnce(invalidJson) // 2
      .mockResolvedValueOnce(invalidJson) // 3
      .mockResolvedValueOnce(invalidJson) // 4
      .mockResolvedValueOnce(invalidJson) // 5 -> esgota modelo 1
      .mockResolvedValueOnce(aiTurn('Oi do segundo modelo!', null)); // modelo 2

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u4', chatId: 'c4', text: 'oi' }),
    });

    expect(spy).toHaveBeenCalledTimes(6); // 5 do modelo 1 + 1 do modelo 2
    // as 5 primeiras foram o modelo do vendedor; a 6ª foi um modelo diferente (troca)
    expect(spy.mock.calls[0][1].model).toBe('deepseek/deepseek-v4-pro');
    expect(spy.mock.calls[4][1].model).toBe('deepseek/deepseek-v4-pro');
    expect(spy.mock.calls[5][1].model).not.toBe('deepseek/deepseek-v4-pro');
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Oi do segundo modelo!')).toBe(true);
  });

  // MONEY-SAFETY: com a venda já comitada por generate_pix, uma falha de ENTREGA do
  // reply/PIX (tg.sendMessage lançando) NÃO pode disparar retry/troca de modelo —
  // isso re-executaria generate_pix e geraria uma SEGUNDA venda. sendWithRetry
  // engole o throw da entrega (best-effort), então fica exatamente 1 venda e o
  // chatCompletion é chamado 1x só.
  it('venda comitada + entrega falha (tg.sendMessage lança): NÃO retenta e não duplica a venda', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await configComRetry(user.id, funnel.id);
    // Qualquer retry pediria generate_pix de novo -> 2ª venda. Não pode acontecer.
    const spy = vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(
      aiTurn('Aqui vai seu PIX!', 'generate_pix', { planId: 'p1', includeOrderBump: false }),
    );
    vi.spyOn(sharedTg, 'sendMessage').mockRejectedValue(new Error('Telegram fora do ar'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u5', chatId: 'c5', text: 'quero o básico' }),
    })).resolves.toBeUndefined();

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1); // NÃO duas
    expect(spy).toHaveBeenCalledTimes(1); // falha de ENTREGA não dispara retry de modelo
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u5'));
    expect(contact.aiDegradedAt).toBeNull();
    errSpy.mockRestore();
  });

  // MONEY-SAFETY (parada segura pós-commit): a falha acontece DENTRO da execução da
  // tool, DEPOIS da venda comitada e do PIX enviado (logOutboundMessage lança — um
  // 500 intermitente do Neon). Como mutatingToolCommitted já é true, retornamos sem
  // reprocessar: exatamente 1 venda, sem degradar (efeitos já entregues).
  it('falha (logOutboundMessage) após a venda comitar: NÃO duplica a venda e não lança', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await configComRetry(user.id, funnel.id);
    // Se o turno fosse reprocessado, esta chamada pediria generate_pix de novo -> 2ª venda.
    const spy = vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(
      aiTurn('', 'generate_pix', { planId: 'p1', includeOrderBump: false }),
    );
    vi.spyOn(funnelWebhook, 'logOutboundMessage').mockRejectedValue(new Error('Neon connection exhausted'));

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u6', chatId: 'c6', text: 'quero o básico' }),
    })).resolves.toBeUndefined();

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1); // NÃO duas
    expect(spy).toHaveBeenCalledTimes(1); // parada segura: não reprocessou
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u6'));
    expect(contact.aiDegradedAt).toBeNull();
  });

  // Exaustão: todas as tentativas de todos os modelos falham em produzir JSON
  // válido -> degrada o contato + processa pelo motor clássico.
  it('todos os modelos falham em produzir JSON válido: degrada o contato e cai pro motor clássico', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id); // autoRetry false -> 1 modelo, 5 tentativas
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(invalidJson);

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u7', chatId: 'c7', firstName: 'Zé' }),
    });

    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u7'));
    expect(contact.aiDegradedAt).not.toBeNull();
  });

  it('fallback esgotado (chatCompletion sempre lança): degrada o contato sem lançar exceção', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await configComRetry(user.id, funnel.id);
    const { OpenRouterError } = await import('@/lib/openrouter/client');
    vi.spyOn(openrouter, 'chatCompletion').mockRejectedValue(new OpenRouterError('falhou', 500));

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u8', chatId: 'c8', firstName: 'Zé' }),
    });

    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u8'));
    expect(contact.aiDegradedAt).not.toBeNull();
  });

  it('contato já degradado não chama chatCompletion de novo', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    await testDb.insert(telegramContacts).values({
      userId: user.id, botId: bot.id, telegramUserId: 'u9', chatId: 'c9', aiDegradedAt: new Date(),
    });
    const spy = vi.spyOn(openrouter, 'chatCompletion');

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u9', chatId: 'c9' }),
    });

    expect(spy).not.toHaveBeenCalled();
  });

  // Turno degenerado: JSON válido mas reply em branco E sem tool = nada a dizer/
  // fazer. Não pode deixar o cliente em silêncio: trata como falha de tentativa e
  // cai pro próximo modelo, que responde de verdade.
  it('turno vazio (reply em branco, tool null): tenta o próximo modelo e entrega a resposta dele', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await configComRetry(user.id, funnel.id);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(openrouter, 'chatCompletion')
      // modelo 1: 5 turnos vazios -> esgota
      .mockResolvedValueOnce(aiTurn('', null))
      .mockResolvedValueOnce(aiTurn('', null))
      .mockResolvedValueOnce(aiTurn('', null))
      .mockResolvedValueOnce(aiTurn('', null))
      .mockResolvedValueOnce(aiTurn('', null))
      // modelo 2: responde de verdade
      .mockResolvedValueOnce(aiTurn('Oi, tudo bem?', null));

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u10', chatId: 'c10', firstName: 'Bia' }),
    });

    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u10'));
    expect(contact.aiDegradedAt).toBeNull();
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Oi, tudo bem?')).toBe(true);
    errSpy.mockRestore();
  });

  // Erro "esperado" de tool (planId inexistente): a tool devolve string de erro,
  // NÃO cria venda, NÃO degrada e NÃO lança. O reply do modelo (framing) ainda é
  // entregue. generate_pix com id inválido não é irreversível (nenhuma venda).
  it('tool com id inválido não cria venda nem degrada o contato', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(
      aiTurn('Deixa eu verificar esse plano...', 'generate_pix', { planId: 'nao-existe' }),
    );

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u11', chatId: 'c11', text: 'quero o plano premium' }),
    });

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(0);
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u11'));
    expect(contact.aiDegradedAt).toBeNull();
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Deixa eu verificar esse plano...')).toBe(true);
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
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(aiTurn('Oi! Tudo certo?', null));
    const sendSpy = vi.spyOn(sharedTg, 'sendMessage')
      .mockRejectedValueOnce(new Error('blip transitório do Telegram'))
      .mockResolvedValue({ messageId: 999 });

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u12', chatId: 'c12', text: 'oi' }),
    })).resolves.toBeUndefined();

    // 1ª chamada falhou, 2ª (retry) foi a que efetivamente "entregou". O texto de
    // fio vai escapado em MarkdownV2 (o "!" vira "\!"); o log guarda a versão
    // legível sem escapes (verificado abaixo).
    expect(sendSpy).toHaveBeenCalledTimes(2);
    expect(sendSpy.mock.calls.some(([arg]) => arg.text === toTelegramMarkdownV2('Oi! Tudo certo?') && arg.parseMode === 'MarkdownV2')).toBe(true);
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Oi! Tudo certo?')).toBe(true);
  });

  it('reply acima de 4096 chars é enviado em múltiplas mensagens (chunked), não uma só estourando o limite', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    const longReply = 'Frase bem longa sobre o plano. '.repeat(200); // > 4096 chars
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(aiTurn(longReply, null));

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u13', chatId: 'c13', text: 'me conta tudo' }),
    });

    const sentToThisChat = sharedTg.sent.filter((m) => m.chatId === 'c13');
    expect(sentToThisChat.length).toBeGreaterThan(1);
    for (const m of sentToThisChat) expect(m.text.length).toBeLessThanOrEqual(4096);
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    const outCount = outbound.filter((m) => m.direction === 'out' && m.chatId === 'c13').length;
    expect(outCount).toBe(sentToThisChat.length);
  });

  it('tg.sendMessage falha em TODAS as tentativas: não lança, não duplica chamada de chatCompletion por causa da entrega', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    const chatCompletionSpy = vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(aiTurn('Oi! Sou a Bia', null));
    vi.spyOn(sharedTg, 'sendMessage').mockRejectedValue(new Error('Telegram fora do ar'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u14', chatId: 'c14', text: 'oi' }),
    })).resolves.toBeUndefined();

    // chatCompletion só deve ter sido chamado 1x — a falha de ENTREGA não é uma
    // falha de CHAMADA/JSON à IA, então não deve disparar o retry.
    expect(chatCompletionSpy).toHaveBeenCalledTimes(1);
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u14'));
    expect(contact.aiDegradedAt).toBeNull();
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  // Falha durante tool NÃO-mutante (list_plans) + logOutboundMessage lançando: como
  // nada irreversível aconteceu, o turno DEVE cair pro próximo modelo (retomável).
  it('falha (logOutboundMessage) durante tool NÃO-mutante: retenta com o próximo modelo', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await configComRetry(user.id, funnel.id);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const chatSpy = vi.spyOn(openrouter, 'chatCompletion')
      .mockResolvedValueOnce(aiTurn('Aqui vão eles!', 'list_plans', {}))
      .mockResolvedValueOnce(aiTurn('Beleza, aqui vão eles!', null));
    // logOutboundMessage lança SÓ na primeira chamada (modelo 1); depois sucede.
    vi.spyOn(funnelWebhook, 'logOutboundMessage')
      .mockRejectedValueOnce(new Error('Neon connection exhausted'))
      .mockResolvedValue(undefined as never);

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u15', chatId: 'c15', text: 'quais os planos?' }),
    })).resolves.toBeUndefined();

    expect(chatSpy).toHaveBeenCalledTimes(2); // retentou com o 2º modelo
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u15'));
    expect(contact.aiDegradedAt).toBeNull();
    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(0);
    errSpy.mockRestore();
  });

  // --- Guarda ESTRUTURAL: intendsToChargeNow incoerente com a tool chamada ---

  // Schema: intendsToChargeNow é OBRIGATÓRIO (não optional). Um JSON sem o campo
  // falha na validação Zod exatamente como JSON malformado -> consome tentativas e,
  // esgotadas, degrada o contato. Prova que o campo é required.
  it('JSON sem intendsToChargeNow falha no parse (campo obrigatório): degrada como JSON inválido', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id); // autoRetry false -> 1 modelo, 5 tentativas
    // Monta um turno SEM o campo intendsToChargeNow (não usa o helper aiTurn, que
    // sempre o inclui) para provar que a ausência derruba o AiTurnSchema.parse.
    const semCampo: openrouter.ChatCompletionResult = { text: JSON.stringify({ reply: 'Oi!', tool: null, args: {} }), toolCalls: [] };
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(semCampo);

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u20', chatId: 'c20', text: 'oi' }),
    });

    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u20'));
    expect(contact.aiDegradedAt).not.toBeNull(); // esgotou as tentativas de JSON válido
    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(0);
  });

  // Integração (bug de produção EXATO recém-observado): na 1ª tentativa o modelo
  // declara intendsToChargeNow:true mas tool:null, com um fraseado ("já está sendo
  // processado, aguarde") que escaparia da antiga lista de palavras-chave — provando
  // que o guard estrutural pega o bug independente da redação. Deve ser tratado como
  // JSON inválido: descarta o turno, NÃO cria venda, NÃO entrega o reply mentiroso,
  // consome 1 tentativa do MESMO modelo. Na 2ª tentativa o modelo se corrige (tool
  // coerente) e a venda É criada com o preço do SERVIDOR (money-safety).
  it('intendsToChargeNow:true sem tool mutante na 1ª tentativa: descarta o turno e retenta; na 2ª cria a venda', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id); // autoRetry false -> 1 modelo só
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const spy = vi.spyOn(openrouter, 'chatCompletion')
      // fraseado que passaria batido pela antiga heurística de keywords ("processado"/"aguarde")
      .mockResolvedValueOnce(aiTurn('Seu PIX já está sendo processado, aguarde!', null, {}, true))
      .mockResolvedValueOnce(aiTurn('Já vou gerar!', 'generate_pix', { planId: 'p1', includeOrderBump: false }, true));

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u18', chatId: 'c18', text: 'quero o básico' }),
    });

    expect(spy).toHaveBeenCalledTimes(2);
    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1); // só a venda da 2ª tentativa (coerente)
    expect(sales[0].totalCents).toBe(1000); // preço configurado no servidor, não inventado pelo modelo
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    // o reply mentiroso da 1ª tentativa NUNCA foi entregue
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text?.includes('sendo processado'))).toBe(false);
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Já vou gerar!')).toBe(true);
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u18'));
    expect(contact.aiDegradedAt).toBeNull();
    errSpy.mockRestore();
  });

  // ATUALIZADO por causa do Layer 2 (resgate determinístico): antes, 5 rejeições do
  // guard no 1º modelo trocavam pro 2º modelo. Agora, quando a ÚLTIMA tentativa é uma
  // rejeição-de-promessa-de-PIX E o funil tem plano ÚNICO, disparamos o resgate
  // determinístico (gera o PIX real do único plano) EM VEZ de trocar de modelo — o
  // cliente que foi prometido um PIX 5x recebe o PIX de verdade, não mais silêncio/
  // troca. Logo: 5 chamadas (sem swap), 1 venda real. (O mecanismo de swap-após-5
  // continua coberto pelo teste de JSON inválido acima.)
  it('intendsToChargeNow:true sem tool mutante em TODAS as 5 tentativas (plano único): resgate gera PIX real, sem trocar de modelo', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await configComRetry(user.id, funnel.id); // 1 plano p1, autoRetry ON
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const mismatch = aiTurn('Seu PIX já está sendo processado, aguarde!', null, {}, true);
    const spy = vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(mismatch);

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u19', chatId: 'c19', text: 'quero o básico' }),
    });

    expect(spy).toHaveBeenCalledTimes(5); // 5 do modelo 1; NÃO trocou pro modelo 2 (resgate)
    expect(spy.mock.calls.every((c) => c[1].model === 'deepseek/deepseek-v4-pro')).toBe(true);
    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1); // resgate determinístico gerou a venda real
    expect(sales[0].totalCents).toBe(1000); // preço do servidor
    expect(errSpy.mock.calls.some((c) => String(c[0]).includes('resgate determinístico'))).toBe(true);
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u19'));
    expect(contact.aiDegradedAt).toBeNull();
    errSpy.mockRestore();
  });

  // Caso REVERSO inofensivo: tool mutante (generate_pix) COM intendsToChargeNow:false.
  // O modelo chamou a tool mas declarou que não está avisando o cliente da cobrança —
  // isso NÃO deve ser bloqueado: a própria mensagem da tool (código PIX) informa o
  // cliente. A venda DEVE ser criada normalmente (o fix não pode superproteger e
  // barrar cobrança legítima só porque o booleano é false).
  it('tool generate_pix com intendsToChargeNow:false NÃO é bloqueado: venda é criada normalmente', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(
      aiTurn('Prontinho!', 'generate_pix', { planId: 'p1', includeOrderBump: false }, false),
    );

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u21', chatId: 'c21', text: 'quero o básico' }),
    });

    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1); // venda criada apesar do booleano false
    expect(sales[0].totalCents).toBe(1000);
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u21'));
    expect(contact.aiDegradedAt).toBeNull();
  });

  // --- MarkdownV2 (negrito) + fallback plano ---

  it('toTelegramMarkdownV2: converte **negrito** pra *negrito* e escapa especiais do texto plano', () => {
    expect(toTelegramMarkdownV2('Temos o **Plano 001** por **R$ 50,00**.')).toBe('Temos o *Plano 001* por *R$ 50,00*\\.');
    expect(toTelegramMarkdownV2('**R$ 50.00** é o valor!')).toBe('*R$ 50\\.00* é o valor\\!');
    expect(toTelegramMarkdownV2('Custa 10 - 20 reais.')).toBe('Custa 10 \\- 20 reais\\.');
  });

  it('markdown falha com 400 mas fallback em texto plano entrega a mensagem (não trava em silêncio)', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(aiTurn('Oi! Tudo bem?', null));
    const sendSpy = vi.spyOn(sharedTg, 'sendMessage').mockImplementation(async (i) => {
      if (i.parseMode) throw new Error('Bad Request: can\'t parse entities');
      return { messageId: 1 };
    });

    await expect(handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u16', chatId: 'c16', text: 'oi' }),
    })).resolves.toBeUndefined();

    expect(sendSpy.mock.calls.some(([arg]) => arg.parseMode === 'MarkdownV2')).toBe(true);
    expect(sendSpy.mock.calls.some(([arg]) => arg.parseMode === undefined && arg.text === 'Oi! Tudo bem?')).toBe(true);
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text === 'Oi! Tudo bem?')).toBe(true);
  });

  it('mensagem do código PIX (generate_pix) é enviada SEM parseMode (texto plano)', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(
      aiTurn('Aqui está seu PIX!', 'generate_pix', { planId: 'p1', includeOrderBump: false }),
    );

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u17', chatId: 'c17', text: 'quero o básico' }),
    });

    const pixMsg = sharedTg.sent.find((m) => m.chatId === 'c17' && m.text.startsWith('Código PIX'));
    expect(pixMsg).toBeDefined();
    expect(pixMsg?.parseMode).toBeUndefined(); // PIX nunca vai com parseMode (evita 400 por char especial no código)
  });

  // --- Layer 1: replyClaimsPix (guard de palavra-chave, cinto + suspensório) ---

  it('replyClaimsPix: pega os três fraseados reais observados em produção (incl. acentos)', () => {
    expect(replyClaimsPix('Vou gerar seu PIX agora!')).toBe(true);
    expect(replyClaimsPix('Seu PIX já está sendo processado, aguarde!')).toBe(true);
    expect(replyClaimsPix('Aí está seu PIX, amor!')).toBe(true);
    // variações de acento / caixa
    expect(replyClaimsPix('ai esta seu pix')).toBe(true);
    expect(replyClaimsPix('SEU PIX ESTÁ SENDO ENVIADO')).toBe(true);
    expect(replyClaimsPix('pix gerado com sucesso')).toBe(true);
  });

  it('replyClaimsPix: NÃO dispara sem a palavra "pix" (conversa/venda normal)', () => {
    expect(replyClaimsPix('Oi, tudo bem?')).toBe(false);
    // descrição de plano com preço é venda normal — não pode disparar (sem "pix")
    expect(replyClaimsPix('Temos o Plano 001 por R$ 50,00')).toBe(false);
    // "gerar" sem "pix" também não dispara
    expect(replyClaimsPix('Posso gerar um relatório pra você?')).toBe(false);
  });

  // Guard integração (a mentira EXATA de produção): reply afirma PIX no TEXTO com
  // intendsToChargeNow:false E tool:null (modelo mente nos dois campos). O guard de
  // texto (replyClaimsPix) pega mesmo com o booleano false -> descarta, retenta; na
  // 2ª tentativa o modelo se corrige e a venda é criada com o preço do SERVIDOR.
  it('reply mente "Aí está seu PIX" com intendsToChargeNow:false + tool null: rejeita e retenta; 2ª cria a venda', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id); // autoRetry false -> 1 modelo só
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const spy = vi.spyOn(openrouter, 'chatCompletion')
      .mockResolvedValueOnce(aiTurn('Aí está seu PIX, amor!', null, {}, false)) // mente nos dois campos
      .mockResolvedValueOnce(aiTurn('Já vou gerar!', 'generate_pix', { planId: 'p1', includeOrderBump: false }));

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u30', chatId: 'c30', text: 'quero o básico' }),
    });

    expect(spy).toHaveBeenCalledTimes(2);
    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1);
    expect(sales[0].totalCents).toBe(1000); // preço do servidor
    const outbound = await testDb.select().from(messageLogs).where(eq(messageLogs.botId, bot.id));
    // o reply mentiroso da 1ª tentativa NUNCA foi entregue
    expect(outbound.some((m) => m.direction === 'out' && (m.contentJson as { text?: string }).text?.includes('Aí está seu PIX'))).toBe(false);
    errSpy.mockRestore();
  });

  // --- Layer 2: resgate determinístico ---

  // Plano único: modelo mente nas 5 tentativas -> na última, resgate determinístico
  // gera o PIX real do único plano. Preço do servidor, exatamente 5 chamadas de
  // chatCompletion (não troca de modelo depois do resgate), e log distintivo.
  it('resgate determinístico (plano único): 5 mentiras -> gera PIX real do único plano, sem trocar de modelo', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await configComRetry(user.id, funnel.id); // 1 plano p1, autoRetry ON (>1 modelo)
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const lie = aiTurn('Seu PIX já está sendo processado, aguarde!', null, {}, false);
    const spy = vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(lie);

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u31', chatId: 'c31', text: 'quero o básico' }),
    });

    expect(spy).toHaveBeenCalledTimes(5); // 5 tentativas do modelo 1; NÃO trocou pro modelo 2
    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(1); // resgate gerou a venda real
    expect(sales[0].totalCents).toBe(1000); // preço do servidor
    const pixMsg = sharedTg.sent.find((m) => m.chatId === 'c31' && m.text.startsWith('Código PIX'));
    expect(pixMsg).toBeDefined(); // o PIX real foi entregue
    expect(errSpy.mock.calls.some((c) => String(c[0]).includes('resgate determinístico'))).toBe(true);
    const [contact] = await testDb.select().from(telegramContacts).where(eq(telegramContacts.telegramUserId, 'u31'));
    expect(contact.aiDegradedAt).toBeNull(); // não degradou: entregou de verdade
    errSpy.mockRestore();
  });

  // Múltiplos planos: ambíguo qual o cliente quer -> NÃO gera venda (não adivinha),
  // manda os botões de seleção de plano; sem troca de modelo após o resgate.
  it('resgate determinístico (múltiplos planos): 5 mentiras -> manda botões de seleção, NÃO cria venda', async () => {
    const { user } = await createUser();
    const { bot, funnel } = await setupBotEFunil(user.id);
    await configDoisPlanos(user.id, funnel.id); // 2 planos, autoRetry ON
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const lie = aiTurn('Aí está seu PIX, amor!', null, {}, false);
    const spy = vi.spyOn(openrouter, 'chatCompletion').mockResolvedValue(lie);

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: msgEvent({ telegramUserId: 'u32', chatId: 'c32', text: 'quero comprar' }),
    });

    expect(spy).toHaveBeenCalledTimes(5); // não trocou de modelo depois do resgate
    const sales = await testDb.select().from(funnelSales);
    expect(sales).toHaveLength(0); // não adivinha plano -> nenhuma venda
    const btnMsg = sharedTg.sent.find((m) => m.chatId === 'c32' && Array.isArray(m.buttons) && m.buttons.some((b) => b.value === 'plan:p1') && m.buttons.some((b) => b.value === 'plan:p2'));
    expect(btnMsg).toBeDefined(); // botões de seleção dos dois planos
    errSpy.mockRestore();
  });

  // --- Layer 2: delegação determinística de callbacks conhecidos ---

  // Um clique de botão (callback_query com data 'plan:p1') é delegado DIRETO ao
  // motor clássico (handleFunnelEvent), sem NUNCA chamar o LLM.
  it('callback_query com data plan:p1 delega ao handleFunnelEvent sem chamar o LLM', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    const chatSpy = vi.spyOn(openrouter, 'chatCompletion');
    const delegSpy = vi.spyOn(funnelRuntime, 'handleFunnelEvent').mockResolvedValue(undefined);

    await handleAiModeEvent(testDb, {
      botId: bot.id,
      ev: {
        kind: 'callback_query', firstName: null, lastName: null, username: null, languageCode: null,
        text: null, startParameter: null, callbackData: 'plan:p1', callbackQueryId: 'cbq1',
        telegramUserId: 'u33', chatId: 'c33',
      },
    });

    expect(delegSpy).toHaveBeenCalledTimes(1);
    expect(delegSpy.mock.calls[0][1].ev.callbackData).toBe('plan:p1');
    expect(chatSpy).not.toHaveBeenCalled(); // LLM nunca é envolvido
  });

  // --- Reset de conversa por 5 minutos de inatividade ---

  // loadHistory corta o histórico no último silêncio de 5+ minutos: mensagens
  // ANTES do buraco não são vistas pelo modelo (nova "sessão" começa do zero).
  it('loadHistory: descarta mensagens antes de um silêncio > 5 minutos (reset de sessão)', async () => {
    const { user } = await createUser();
    const { bot } = await setupBotEFunil(user.id);
    const now = Date.now();
    await testDb.insert(messageLogs).values([
      { botId: bot.id, chatId: 'c40', direction: 'in', kind: 'text', contentJson: { text: 'oi de 10min atras' }, createdAt: new Date(now - 10 * 60_000) },
      { botId: bot.id, chatId: 'c40', direction: 'out', kind: 'text', contentJson: { text: 'resposta de 6min atras' }, createdAt: new Date(now - 6 * 60_000) },
      { botId: bot.id, chatId: 'c40', direction: 'in', kind: 'text', contentJson: { text: 'mensagem fresca' }, createdAt: new Date(now - 1_000) },
      { botId: bot.id, chatId: 'c40', direction: 'out', kind: 'text', contentJson: { text: 'resposta fresca' }, createdAt: new Date(now) },
    ]);

    const history = await loadHistory(testDb, bot.id, 'c40');
    const texts = history.map((m) => m.content);
    // gap de 6min entre a "resposta de 6min atras" e a "mensagem fresca" corta ali:
    // só a sessão fresca sobrevive.
    expect(texts).toEqual(['mensagem fresca', 'resposta fresca']);
    expect(texts).not.toContain('oi de 10min atras');
    expect(texts).not.toContain('resposta de 6min atras');
  });
});
