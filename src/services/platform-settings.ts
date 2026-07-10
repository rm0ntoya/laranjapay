import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { platformSettings } from '@/db/schema';
import { DomainError } from '@/lib/errors';

/** Sem linha 'global' ainda = comportamento padrão (KYC desligado). */
export async function isKycEnabled(db: DB): Promise<boolean> {
  const [r] = await db.select({ kycEnabled: platformSettings.kycEnabled }).from(platformSettings).where(eq(platformSettings.id, 'global'));
  return r?.kycEnabled ?? false;
}

export async function setKycEnabled(db: DB, enabled: boolean): Promise<void> {
  const values = { id: 'global' as const, kycEnabled: enabled, updatedAt: new Date() };
  await db.insert(platformSettings).values(values).onConflictDoUpdate({ target: platformSettings.id, set: values });
}

export interface WalletSettings {
  onlyupEnabled: boolean;
  ggpixEnabled: boolean;
  asaasEnabled: boolean;
  asaasClienteFixoEnabled: boolean;
}

const WALLET_DEFAULTS: WalletSettings = {
  onlyupEnabled: true,
  ggpixEnabled: true,
  asaasEnabled: false,
  asaasClienteFixoEnabled: true,
};

/** Sem linha 'global' ainda = defaults (onlyup/ggpix ligadas, asaas desligada). */
export async function getWalletSettings(db: DB): Promise<WalletSettings> {
  const [r] = await db
    .select({
      onlyupEnabled: platformSettings.walletOnlyupEnabled,
      ggpixEnabled: platformSettings.walletGgpixEnabled,
      asaasEnabled: platformSettings.walletAsaasEnabled,
      asaasClienteFixoEnabled: platformSettings.asaasClienteFixoEnabled,
    })
    .from(platformSettings)
    .where(eq(platformSettings.id, 'global'));
  return r ?? WALLET_DEFAULTS;
}

export async function setWalletSettings(db: DB, patch: Partial<WalletSettings>): Promise<void> {
  const current = await getWalletSettings(db);
  const next = { ...current, ...patch };
  const values = {
    id: 'global' as const,
    walletOnlyupEnabled: next.onlyupEnabled,
    walletGgpixEnabled: next.ggpixEnabled,
    walletAsaasEnabled: next.asaasEnabled,
    asaasClienteFixoEnabled: next.asaasClienteFixoEnabled,
    updatedAt: new Date(),
  };
  await db.insert(platformSettings).values(values).onConflictDoUpdate({ target: platformSettings.id, set: values });
}

export async function isWalletEnabled(db: DB, wallet: 'onlyup' | 'ggpix' | 'asaas'): Promise<boolean> {
  const s = await getWalletSettings(db);
  if (wallet === 'onlyup') return s.onlyupEnabled;
  if (wallet === 'ggpix') return s.ggpixEnabled;
  return s.asaasEnabled;
}

/** Choke point do toggle: chamado por TODO caminho que cria cobrança/saque novo. */
export async function assertWalletEnabled(db: DB, wallet: 'onlyup' | 'ggpix' | 'asaas'): Promise<void> {
  if (!(await isWalletEnabled(db, wallet))) {
    throw new DomainError('Esta carteira está temporariamente indisponível.', 'WALLET_DISABLED');
  }
}
