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

  it('lista as 5 tools em tools/list', async () => {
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
      'list_endpoints',
    ]);
  });

  it('tools/call list_endpoints retorna os 6 endpoints', async () => {
    await initialize();
    const res = await POST({
      request: mcpRequest(
        { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_endpoints', arguments: {} } },
        { 'mcp-protocol-version': PROTOCOL_VERSION },
      ),
    });
    const body = await res.json();
    const parsed = JSON.parse(body.result.content[0].text);
    expect(parsed).toHaveLength(6);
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
