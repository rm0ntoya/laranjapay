import { createFileRoute } from '@tanstack/react-router';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { listEndpoints, getEndpoint } from '@/lib/api-docs/endpoints';
import { getErrorCodes } from '@/lib/api-docs/errors';
import { getSecurityGuide } from '@/lib/api-docs/security';
import { getBestPractices } from '@/lib/api-docs/best-practices';
import { getWebhooksGuide } from '@/lib/api-docs/webhooks';

const WALLETS = [
  {
    id: 'principal',
    label: 'PIX Principal',
    description: 'Carteira padrão — usada quando o campo wallet é omitido em cashin/cashout.',
  },
  {
    id: 'secundaria',
    label: 'PIX Plus',
    description: 'Carteira alternativa — saldo e fees independentes da principal.',
  },
] as const;

const HOW_TO_CHOOSE_WALLET =
  'A conta tem duas carteiras PIX independentes, selecionáveis via o campo opcional wallet em cashin e cashout ' +
  "('principal' ou 'secundaria', default 'principal' se omitido). Os saldos são SEPARADOS por carteira — GET " +
  '/api/v2/balance retorna os dois individualmente em data.wallets, além do available agregado (soma das duas). ' +
  'Um cashout em wallet: "secundaria" só pode sacar do saldo de secundaria (INSUFFICIENT_FUNDS se insuficiente, ' +
  'mesmo com saldo sobrando na outra carteira). As taxas (fee) também podem ser diferentes entre as duas ' +
  'carteiras. Ver get_best_practices, seção "Escolhendo a carteira", para detalhes completos.';

function buildServer(): McpServer {
  const server = new McpServer({ name: 'laranjapay-api-docs', version: '1.0.0' });

  server.registerTool(
    'list_endpoints',
    {
      title: 'List API Endpoints',
      description: 'Lista todos os endpoints da API pública LaranjaPay (método, path, scope, resumo).',
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify(listEndpoints(), null, 2) }],
    }),
  );

  const validEndpointNames = listEndpoints()
    .map((e) => e.name)
    .join(', ');

  server.registerTool(
    'get_endpoint',
    {
      title: 'Get Endpoint Details',
      description: `Detalhes completos de um endpoint: request/response, exemplo curl, scope, erros possíveis. Nomes válidos: ${validEndpointNames}.`,
      inputSchema: { name: z.string() },
    },
    async ({ name }) => {
      const endpoint = getEndpoint(name);
      if (!endpoint) {
        return {
          content: [{ type: 'text', text: `Endpoint "${name}" não encontrado. Use list_endpoints pra ver os nomes válidos.` }],
          isError: true,
        };
      }
      return { content: [{ type: 'text', text: JSON.stringify(endpoint, null, 2) }] };
    },
  );

  server.registerTool(
    'get_error_codes',
    {
      title: 'Get Error Codes',
      description: 'Tabela de todos os códigos de erro da API: código, status HTTP, descrição, em qual endpoint ocorre.',
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify(getErrorCodes(), null, 2) }],
    }),
  );

  server.registerTool(
    'get_security_guide',
    {
      title: 'Get Security Guide',
      description: 'Guia de segurança: HMAC-SHA256, nonce anti-replay, IP whitelist, tolerância de timestamp — como assinar requisições de cashout.',
    },
    async () => ({
      content: [{ type: 'text', text: getSecurityGuide() }],
    }),
  );

  server.registerTool(
    'get_best_practices',
    {
      title: 'Get Best Practices',
      description: 'Boas práticas: idempotência via external_id, nunca logar secrets, validação de webhook, assincronia do cashout, decimal vs centavos.',
    },
    async () => ({
      content: [{ type: 'text', text: getBestPractices() }],
    }),
  );

  server.registerTool(
    'get_webhooks',
    {
      title: 'Get Webhooks (Postback)',
      description: 'Contrato dos webhooks/postback que a LaranjaPay ENVIA ao seu servidor pra confirmar cash-in/cash-out: eventos (cashin.confirmed, cashout.confirmed, cashout.failed), corpo JSON, headers, verificação da assinatura HMAC-SHA256, retries e idempotência. É o mecanismo oficial de confirmação de depósito server-to-server (a URL é configurada no painel, por app de API).',
    },
    async () => ({
      content: [{ type: 'text', text: getWebhooksGuide() }],
    }),
  );

  server.registerTool(
    'get_wallets',
    {
      title: 'Get Wallets',
      description: 'Lista as duas carteiras PIX da conta (principal / secundaria), seus labels e como escolher qual usar em cashin/cashout.',
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify({ wallets: WALLETS, how_to_choose: HOW_TO_CHOOSE_WALLET }, null, 2) }],
    }),
  );

  return server;
}

async function handleMcpRequest(request: Request): Promise<Response> {
  const server = buildServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(request);
}

export const Route = createFileRoute('/mcp')({
  server: {
    handlers: {
      GET: async ({ request }) => handleMcpRequest(request),
      POST: async ({ request }) => handleMcpRequest(request),
      DELETE: async ({ request }) => handleMcpRequest(request),
    },
  },
});
