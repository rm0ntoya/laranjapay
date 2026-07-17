import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { eq, and } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { providerCredentials } from '@/db/schema';
import {
  getCredential,
  setCredential,
  clearCredential,
  listCredentials,
  clearCredentialCacheForTests,
} from './provider-credentials';

describe('provider-credentials', () => {
  beforeAll(async () => {
    await ensureMigrated();
    // Convenção do repo (ver telegram-bot.test.ts etc.): secret-box.ts exige TOKEN_ENC_KEY
    // (32 bytes base64) e não é definida em .env.test. setCredential/listCredentials chamam
    // encryptSecret/decryptSecret, então sem isso os testes 3-6 explodem com "TOKEN_ENC_KEY
    // ausente" antes mesmo de chegar na asserção.
    process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 8).toString('base64');
  });
  beforeEach(async () => {
    await truncateAll();
    vi.unstubAllEnvs();
    clearCredentialCacheForTests();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sem banco e sem env var: retorna undefined', async () => {
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBeUndefined();
  });

  it('sem banco, com env var: cai no fallback', async () => {
    vi.stubEnv('ASAAS_API_KEY', 'env-value-123');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('env-value-123');
  });

  it('setCredential grava cifrado; getCredential decifra e prioriza banco sobre env var', async () => {
    vi.stubEnv('ASAAS_API_KEY', 'env-value-should-lose');
    await setCredential(testDb, 'asaas', 'API_KEY', 'db-value-wins');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('db-value-wins');

    const [row] = await testDb.select().from(providerCredentials)
      .where(and(eq(providerCredentials.provider, 'asaas'), eq(providerCredentials.keyName, 'API_KEY')));
    expect(row.valueEncrypted).not.toBe('db-value-wins');
    expect(row.valueEncrypted.startsWith('v1.')).toBe(true);
  });

  it('clearCredential remove a linha do banco e volta a cair no fallback env var', async () => {
    vi.stubEnv('ASAAS_API_KEY', 'env-fallback');
    await setCredential(testDb, 'asaas', 'API_KEY', 'db-value');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('db-value');

    await clearCredential(testDb, 'asaas', 'API_KEY');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('env-fallback');
  });

  it('setCredential invalida só a entrada específica do cache, não as outras', async () => {
    await setCredential(testDb, 'asaas', 'API_KEY', 'v1');
    await setCredential(testDb, 'ggpix', 'API_KEY', 'ggpix-v1');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('v1');
    expect(await getCredential(testDb, 'ggpix', 'API_KEY')).toBe('ggpix-v1');

    await setCredential(testDb, 'asaas', 'API_KEY', 'v2');
    expect(await getCredential(testDb, 'asaas', 'API_KEY')).toBe('v2');
    expect(await getCredential(testDb, 'ggpix', 'API_KEY')).toBe('ggpix-v1');
  });

  it('efi: round-trip cifrado/decifrado das credenciais prod e sandbox (incl. cert base64)', async () => {
    // Simula um cert .p12 binário como base64 (o que setCredential recebe pro slot CERT_BASE64).
    const fakeCertB64 = Buffer.from([0x30, 0x82, 0x0a, 0x01, 0xff, 0x00]).toString('base64');
    await setCredential(testDb, 'efi', 'CLIENT_ID_SANDBOX', 'Client_Id_sandbox_xyz');
    await setCredential(testDb, 'efi', 'CLIENT_SECRET_SANDBOX', 'Client_Secret_sandbox_xyz');
    await setCredential(testDb, 'efi', 'CERT_BASE64_SANDBOX', fakeCertB64);

    expect(await getCredential(testDb, 'efi', 'CLIENT_ID_SANDBOX')).toBe('Client_Id_sandbox_xyz');
    expect(await getCredential(testDb, 'efi', 'CLIENT_SECRET_SANDBOX')).toBe('Client_Secret_sandbox_xyz');
    // cert sobrevive ao round-trip byte-a-byte
    const back = await getCredential(testDb, 'efi', 'CERT_BASE64_SANDBOX');
    expect(back).toBe(fakeCertB64);
    expect(Buffer.from(back!, 'base64')).toEqual(Buffer.from([0x30, 0x82, 0x0a, 0x01, 0xff, 0x00]));

    // guardado cifrado, não em claro
    const [row] = await testDb.select().from(providerCredentials)
      .where(and(eq(providerCredentials.provider, 'efi'), eq(providerCredentials.keyName, 'CERT_BASE64_SANDBOX')));
    expect(row.valueEncrypted.startsWith('v1.')).toBe(true);
    expect(row.valueEncrypted).not.toContain(fakeCertB64);
  });

  it('efi: slots prod e sandbox são independentes (seleção por sufixo)', async () => {
    await setCredential(testDb, 'efi', 'CLIENT_ID_SANDBOX', 'sandbox-id');
    expect(await getCredential(testDb, 'efi', 'CLIENT_ID_SANDBOX')).toBe('sandbox-id');
    // slot de produção segue vazio (decisão de segurança: prod só quando o usuário confirmar)
    expect(await getCredential(testDb, 'efi', 'CLIENT_ID')).toBeUndefined();
  });

  it('listCredentials retorna masked + source para cada key_name do provider', async () => {
    vi.stubEnv('ASAAS_WEBHOOK_TOKEN', 'env-webhook-token-xyz');
    await setCredential(testDb, 'asaas', 'API_KEY', 'abcd1234');

    const list = await listCredentials(testDb, 'asaas');
    expect(list.API_KEY).toEqual({ masked: '****1234', source: 'db' });
    expect(list.WEBHOOK_TOKEN).toEqual({ masked: '****-xyz', source: 'env' });
    expect(list.BASE_URL).toEqual({ masked: null, source: 'none' });
  });
});
