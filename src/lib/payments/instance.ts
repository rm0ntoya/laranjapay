import type { PixProvider, TreasuryProvider } from './types';
import { createRealGgpix } from './ggpix/real';
import { createMockGgpix } from './ggpix/mock';
import { createRealOnlyUp } from './onlyup/real';
import { createMockOnlyUp } from './onlyup/mock';
import { createOnlyUpAuth } from './onlyup/auth';

function buildGgpix(): PixProvider & TreasuryProvider {
  const apiKey = process.env.GGPIXAPI_API_KEY;
  if (!apiKey) return createMockGgpix();
  return createRealGgpix({
    baseUrl: process.env.GGPIXAPI_BASE_URL ?? 'https://ggpixapi.com/api/v1',
    apiKey,
    webhookUrl: `${process.env.APP_URL}/api/webhook/ggpix/${process.env.GGPIXAPI_WEBHOOK_TOKEN}`,
    proxyUrl: process.env.FIXIE_URL,
  });
}

function buildOnlyUp(): PixProvider {
  const clientId = process.env.ONLYUP_CLIENT_ID;
  const clientSecret = process.env.ONLYUP_CLIENT_SECRET;
  if (!clientId || !clientSecret) return createMockOnlyUp();

  const auth = createOnlyUpAuth({
    clientId,
    clientSecret,
    tokenUrl: 'https://api.pix.onlyup.com/oauth/token',
    mtlsCert: process.env.ONLYUP_MTLS_CERT ?? '',
    mtlsKey: process.env.ONLYUP_MTLS_KEY ?? '',
  });

  const pixKey = process.env.ONLYUP_PIX_KEY ?? '';
  if (!pixKey) {
    console.warn('[onlyup] ONLYUP_PIX_KEY não definido — cashIn vai falhar na API');
  }

  return createRealOnlyUp({
    pixBaseUrl: process.env.ONLYUP_PIX_BASE_URL ?? 'https://api.pix.onlyup.com.br',
    accountsBaseUrl: process.env.ONLYUP_ACCOUNTS_BASE_URL ?? 'https://accounts.onlyup.com.br/api/v2',
    pixKey,
    auth,
  });
}

/** Provedor PIX primário (OnlyUp). Todos os call sites usam este. */
export const pix: PixProvider = buildOnlyUp();

/**
 * GGPix mantido como secundário. Também expõe TreasuryProvider (crypto).
 * Futuramente: usuário pode escolher carteira → getPixProvider('ggpix').
 */
export const ggpix: PixProvider & TreasuryProvider = buildGgpix();

/** TreasuryProvider (crypto BRL→USDT) — permanece no GGPix. */
export const treasury: TreasuryProvider = ggpix;

/** Hook para multi-carteira futura. Retorna o provedor pelo nome. */
export function getPixProvider(name: 'onlyup' | 'ggpix'): PixProvider {
  return name === 'ggpix' ? ggpix : pix;
}
