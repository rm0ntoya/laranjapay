import type { PixProvider, TreasuryProvider } from './types';
import { createRealGgpix } from './ggpix/real';
import { createMockGgpix } from './ggpix/mock';

/**
 * Instância única do provedor de pagamentos.
 * Real quando GGPIXAPI_API_KEY está definido; mock determinístico caso contrário
 * (dev/testes sem credenciais). Egress real roteado pela Fixie (FIXIE_URL) para
 * passar na whitelist de IP da GGPix.
 */
function build(): PixProvider & TreasuryProvider {
  const apiKey = process.env.GGPIXAPI_API_KEY;
  if (!apiKey) return createMockGgpix();

  return createRealGgpix({
    baseUrl: process.env.GGPIXAPI_BASE_URL ?? 'https://ggpixapi.com/api/v1',
    apiKey,
    webhookUrl: `${process.env.APP_URL}/api/webhook/ggpix/${process.env.GGPIXAPI_WEBHOOK_TOKEN}`,
    proxyUrl: process.env.FIXIE_URL,
  });
}

export const pix: PixProvider & TreasuryProvider = build();
