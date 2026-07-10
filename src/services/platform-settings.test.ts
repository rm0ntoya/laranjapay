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
