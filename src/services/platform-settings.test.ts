import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import {
  isKycEnabled,
  setKycEnabled,
  getWalletSettings,
  setWalletSettings,
  isWalletEnabled,
  assertWalletEnabled,
} from '@/services/platform-settings';
import { assertVerified } from '@/services/verification';
import { users } from '@/db/schema';
import { eq } from 'drizzle-orm';

describe('platform settings — toggle de KYC', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sem configuração salva, KYC vem desativado por padrão', async () => {
    expect(await isKycEnabled(testDb)).toBe(false);
  });

  it('setKycEnabled liga e desliga a flag global', async () => {
    await setKycEnabled(testDb, true);
    expect(await isKycEnabled(testDb)).toBe(true);
    await setKycEnabled(testDb, false);
    expect(await isKycEnabled(testDb)).toBe(false);
  });

  it('com KYC desligado, conta com documentos pendentes passa no gate (auto-aprovada)', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await testDb.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
    await expect(assertVerified(testDb, user.id)).resolves.toBeUndefined();
  });

  it('com KYC ligado, conta que nunca verificou documentos é bloqueada', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ kycStatus: 'pending' });
    await testDb.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
    await expect(assertVerified(testDb, user.id)).rejects.toMatchObject({ code: 'NOT_VERIFIED' });
  });

  it('religar o KYC não aprova retroativamente quem só passou pelo modo desligado', async () => {
    const { user } = await createUser({ kycStatus: 'pending' });
    await testDb.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
    await expect(assertVerified(testDb, user.id)).resolves.toBeUndefined(); // ok enquanto desligado
    await setKycEnabled(testDb, true);
    await expect(assertVerified(testDb, user.id)).rejects.toMatchObject({ code: 'NOT_VERIFIED' }); // volta a bloquear
  });

  it('com KYC ligado, conta já aprovada de fato continua passando', async () => {
    await setKycEnabled(testDb, true);
    const { user } = await createUser({ kycStatus: 'approved' });
    await testDb.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
    await expect(assertVerified(testDb, user.id)).resolves.toBeUndefined();
  });
});

describe('wallet settings', () => {
  beforeAll(async () => {
    await ensureMigrated();
  });
  beforeEach(async () => {
    await truncateAll();
  });

  it('sem linha global retorna defaults (onlyup/ggpix on, asaas off, cliente fixo on)', async () => {
    expect(await getWalletSettings(testDb)).toEqual({
      onlyupEnabled: true,
      ggpixEnabled: true,
      asaasEnabled: false,
      asaasClienteFixoEnabled: true,
    });
  });

  it('setWalletSettings faz upsert parcial sem tocar os outros campos', async () => {
    await setWalletSettings(testDb, { asaasEnabled: true });
    await setWalletSettings(testDb, { ggpixEnabled: false });
    expect(await getWalletSettings(testDb)).toEqual({
      onlyupEnabled: true,
      ggpixEnabled: false,
      asaasEnabled: true,
      asaasClienteFixoEnabled: true,
    });
  });

  it('isWalletEnabled reflete o toggle', async () => {
    expect(await isWalletEnabled(testDb, 'asaas')).toBe(false);
    await setWalletSettings(testDb, { asaasEnabled: true });
    expect(await isWalletEnabled(testDb, 'asaas')).toBe(true);
  });

  it('assertWalletEnabled lança WALLET_DISABLED para carteira off', async () => {
    await expect(assertWalletEnabled(testDb, 'asaas')).rejects.toMatchObject({
      code: 'WALLET_DISABLED',
    });
    await setWalletSettings(testDb, { asaasEnabled: true });
    await expect(assertWalletEnabled(testDb, 'asaas')).resolves.toBeUndefined();
  });

  it('assertWalletEnabled passa para onlyup/ggpix por default', async () => {
    await expect(assertWalletEnabled(testDb, 'onlyup')).resolves.toBeUndefined();
    await expect(assertWalletEnabled(testDb, 'ggpix')).resolves.toBeUndefined();
  });
});

describe('chave pix temporária — toggle e rate-limit', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sem configuração salva, vem desativado por padrão', async () => {
    const { isTempPixKeyEnabled } = await import('@/services/platform-settings');
    expect(await isTempPixKeyEnabled(testDb)).toBe(false);
  });

  it('setTempPixKeyEnabled liga e desliga a flag', async () => {
    const { isTempPixKeyEnabled, setTempPixKeyEnabled } = await import('@/services/platform-settings');
    await setTempPixKeyEnabled(testDb, true);
    expect(await isTempPixKeyEnabled(testDb)).toBe(true);
    await setTempPixKeyEnabled(testDb, false);
    expect(await isTempPixKeyEnabled(testDb)).toBe(false);
  });

  it('assertTempPixKeyEnabled lança TEMP_PIX_KEY_DISABLED quando desligado', async () => {
    const { assertTempPixKeyEnabled, setTempPixKeyEnabled } = await import('@/services/platform-settings');
    await expect(assertTempPixKeyEnabled(testDb)).rejects.toMatchObject({ code: 'TEMP_PIX_KEY_DISABLED' });
    await setTempPixKeyEnabled(testDb, true);
    await expect(assertTempPixKeyEnabled(testDb)).resolves.toBeUndefined();
  });

  it('tryClaimTempPixKeyCreateSlot: primeira chamada sempre ganha (sem linha global ainda)', async () => {
    const { tryClaimTempPixKeyCreateSlot } = await import('@/services/platform-settings');
    expect(await tryClaimTempPixKeyCreateSlot(testDb, 65)).toBe(true);
  });

  it('tryClaimTempPixKeyCreateSlot: segunda chamada dentro do intervalo perde', async () => {
    const { tryClaimTempPixKeyCreateSlot } = await import('@/services/platform-settings');
    expect(await tryClaimTempPixKeyCreateSlot(testDb, 65)).toBe(true);
    expect(await tryClaimTempPixKeyCreateSlot(testDb, 65)).toBe(false);
  });

  it('tryClaimTempPixKeyCreateSlot: com intervalo 0 sempre ganha (regressão de teste, simula tempo passado)', async () => {
    const { tryClaimTempPixKeyCreateSlot } = await import('@/services/platform-settings');
    expect(await tryClaimTempPixKeyCreateSlot(testDb, 65)).toBe(true);
    expect(await tryClaimTempPixKeyCreateSlot(testDb, 0)).toBe(true);
  });
});

describe('efi sandbox — toggle (default LIGADO)', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sem linha global, sandbox vem LIGADO por padrão (true) — oposto da Asaas', async () => {
    const { isEfiSandboxEnabled } = await import('@/services/platform-settings');
    expect(await isEfiSandboxEnabled(testDb)).toBe(true);
  });

  it('setEfiSandboxEnabled desliga e religa a flag', async () => {
    const { isEfiSandboxEnabled, setEfiSandboxEnabled } = await import('@/services/platform-settings');
    await setEfiSandboxEnabled(testDb, false);
    expect(await isEfiSandboxEnabled(testDb)).toBe(false);
    await setEfiSandboxEnabled(testDb, true);
    expect(await isEfiSandboxEnabled(testDb)).toBe(true);
  });
});

describe('lovable settings', () => {
  beforeAll(async () => { await ensureMigrated(); });
  beforeEach(async () => { await truncateAll(); });

  it('sem linha global usa os defaults (20% e url vazia)', async () => {
    const { getLovableSettings } = await import('@/services/platform-settings');
    expect(await getLovableSettings(testDb)).toEqual({ feeBps: 2000, extensionUrl: '' });
  });

  it('grava e lê patch parcial sem zerar o outro campo', async () => {
    const { getLovableSettings, setLovableSettings } = await import('@/services/platform-settings');
    await setLovableSettings(testDb, { feeBps: 1500 });
    await setLovableSettings(testDb, { extensionUrl: 'https://x/ext.zip' });
    expect(await getLovableSettings(testDb)).toEqual({ feeBps: 1500, extensionUrl: 'https://x/ext.zip' });
  });

  it('recusa taxa fora de 0..10000', async () => {
    const { setLovableSettings } = await import('@/services/platform-settings');
    await expect(setLovableSettings(testDb, { feeBps: -1 })).rejects.toThrow();
    await expect(setLovableSettings(testDb, { feeBps: 10001 })).rejects.toThrow();
  });
});
