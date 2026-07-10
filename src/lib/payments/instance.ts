import type { PixProvider, TreasuryProvider, WalletId } from './types';
import { createRealGgpix } from './ggpix/real';
import { createMockGgpix } from './ggpix/mock';
import { createRealOnlyUp } from './onlyup/real';
import { createMockOnlyUp } from './onlyup/mock';
import { createOnlyUpAuth } from './onlyup/auth';

function buildGgpix(): PixProvider & TreasuryProvider {
  const apiKey = process.env.GGPIXAPI_API_KEY;
  if (!apiKey) return createMockGgpix();
  return createRealGgpix({
    baseUrl: process.env.GGPIXAPI_BASE_URL ?? 'https://ggatepixapi.com/api/v1',
    apiKey,
    webhookUrl: `${process.env.APP_URL}/api/webhook/ggpix/${process.env.GGPIXAPI_WEBHOOK_TOKEN}`,
    proxyUrl: process.env.FIXIE_URL,
  });
}

/**
 * accounts.onlyup.com.br e secureapi.onlyup-prod.onz.software resolvem pro MESMO servidor
 * (mesmo IP) — mas só secureapi aceita nosso certificado de cash-out no handshake mTLS.
 * As rotas documentadas (token e transferência), porém, só respondem sob o header
 * Host: accounts.onlyup.com.br. Confirmado testando manualmente linha a linha — sem essa
 * combinação exata, a API de accounts nunca autentica nem processa pagamento.
 */
const ONLYUP_ACCOUNTS_HOST = 'secureapi.onlyup-prod.onz.software';
const ONLYUP_ACCOUNTS_HOST_HEADER = 'accounts.onlyup.com.br';

function buildOnlyUp(): PixProvider {
  const clientId = process.env.ONLYUP_CLIENT_ID;
  const clientSecret = process.env.ONLYUP_CLIENT_SECRET;
  const pfxB64 = process.env.ONLYUP_CASHIN_PFX_B64;
  const pfxPass = process.env.ONLYUP_CASHIN_PFX_PASS;
  const accountsPfxB64 = process.env.ONLYUP_CASHOUT_PFX_B64;
  const accountsPfxPass = process.env.ONLYUP_CASHOUT_PFX_PASS;
  // Credencial de "API Contas" é dedicada — o client_id de cash-in (API QRCodes) não autentica aqui.
  const accountsClientId = process.env.ONLYUP_ACCOUNTS_CLIENT_ID;
  const accountsClientSecret = process.env.ONLYUP_ACCOUNTS_CLIENT_SECRET;

  if (!clientId || !clientSecret || !pfxB64) return createMockOnlyUp();

  const auth = createOnlyUpAuth({
    clientId,
    clientSecret,
    tokenUrl: 'https://api.pix.onlyup.com.br/oauth/token',
    pfxB64,
    pfxPass: pfxPass ?? '',
  });

  // API de accounts tem whitelist de IP — Vercel muda de IP a cada invocação, então precisa
  // sair pelo IP fixo do Fixie (mesmo proxy já usado pelo GGPix) tanto pro token quanto pro pagamento.
  const accountsProxyUrl = process.env.FIXIE_URL;

  const accountsAuth = (accountsPfxB64 && accountsClientId && accountsClientSecret)
    ? createOnlyUpAuth({
        clientId: accountsClientId,
        clientSecret: accountsClientSecret,
        tokenUrl: `https://${ONLYUP_ACCOUNTS_HOST}/api/v2/oauth/token`,
        pfxB64: accountsPfxB64,
        pfxPass: accountsPfxPass ?? '',
        hostHeaderOverride: ONLYUP_ACCOUNTS_HOST_HEADER,
        proxyUrl: accountsProxyUrl,
      })
    : auth;

  const pixKey = process.env.ONLYUP_CASHIN_PIX_KEY ?? '';
  if (!pixKey) {
    console.warn('[onlyup] ONLYUP_CASHIN_PIX_KEY não definido — cashIn vai falhar');
  }
  if (!accountsPfxB64 || !accountsClientId || !accountsClientSecret) {
    console.warn('[onlyup] credenciais/certificado de accounts incompletos — cashOut via OnlyUp vai falhar');
  }

  return createRealOnlyUp({
    pixBaseUrl: 'https://api.pix.onlyup.com.br',
    accountsBaseUrl: `https://${ONLYUP_ACCOUNTS_HOST}/api/v2`,
    pixKey,
    auth,
    pfxB64,
    pfxPass: pfxPass ?? '',
    accountsAuth,
    accountsPfxB64,
    accountsPfxPass,
    accountsHostHeaderOverride: ONLYUP_ACCOUNTS_HOST_HEADER,
    accountsProxyUrl,
  });
}

export const ggpix: PixProvider & TreasuryProvider = buildGgpix();
export const onlyup: PixProvider = buildOnlyUp();

/** Provedor PIX ativo — OnlyUp (cash-in). */
export const pix: PixProvider = onlyup;

export const treasury: TreasuryProvider = ggpix;

export function getPixProvider(name: WalletId): PixProvider {
  if (name === 'ggpix') return ggpix;
  // 'asaas' passa a resolver de verdade na Task 6 (buildAsaas). Até lá, lança
  // pra ninguém usar sem querer.
  if (name === 'asaas') throw new Error('asaas: provider ainda não configurado');
  return onlyup;
}
