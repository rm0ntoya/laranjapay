import { describe, it, expect, beforeAll } from 'vitest';
import { Route } from './mcp';

const handlers = Route.options.server!.handlers as unknown as {
  POST: (ctx: { request: Request }) => Promise<Response>;
};
const POST = handlers.POST;

const PROTOCOL_VERSION = '2025-06-18';

function mcpRequest(body: unknown, extraHeaders: Record<string, string> = {}) {
  return new Request('http://localhost/mcp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
}

async function initialize() {
  const res = await POST({
    request: mcpRequest({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: 'test-client', version: '1.0.0' },
      },
    }),
  });
  expect(res.status).toBe(200);
  return res.json();
}

describe('MCP server (/mcp)', () => {
  it('responde initialize com serverInfo', async () => {
    const body = await initialize();
    expect(body.result.serverInfo.name).toBe('laranjapay-api-docs');
  });

  it('lista as 7 tools em tools/list', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    const names = body.result.tools.map((t: { name: string }) => t.name).sort();
    expect(names).toEqual([
      'get_best_practices',
      'get_endpoint',
      'get_error_codes',
      'get_security_guide',
      'get_wallets',
      'get_webhooks',
      'list_endpoints',
    ]);
  });

  it('get_endpoint description lista os nomes válidos atualizados (inclui os 3 novos endpoints de auth)', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 2, method: 'tools/list' },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    const tool = body.result.tools.find((t: { name: string }) => t.name === 'get_endpoint');
    expect(tool.description).toContain('auth_login');
    expect(tool.description).toContain('auth_refresh');
    expect(tool.description).toContain('auth_logout');
  });

  it('tools/call list_endpoints retorna os 28 endpoints', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_endpoints', arguments: {} } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    const parsed = JSON.parse(body.result.content[0].text);
    expect(parsed).toHaveLength(28);
  });

  it('tools/call get_endpoint com auth_login retorna os dados reais do endpoint novo (Task 5)', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_endpoint', arguments: { name: 'auth_login' } } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    const parsed = JSON.parse(body.result.content[0].text);
    expect(parsed.name).toBe('auth_login');
    expect(parsed.method).toBe('POST');
    expect(parsed.path).toBe('/api/v2/auth/login');
    expect(parsed.errors).toContain('TWO_FACTOR_REQUIRED');
    expect(parsed.errors).toContain('ACCOUNT_SUSPENDED');
  });

  it('tools/call get_error_codes inclui os códigos novos (INVALID_WALLET, ACCOUNT_SUSPENDED)', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_error_codes', arguments: {} } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    const parsed = JSON.parse(body.result.content[0].text);
    const codes = parsed.map((e: { code: string }) => e.code);
    expect(codes).toContain('INVALID_WALLET');
    expect(codes).toContain('ACCOUNT_SUSPENDED');
  });

  it('tools/call get_best_practices reflete a seção "Escolhendo a carteira" (Task 5)', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_best_practices', arguments: {} } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    expect(body.result.content[0].text).toContain('Escolhendo a carteira');
  });

  it('tools/call get_wallets retorna as duas carteiras com os labels corretos', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_wallets', arguments: {} } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    const parsed = JSON.parse(body.result.content[0].text);
    expect(parsed.wallets).toHaveLength(2);
    const principal = parsed.wallets.find((w: { id: string }) => w.id === 'principal');
    const secundaria = parsed.wallets.find((w: { id: string }) => w.id === 'secundaria');
    expect(principal.label).toBe('PIX Principal');
    expect(secundaria.label).toBe('PIX Plus');
    expect(parsed.how_to_choose).toContain('principal');
    expect(parsed.how_to_choose).toContain('secundaria');
  });

  it('tools/call get_endpoint com nome inválido retorna isError', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_endpoint', arguments: { name: 'inexistente' } } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    expect(body.result.isError).toBe(true);
  });

  it('tools/call get_security_guide retorna texto com HMAC', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'get_security_guide', arguments: {} } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    expect(body.result.content[0].text).toContain('HMAC-SHA256');
  });
});
