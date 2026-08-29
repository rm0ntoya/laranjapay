import { db } from '@/db/client';
import type { PixProvider, TreasuryProvider, WalletId } from './types';
import { createRealGgpix } from './ggpix/real';
import { createMockGgpix } from './ggpix/mock';
import { createRealOnlyUp } from './onlyup/real';
import { createMockOnlyUp } from './onlyup/mock';
import { createOnlyUpAuth } from './onlyup/auth';
import { createRealAsaas } from './asaas/real';
import { createMockAsaas, createMockAsaasCustomers, createMockAsaasAddressKeys } from './asaas/mock';
import { createAsaasCustomers, type AsaasCustomersClient } from './asaas/customers';
import { createAsaasBoleto, type AsaasBoletoClient } from './asaas/boleto';
import { createMockAsaasBoleto } from './asaas/boleto.mock';
import { createAsaasCard, type AsaasCardClient } from './asaas/card';
import { createMockAsaasCard } from './asaas/card.mock';
import { createAsaasAddressKeys, type AsaasAddressKeysClient } from './asaas/address-keys';
import { createEfiAddressKeys, type EfiAddressKeysClient } from './efi/address-keys';
import { getCredential } from '@/services/provider-credentials';

const CACHE_TTL_MS = 60_000;
interface Cached<T> { value: T; expiresAt: number; }

async function buildGgpix(): Promise<PixProvider & TreasuryProvider> {
  const apiKey = await getCredential(db, 'ggpix', 'API_KEY');
  if (!apiKey) return createMockGgpix();
  const baseUrl = (await getCredential(db, 'ggpix', 'BASE_URL')) ?? 'https://ggatepixapi.com/api/v1';
  const webhookToken = await getCredential(db, 'ggpix', 'WEBHOOK_TOKEN');
  return createRealGgpix({
    baseUrl,
    apiKey,
    webhookUrl: `${process.env.APP_URL}/api/webhook/ggpix/${webhookToken}`,
    proxyUrl: process.env.FIXIE_URL,
  });
}

let ggpixCache: Cached<PixProvider & TreasuryProvider> | null = null;
export async function getGgpix(): Promise<PixProvider & TreasuryProvider> {
  if (ggpixCache && ggpixCache.expiresAt > Date.now()) return ggpixCache.value;
  const value = await buildGgpix();
  ggpixCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

/**
 * HISTÓRICO: até ~2026-07-08 a infra da OnlyUp roteava pelo header Host — era preciso
 * conectar em secureapi.onlyup-prod.onz.software (único SNI que aceitava nosso mTLS) e
 * sobrescrever Host: accounts.onlyup.com.br. Em ~2026-07-12 eles passaram a rotear por
 * SNI: o hack antigo caiu num backend default (404 genérico em toda rota, inclusive
 * /pix/payments/dict) e o SNI accounts.onlyup.com.br passou a aceitar mTLS diretamente
 * (verificado: handshake exige certificado de cliente). Conexão direta, sem override.
 */
const ONLYUP_ACCOUNTS_HOST = 'accounts.onlyup.com.br';
const ONLYUP_ACCOUNTS_HOST_HEADER = undefined;

async function buildOnlyUp(): Promise<PixProvider> {
  const clientId = await getCredential(db, 'onlyup', 'CLIENT_ID');
  const clientSecret = await getCredential(db, 'onlyup', 'CLIENT_SECRET');
  const pfxB64 = await getCredential(db, 'onlyup', 'CASHIN_PFX_B64');
  const pfxPass = await getCredential(db, 'onlyup', 'CASHIN_PFX_PASS');
  const accountsPfxB64 = await getCredential(db, 'onlyup', 'CASHOUT_PFX_B64');
  const accountsPfxPass = await getCredential(db, 'onlyup', 'CASHOUT_PFX_PASS');
  // Credencial de "API Contas" é dedicada — o client_id de cash-in (API QRCodes) não autentica aqui.
  const accountsClientId = await getCredential(db, 'onlyup', 'ACCOUNTS_CLIENT_ID');
  const accountsClientSecret = await getCredential(db, 'onlyup', 'ACCOUNTS_CLIENT_SECRET');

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

  const pixKey = (await getCredential(db, 'onlyup', 'CASHIN_PIX_KEY')) ?? '';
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

let onlyupCache: Cached<PixProvider> | null = null;
/** Zera o client OnlyUp cacheado. Chamado ao salvar/remover credencial onlyup no admin —
 *  sem isso a troca só valeria após o TTL de 60s. Igual invalidateAsaasClients/Efi. */
export function invalidateOnlyUpClient(): void { onlyupCache = null; }
export async function getOnlyup(): Promise<PixProvider> {
  if (onlyupCache && onlyupCache.expiresAt > Date.now()) return onlyupCache.value;
  const value = await buildOnlyUp();
  onlyupCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

const ASAAS_DEFAULT_BASE_URL = 'https://api.asaas.com/v3';
const ASAAS_SANDBOX_DEFAULT_BASE_URL = 'https://api-sandbox.asaas.com/v3';

/** Choke point único de credenciais Asaas — todo adapter (cash-in, boleto, customers,
 *  address-keys) passa por aqui. Quando platformSettings.asaasSandboxEnabled está ligado,
 *  resolve as credenciais *_SANDBOX em vez das de produção (conta real ainda não aprovada
 *  pela Asaas, 2026-07-11 — sandbox é o único ambiente utilizável até lá). Cache de 60s
 *  dos adapters (Cached<T> abaixo) significa que uma troca do toggle demora até 60s pra
 *  propagar — mesmo comportamento já aceito pra troca de credencial via admin. */
async function asaasConfig(): Promise<{ baseUrl: string; apiKey: string; proxyUrl?: string } | null> {
  const { isAsaasSandboxEnabled } = await import('@/services/platform-settings');
  const sandbox = await isAsaasSandboxEnabled(db);
  const suffix = sandbox ? '_SANDBOX' : '';
  const apiKey = await getCredential(db, 'asaas', `API_KEY${suffix}`);
  if (!apiKey) return null;
  const baseUrl = (await getCredential(db, 'asaas', `BASE_URL${suffix}`))
    ?? (sandbox ? ASAAS_SANDBOX_DEFAULT_BASE_URL : ASAAS_DEFAULT_BASE_URL);
  // Whitelist de IP habilitada na conta Asaas prod (2026-07-11): egress precisa sair pelo
  // proxy de IP fixo — mesma env var (e mesmo Squid na EC2) já usada pelo GGPix/OnlyUp.
  return { baseUrl, apiKey, proxyUrl: process.env.FIXIE_URL };
}

/** Zera os 5 clients Asaas cacheados. Chamado ao salvar credencial asaas ou trocar o
 *  toggle sandbox — sem isso a troca só valia após o TTL de 60s expirar. */
export function invalidateAsaasClients(): void {
  asaasCache = null;
  asaasCustomersCache = null;
  asaasBoletoCache = null;
  asaasCardCache = null;
  asaasAddressKeysCache = null;
}

let asaasCache: Cached<PixProvider> | null = null;
export async function getAsaas(): Promise<PixProvider> {
  if (asaasCache && asaasCache.expiresAt > Date.now()) return asaasCache.value;
  const cfg = await asaasConfig();
  const value = cfg ? createRealAsaas(cfg) : createMockAsaas();
  asaasCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

let asaasCustomersCache: Cached<AsaasCustomersClient> | null = null;
/** Client de customers Asaas (real ou mock in-memory). Usado por src/services/asaas-customer.ts. */
export async function getAsaasCustomers(): Promise<AsaasCustomersClient> {
  if (asaasCustomersCache && asaasCustomersCache.expiresAt > Date.now()) return asaasCustomersCache.value;
  const cfg = await asaasConfig();
  const value = cfg ? createAsaasCustomers(cfg) : createMockAsaasCustomers();
  asaasCustomersCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

let asaasBoletoCache: Cached<AsaasBoletoClient> | null = null;
/** Client de boleto Asaas (real ou mock in-memory). */
export async function getAsaasBoleto(): Promise<AsaasBoletoClient> {
  if (asaasBoletoCache && asaasBoletoCache.expiresAt > Date.now()) return asaasBoletoCache.value;
  const cfg = await asaasConfig();
  const value = cfg ? createAsaasBoleto(cfg) : createMockAsaasBoleto();
  asaasBoletoCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

let asaasCardCache: Cached<AsaasCardClient> | null = null;
/** Client de cartão de crédito Asaas (real ou mock in-memory). */
export async function getAsaasCard(): Promise<AsaasCardClient> {
  if (asaasCardCache && asaasCardCache.expiresAt > Date.now()) return asaasCardCache.value;
  const cfg = await asaasConfig();
  const value = cfg ? createAsaasCard(cfg) : createMockAsaasCard();
  asaasCardCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

let asaasAddressKeysCache: Cached<AsaasAddressKeysClient> | null = null;
/** Client de address-keys (Pix EVP pooled) + pix-transactions Asaas (real ou mock in-memory). */
export async function getAsaasAddressKeys(): Promise<AsaasAddressKeysClient> {
  if (asaasAddressKeysCache && asaasAddressKeysCache.expiresAt > Date.now()) return asaasAddressKeysCache.value;
  const cfg = await asaasConfig();
  const value = cfg ? createAsaasAddressKeys(cfg) : createMockAsaasAddressKeys();
  asaasAddressKeysCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

const EFI_DEFAULT_PIX_KEY_ENV = process.env.EFI_PAYER_KEY;

/** Choke point de credenciais Efí — resolve os slots *_SANDBOX quando efiSandboxEnabled
 *  (default TRUE, oposto da Asaas) está ligado. Espelha asaasConfig. */
async function buildEfi(): Promise<PixProvider | null> {
  const { isEfiSandboxEnabled } = await import('@/services/platform-settings');
  const sandbox = await isEfiSandboxEnabled(db);
  const suffix = sandbox ? '_SANDBOX' : '';
  const clientId = await getCredential(db, 'efi', `CLIENT_ID${suffix}`);
  const clientSecret = await getCredential(db, 'efi', `CLIENT_SECRET${suffix}`);
  const pfxBase64 = await getCredential(db, 'efi', `CERT_BASE64${suffix}`);
  // Sem credenciais/certificado não há como falar mTLS com a Efí — sem provider (cash-out
  // via efi falha alto e claro em criarEnvio, nunca silenciosamente com um mock que "paga").
  if (!clientId || !clientSecret || !pfxBase64) return null;
  const payerKey = (await getCredential(db, 'efi', `PAYER_KEY${suffix}`)) ?? EFI_DEFAULT_PIX_KEY_ENV ?? '';
  const { createEfiProvider } = await import('./efi/provider');
  return createEfiProvider({ clientId, clientSecret, pfxBase64, sandbox, payerKey });
}

let efiCache: Cached<PixProvider | null> | null = null;
/** Invalidado ao trocar credencial efi ou toggle sandbox (setEfiSandboxEnabled). */
export function invalidateEfiClients(): void { efiCache = null; efiAddressKeysCache = null; }
export async function getEfi(): Promise<PixProvider | null> {
  if (efiCache && efiCache.expiresAt > Date.now()) return efiCache.value;
  const value = await buildEfi();
  efiCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

/** Choke point de credenciais pro client de address-keys (EVP) da Efí — usado pelo pool/
 *  expiração da chave Pix temporária Efí (Task C). Espelha buildEfi (mesmo suffix
 *  *_SANDBOX conforme efiSandboxEnabled), mas SEM payerKey (não move dinheiro, só
 *  cria/apaga chaves). webhookUrl registra por chave onde a Efí entrega o Pix recebido
 *  (mesmo token de credencial usado por /api/webhook/efi/$token). */
async function buildEfiAddressKeys(): Promise<EfiAddressKeysClient | null> {
  const { isEfiSandboxEnabled } = await import('@/services/platform-settings');
  const sandbox = await isEfiSandboxEnabled(db);
  const suffix = sandbox ? '_SANDBOX' : '';
  const clientId = await getCredential(db, 'efi', `CLIENT_ID${suffix}`);
  const clientSecret = await getCredential(db, 'efi', `CLIENT_SECRET${suffix}`);
  const pfxBase64 = await getCredential(db, 'efi', `CERT_BASE64${suffix}`);
  if (!clientId || !clientSecret || !pfxBase64) return null;
  const webhookToken = await getCredential(db, 'efi', `WEBHOOK_TOKEN${suffix}`);
  // A Efí exige mTLS reverso pra chamar o webhook (ela apresenta cert cliente da própria
  // cadeia) — Vercel Functions não terminam mTLS. Por isso o webhook NÃO aponta pra
  // APP_URL direto: aponta pro proxy Nginx na EC2 (efi-hook.laranja.site) que termina o
  // handshake mTLS e repassa pra api.laranja.site como HTTPS normal.
  const rawEfiWebhookBaseUrl = process.env.EFI_WEBHOOK_BASE_URL;
  const efiWebhookBaseUrl = rawEfiWebhookBaseUrl && !/^https?:\/\//.test(rawEfiWebhookBaseUrl)
    ? `https://${rawEfiWebhookBaseUrl}` : rawEfiWebhookBaseUrl;
  const webhookUrl = webhookToken && efiWebhookBaseUrl
    ? `${efiWebhookBaseUrl}/api/webhook/efi/${webhookToken}` : undefined;
  return createEfiAddressKeys({ clientId, clientSecret, pfxBase64, sandbox, webhookUrl });
}

let efiAddressKeysCache: Cached<EfiAddressKeysClient | null> | null = null;
/** null quando credenciais/certificado da Efí ausentes — o pool/expiração da chave Pix
 *  temporária tratam null como "provider indisponível" e nunca fingem sucesso. */
export async function getEfiAddressKeys(): Promise<EfiAddressKeysClient | null> {
  if (efiAddressKeysCache && efiAddressKeysCache.expiresAt > Date.now()) return efiAddressKeysCache.value;
  const value = await buildEfiAddressKeys();
  efiAddressKeysCache = { value, expiresAt: Date.now() + CACHE_TTL_MS };
  return value;
}

/** Provedor PIX ativo — OnlyUp (cash-in). */
export async function getPix(): Promise<PixProvider> {
  return getOnlyup();
}

export async function getTreasury(): Promise<TreasuryProvider> {
  return getGgpix();
}

export async function getPixProvider(name: WalletId): Promise<PixProvider> {
  if (name === 'ggpix') return getGgpix();
  if (name === 'asaas') return getAsaas();
  if (name === 'efi') {
    const efi = await getEfi();
    if (!efi) {
      const { DomainError } = await import('@/lib/errors');
      throw new DomainError('carteira Efí não configurada (credenciais/certificado ausentes)', 'EFI_NOT_CONFIGURED');
    }
    return efi;
  }
  return getOnlyup();
}
