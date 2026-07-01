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
  const pfxB64 = process.env.ONLYUP_CASHIN_PFX_B64;
  const pfxPass = process.env.ONLYUP_CASHIN_PFX_PASS;
  const accountsPfxB64 = process.env.ONLYUP_CASHOUT_PFX_B64;
  const accountsPfxPass = process.env.ONLYUP_CASHOUT_PFX_PASS;

  if (!clientId || !clientSecret || !pfxB64) return createMockOnlyUp();

  const tokenUrl = 'https://api.pix.onlyup.com.br/oauth/token';

  const auth = createOnlyUpAuth({
    clientId,
    clientSecret,
    tokenUrl,
    pfxB64,
    pfxPass: pfxPass ?? '',
  });

  // Sem certificado de accounts: cai pro mesmo client de cash-in (cash-out continuará falhando
  // até o cert de accounts ser configurado — melhor que quebrar o cash-in por falta de config).
  const accountsAuth = accountsPfxB64
    ? createOnlyUpAuth({ clientId, clientSecret, tokenUrl, pfxB64: accountsPfxB64, pfxPass: accountsPfxPass ?? '' })
    : auth;

  const pixKey = process.env.ONLYUP_CASHIN_PIX_KEY ?? '';
  if (!pixKey) {
    console.warn('[onlyup] ONLYUP_CASHIN_PIX_KEY não definido — cashIn vai falhar');
  }
  if (!accountsPfxB64) {
    console.warn('[onlyup] ONLYUP_CASHOUT_PFX_B64 não definido — cashOut via OnlyUp vai falhar');
  }

  return createRealOnlyUp({
    pixBaseUrl: 'https://api.pix.onlyup.com.br',
    accountsBaseUrl: 'https://accounts.onlyup.com.br/api/v2',
    pixKey,
    auth,
    pfxB64,
    pfxPass: pfxPass ?? '',
    accountsAuth,
    accountsPfxB64,
    accountsPfxPass,
  });
}

export const ggpix: PixProvider & TreasuryProvider = buildGgpix();
export const onlyup: PixProvider = buildOnlyUp();

/** Provedor PIX ativo — OnlyUp (cash-in). */
export const pix: PixProvider = onlyup;

/** Treasury (cashOut/saque) permanece no GGPix enquanto OnlyUp accounts não disponível. */
export const treasury: TreasuryProvider = ggpix;

export function getPixProvider(name: 'onlyup' | 'ggpix'): PixProvider {
  return name === 'ggpix' ? ggpix : onlyup;
}
