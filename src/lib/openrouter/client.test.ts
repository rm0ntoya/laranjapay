import { describe, it, expect, vi, afterEach } from 'vitest';
import { chatCompletion, validateApiKey, OpenRouterError } from './client';

describe('openrouter client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('chatCompletion monta request OpenAI-compatible e retorna texto + tool_calls', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [{ message: { role: 'assistant', content: 'Oi!', tool_calls: [
          { id: 'call_1', function: { name: 'list_plans', arguments: '{}' } },
        ] } }],
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const r = await chatCompletion('sk-or-fake', {
      model: 'qwen/qwen3-coder:free',
      system: 'Seja simpática.',
      messages: [{ role: 'user', content: 'oi' }],
      tools: [{ name: 'list_plans', description: 'lista planos', parameters: { type: 'object', properties: {} } }],
    });

    expect(r.text).toBe('Oi!');
    expect(r.toolCalls).toEqual([{ id: 'call_1', name: 'list_plans', arguments: {} }]);
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(opts.headers.Authorization).toBe('Bearer sk-or-fake');
    const body = JSON.parse(opts.body);
    expect(body.model).toBe('qwen/qwen3-coder:free');
    expect(body.messages[0]).toEqual({ role: 'system', content: 'Seja simpática.' });
  });

  it('mensagem assistant com toolCalls vira tool_calls no body OpenAI-compatible', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { role: 'assistant', content: 'ok', tool_calls: [] } }] }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await chatCompletion('sk-or-fake', {
      model: 'x',
      system: 'sys',
      messages: [
        { role: 'user', content: 'quero o básico' },
        { role: 'assistant', content: '', toolCalls: [{ id: 'call_1', name: 'generate_pix', arguments: { planId: 'p1' } }] },
        { role: 'tool', content: '{"saleId":"s1"}', toolCallId: 'call_1' },
      ],
      tools: [],
    });

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    // system(0) + user(1) + assistant(2) + tool(3)
    const assistant = body.messages[2];
    expect(assistant.tool_calls).toEqual([
      { id: 'call_1', type: 'function', function: { name: 'generate_pix', arguments: JSON.stringify({ planId: 'p1' }) } },
    ]);
    // backward-compat: mensagem sem toolCalls não ganha a chave
    expect(body.messages[1].tool_calls).toBeUndefined();
  });

  it('responseFormat presente: inclui response_format {type:json_object} no body', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { role: 'assistant', content: '{}' } }] }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await chatCompletion('sk-or-fake', {
      model: 'x', system: 'sys', messages: [{ role: 'user', content: 'oi' }], tools: [],
      responseFormat: { type: 'json_object' },
    });

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.response_format).toEqual({ type: 'json_object' });
  });

  it('responseFormat omitido: body NÃO ganha a chave response_format (regressão do outro chamador)', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { role: 'assistant', content: 'ok' } }] }),
    });
    vi.stubGlobal('fetch', mockFetch);

    await chatCompletion('sk-or-fake', {
      model: 'x', system: 'sys', messages: [{ role: 'user', content: 'oi' }], tools: [],
    });

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect('response_format' in body).toBe(false);
    // shape byte-idêntico ao de antes da feature: model + messages + tools, nada mais
    expect(Object.keys(body).sort()).toEqual(['messages', 'model', 'tools']);
  });

  it('chatCompletion lança erro tipado em resposta não-ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => 'invalid key' }));
    await expect(chatCompletion('sk-bad', { model: 'x', system: '', messages: [], tools: [] }))
      .rejects.toMatchObject({ status: 401 });
  });

  it('chatCompletion lança OpenRouterError (não erro cru) quando fetch rejeita (timeout/rede)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network down')));
    await expect(chatCompletion('sk-x', { model: 'x', system: '', messages: [], tools: [] }))
      .rejects.toBeInstanceOf(OpenRouterError);
  });

  it('validateApiKey retorna true/false sem gastar tokens de modelo pago', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: { limit: 10 } }) }));
    expect(await validateApiKey('sk-or-good')).toBe(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    expect(await validateApiKey('sk-or-bad')).toBe(false);
  });
});
