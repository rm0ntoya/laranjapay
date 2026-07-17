import { and, eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { providerCredentials } from '@/db/schema';
import { encryptSecret, decryptSecret, maskToken } from '@/lib/crypto/secret-box';

export type Provider = 'asaas' | 'ggpix' | 'didit' | 'imgbb' | 'efi';

export const ENV_VAR_MAP: Record<Provider, Record<string, string>> = {
  asaas: {
    API_KEY: 'ASAAS_API_KEY',
    WEBHOOK_TOKEN: 'ASAAS_WEBHOOK_TOKEN',
    BASE_URL: 'ASAAS_BASE_URL',
    // Exibidos no boleto próprio (/boleto/:id) como beneficiário legal — titular da conta Asaas.
    // Defaults hardcoded na rota (ORANGEPAY LTDA, conferidos no boleto oficial 2026-07-11).
    BENEFICIARIO_NOME: 'ASAAS_BENEFICIARIO_NOME',
    BENEFICIARIO_DOC: 'ASAAS_BENEFICIARIO_DOC',
    BENEFICIARIO_AGENCIA_CODIGO: 'ASAAS_BENEFICIARIO_AGENCIA_CODIGO',
    BENEFICIARIO_ENDERECO: 'ASAAS_BENEFICIARIO_ENDERECO',
    // Credenciais de sandbox (conta separada da Asaas, api-sandbox.asaas.com) — usadas em
    // TODA chamada Asaas quando platformSettings.asaasSandboxEnabled está ligado (ver
    // asaasConfig() em src/lib/payments/instance.ts). Conta real ainda não aprovada
    // pela Asaas (2026-07-11) — sandbox é o único ambiente utilizável até a aprovação.
    API_KEY_SANDBOX: 'ASAAS_API_KEY_SANDBOX',
    BASE_URL_SANDBOX: 'ASAAS_BASE_URL_SANDBOX',
    WEBHOOK_TOKEN_SANDBOX: 'ASAAS_WEBHOOK_TOKEN_SANDBOX',
    // Webhook DISTINTO do de pagamentos — "Mecanismo de validação de saque via webhooks"
    // (Menu Asaas > Integrações > Mecanismos de segurança). Chamado de forma SÍNCRONA
    // ~5s após criar uma transferência/operação crítica; precisa responder
    // {"status":"APPROVED"|"REFUSED"} no corpo da MESMA resposta (ver critical-action-handler.ts).
    WEBHOOK_TOKEN_CRITICAL: 'ASAAS_WEBHOOK_TOKEN_CRITICAL',
    WEBHOOK_TOKEN_CRITICAL_SANDBOX: 'ASAAS_WEBHOOK_TOKEN_CRITICAL_SANDBOX',
  },
  ggpix: {
    API_KEY: 'GGPIXAPI_API_KEY',
    WEBHOOK_TOKEN: 'GGPIXAPI_WEBHOOK_TOKEN',
    WEBHOOK_BEARER_TOKEN: 'GGPIXAPI_WEBHOOK_BEARER_TOKEN',
    WEBHOOK_HMAC_SECRET: 'GGPIXAPI_WEBHOOK_HMAC_SECRET',
    BASE_URL: 'GGPIXAPI_BASE_URL',
  },
  didit: {
    API_KEY: 'DIDIT_API_KEY',
    WEBHOOK_SECRET: 'DIDIT_WEBHOOK_SECRET',
  },
  imgbb: {
    API_KEY: 'IMGBB_API_KEY',
  },
  // Efí (efipay) — sistema NOVO de chave Pix temporária, paralelo ao da Asaas. Padrão dual
  // prod/sandbox igual à Asaas: quando platformSettings.efiSandboxEnabled (default true)
  // está ligado, resolve os *_SANDBOX e sai por https://pix-h.api.efipay.com.br. mTLS: o
  // certificado de cliente .p12 é guardado como base64 em CERT_BASE64(/_SANDBOX).
  efi: {
    CLIENT_ID: 'EFI_CLIENT_ID',
    CLIENT_SECRET: 'EFI_CLIENT_SECRET',
    CERT_BASE64: 'EFI_CERT_BASE64',
    // Chave EVP própria da plataforma que PAGA os cash-outs (send-pix). Task B.
    PAYER_KEY: 'EFI_PAYER_KEY',
    // Token no PATH do webhook (/api/webhook/efi/:token) — mesma defesa do webhook Asaas. Task B.
    WEBHOOK_TOKEN: 'EFI_WEBHOOK_TOKEN',
    CLIENT_ID_SANDBOX: 'EFI_CLIENT_ID_SANDBOX',
    CLIENT_SECRET_SANDBOX: 'EFI_CLIENT_SECRET_SANDBOX',
    CERT_BASE64_SANDBOX: 'EFI_CERT_BASE64_SANDBOX',
    PAYER_KEY_SANDBOX: 'EFI_PAYER_KEY_SANDBOX',
    WEBHOOK_TOKEN_SANDBOX: 'EFI_WEBHOOK_TOKEN_SANDBOX',
  },
};

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { value: string | undefined; expiresAt: number }>();

function cacheKey(provider: Provider, keyName: string): string {
  return `${provider}:${keyName}`;
}

/** Exportado só pra uso interno de setCredential/clearCredential, mas exposto pra teste
 *  poder inspecionar isolamento de cache sem esperar o TTL. */
export function invalidateCredentialCache(provider: Provider, keyName: string): void {
  cache.delete(cacheKey(provider, keyName));
}

/** Banco vence sobre env var. Cache de 60s por (provider, keyName) — evita 1 SELECT por
 *  chamada de adapter sem exigir redeploy pra propagar uma troca feita no admin.
 *  Cacheia TODO resultado, inclusive "ausente" (undefined): env vars são estáticas pro
 *  tempo de vida do processo em Node/Vercel — nunca "aparecem" depois de ausentes (a
 *  única forma de isso mudar em runtime é via stub de teste). O webhook do GGPix
 *  (rota api/webhook/ggpix.$token) chama getCredential direto, sem camada de memoização
 *  por fora, então uma credencial genuinamente não configurada (config incompleta) sem
 *  cache negativo pagaria 1 SELECT a mais por chamada, em TODA requisição de webhook
 *  recebida enquanto a config estiver incompleta — exatamente o caminho quente que esse
 *  cache existe pra evitar. */
export async function getCredential(db: DB, provider: Provider, keyName: string): Promise<string | undefined> {
  const key = cacheKey(provider, keyName);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const [row] = await db.select().from(providerCredentials)
    .where(and(eq(providerCredentials.provider, provider), eq(providerCredentials.keyName, keyName)));

  const value = row ? decryptSecret(row.valueEncrypted) : process.env[ENV_VAR_MAP[provider][keyName]];
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

/** Limpa todo o cache — uso exclusivo de testes (module-level Map não é resetado por
 *  truncateAll()/vi.unstubAllEnvs(), então cada teste que dependa de estado fresco de
 *  credencial precisa chamar isto explicitamente). */
export function clearCredentialCacheForTests(): void {
  cache.clear();
}

export async function setCredential(
  db: DB, provider: Provider, keyName: string, value: string, updatedBy?: string,
): Promise<void> {
  const values = {
    provider, keyName, valueEncrypted: encryptSecret(value),
    updatedAt: new Date(), updatedBy: updatedBy ?? null,
  };
  await db.insert(providerCredentials).values(values)
    .onConflictDoUpdate({ target: [providerCredentials.provider, providerCredentials.keyName], set: values });
  invalidateCredentialCache(provider, keyName);
  await invalidateProviderClients(provider);
}

export async function clearCredential(db: DB, provider: Provider, keyName: string): Promise<void> {
  await db.delete(providerCredentials)
    .where(and(eq(providerCredentials.provider, provider), eq(providerCredentials.keyName, keyName)));
  invalidateCredentialCache(provider, keyName);
  await invalidateProviderClients(provider);
}

/** Clients Asaas cacheados em instance.ts guardam a apiKey antiga por até 60s;
 *  troca de credencial precisa valer na hora. Import dinâmico evita ciclo estático. */
async function invalidateProviderClients(provider: Provider): Promise<void> {
  if (provider === 'asaas') {
    const { invalidateAsaasClients } = await import('@/lib/payments/instance');
    invalidateAsaasClients();
  } else if (provider === 'efi') {
    const { invalidateEfiClients } = await import('@/lib/payments/instance');
    invalidateEfiClients();
  }
}

export interface CredentialInfo {
  masked: string | null;
  source: 'db' | 'env' | 'none';
}

/** Não usa o cache de getCredential (precisa saber a ORIGEM, não só o valor resolvido). */
export async function listCredentials(db: DB, provider: Provider): Promise<Record<string, CredentialInfo>> {
  const rows = await db.select().from(providerCredentials).where(eq(providerCredentials.provider, provider));
  const byKey = new Map(rows.map((r) => [r.keyName, r]));

  const result: Record<string, CredentialInfo> = {};
  for (const keyName of Object.keys(ENV_VAR_MAP[provider])) {
    const row = byKey.get(keyName);
    if (row) {
      result[keyName] = { masked: maskToken(decryptSecret(row.valueEncrypted)), source: 'db' };
      continue;
    }
    const envValue = process.env[ENV_VAR_MAP[provider][keyName]];
    result[keyName] = envValue
      ? { masked: maskToken(envValue), source: 'env' }
      : { masked: null, source: 'none' };
  }
  return result;
}
