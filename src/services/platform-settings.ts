import { eq, sql } from 'drizzle-orm';
import type { DB, Tx } from '@/db/client';
import { platformSettings } from '@/db/schema';
import { DomainError } from '@/lib/errors';
import type { WalletId } from '@/lib/payments/types';

/** Sem linha 'global' ainda = comportamento padrão (KYC desligado). */
export async function isKycEnabled(db: DB): Promise<boolean> {
  const [r] = await db.select({ kycEnabled: platformSettings.kycEnabled }).from(platformSettings).where(eq(platformSettings.id, 'global'));
  return r?.kycEnabled ?? false;
}

export async function setKycEnabled(db: DB, enabled: boolean): Promise<void> {
  const values = { id: 'global' as const, kycEnabled: enabled, updatedAt: new Date() };
  await db.insert(platformSettings).values(values).onConflictDoUpdate({ target: platformSettings.id, set: values });
}

/** Sem linha 'global' ainda = manutenção desligada por padrão. */
export async function isMaintenanceMode(db: DB): Promise<boolean> {
  const [r] = await db.select({ v: platformSettings.maintenanceMode }).from(platformSettings).where(eq(platformSettings.id, 'global'));
  return r?.v ?? false;
}

export async function setMaintenanceMode(db: DB, enabled: boolean): Promise<void> {
  const values = { id: 'global' as const, maintenanceMode: enabled, updatedAt: new Date() };
  await db.insert(platformSettings).values(values)
    .onConflictDoUpdate({ target: platformSettings.id, set: { maintenanceMode: enabled, updatedAt: new Date() } });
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

export async function isWalletEnabled(db: DB, wallet: WalletId): Promise<boolean> {
  const s = await getWalletSettings(db);
  if (wallet === 'onlyup') return s.onlyupEnabled;
  if (wallet === 'ggpix') return s.ggpixEnabled;
  if (wallet === 'asaas') return s.asaasEnabled;
  // Efí é chave Pix temporária: NÃO gera cobrança direta, então nunca é uma carteira
  // "habilitada" pra cash-in por cobrança. Cash-in real da Efí entra só pelo webhook.
  return false;
}

/** Choke point do toggle: chamado só pelos caminhos de cash-IN (cobrança/depósito novo).
 *  Cash-out (enviar/sacar/cashout v2) nunca chama isto — desativar carteira bloqueia
 *  dinheiro novo entrando, não saldo que já está lá; debitCashOut (ledger.ts) segue
 *  garantindo que não dá pra sacar mais do que a carteira específica tem. */
export async function assertWalletEnabled(db: DB, wallet: WalletId): Promise<void> {
  if (!(await isWalletEnabled(db, wallet))) {
    throw new DomainError('Esta carteira está temporariamente indisponível.', 'WALLET_DISABLED');
  }
}

/** Sem linha 'global' ainda = desativado por padrão. */
export async function isTempPixKeyEnabled(db: DB): Promise<boolean> {
  const [r] = await db.select({ v: platformSettings.tempPixKeyEnabled }).from(platformSettings).where(eq(platformSettings.id, 'global'));
  return r?.v ?? false;
}

export async function setTempPixKeyEnabled(db: DB, enabled: boolean): Promise<void> {
  const values = { id: 'global' as const, tempPixKeyEnabled: enabled, updatedAt: new Date() };
  await db.insert(platformSettings).values(values)
    .onConflictDoUpdate({ target: platformSettings.id, set: { tempPixKeyEnabled: enabled, updatedAt: new Date() } });
}

export async function assertTempPixKeyEnabled(db: DB): Promise<void> {
  if (!(await isTempPixKeyEnabled(db))) {
    throw new DomainError('A chave Pix temporária está temporariamente indisponível.', 'TEMP_PIX_KEY_DISABLED');
  }
}

/** Sem linha 'global' ainda = sandbox desligado (usa credenciais de produção) por padrão. */
export async function isAsaasSandboxEnabled(db: DB): Promise<boolean> {
  const [r] = await db.select({ v: platformSettings.asaasSandboxEnabled }).from(platformSettings).where(eq(platformSettings.id, 'global'));
  return r?.v ?? false;
}

export async function setAsaasSandboxEnabled(db: DB, enabled: boolean): Promise<void> {
  const values = { id: 'global' as const, asaasSandboxEnabled: enabled, updatedAt: new Date() };
  await db.insert(platformSettings).values(values)
    .onConflictDoUpdate({ target: platformSettings.id, set: { asaasSandboxEnabled: enabled, updatedAt: new Date() } });
  // import dinâmico: instance.ts importa este módulo (evita ciclo estático)
  const { invalidateAsaasClients } = await import('@/lib/payments/instance');
  invalidateAsaasClients();
}

/** Sem linha 'global' ainda = sandbox LIGADO por padrão (true) — decisão de segurança do
 *  sistema Efí (ver comentário na coluna efi_sandbox_enabled). Diferente da Asaas, cujo
 *  default é false. */
export async function isEfiSandboxEnabled(db: DB): Promise<boolean> {
  const [r] = await db.select({ v: platformSettings.efiSandboxEnabled }).from(platformSettings).where(eq(platformSettings.id, 'global'));
  return r?.v ?? true;
}

export async function setEfiSandboxEnabled(db: DB, enabled: boolean): Promise<void> {
  const values = { id: 'global' as const, efiSandboxEnabled: enabled, updatedAt: new Date() };
  await db.insert(platformSettings).values(values)
    .onConflictDoUpdate({ target: platformSettings.id, set: { efiSandboxEnabled: enabled, updatedAt: new Date() } });
  // Zera o client Efí cacheado — sem isso a troca de ambiente só valeria após o TTL de 60s.
  const { invalidateEfiClients } = await import('@/lib/payments/instance');
  invalidateEfiClients();
}

/** CAS atômico: só "ganha" o slot de criação se a última tentativa foi há mais de
 *  `intervalSeconds`, ou nunca houve tentativa. Sem lock distribuído no repo — este
 *  UPDATE condicional (via ON CONFLICT ... WHERE) é o substituto, mesmo espírito do
 *  UPDATE condicional de `debitCashOut` em ledger.ts. */
export async function tryClaimTempPixKeyCreateSlot(db: DB, intervalSeconds: number): Promise<boolean> {
  const rows = await db.execute(sql`
    INSERT INTO platform_settings (id, temp_pix_key_last_create_attempt_at, updated_at)
    VALUES ('global', now(), now())
    ON CONFLICT (id) DO UPDATE
      SET temp_pix_key_last_create_attempt_at = now(), updated_at = now()
      WHERE platform_settings.temp_pix_key_last_create_attempt_at IS NULL
         OR platform_settings.temp_pix_key_last_create_attempt_at <= now() - (${intervalSeconds} || ' seconds')::interval
    RETURNING id
  `) as unknown as Array<{ id: string }>;
  return rows.length > 0;
}

/** Sem linha 'global' ainda = desativado por padrão. Espelha isTempPixKeyEnabled — toggle
 *  admin da chave Pix temporária via Efí (Task C), sistema paralelo/independente do Asaas. */
export async function isEfiPixKeyEnabled(db: DB): Promise<boolean> {
  const [r] = await db.select({ v: platformSettings.efiPixKeyEnabled }).from(platformSettings).where(eq(platformSettings.id, 'global'));
  return r?.v ?? false;
}

export async function setEfiPixKeyEnabled(db: DB, enabled: boolean): Promise<void> {
  const values = { id: 'global' as const, efiPixKeyEnabled: enabled, updatedAt: new Date() };
  await db.insert(platformSettings).values(values)
    .onConflictDoUpdate({ target: platformSettings.id, set: { efiPixKeyEnabled: enabled, updatedAt: new Date() } });
}

export async function assertEfiPixKeyEnabled(db: DB): Promise<void> {
  if (!(await isEfiPixKeyEnabled(db))) {
    throw new DomainError('A chave Pix temporária via Efí está temporariamente indisponível.', 'EFI_PIX_KEY_DISABLED');
  }
}

/** CAS atômico pro rate-limit entre criações de EVP na Efí — espelha
 *  tryClaimTempPixKeyCreateSlot, coluna dedicada (efi_pix_key_last_create_attempt_at)
 *  pra nunca cruzar rate-limit com o sistema Asaas. */
export async function tryClaimEfiPixKeyCreateSlot(db: DB, intervalSeconds: number): Promise<boolean> {
  const rows = await db.execute(sql`
    INSERT INTO platform_settings (id, efi_pix_key_last_create_attempt_at, updated_at)
    VALUES ('global', now(), now())
    ON CONFLICT (id) DO UPDATE
      SET efi_pix_key_last_create_attempt_at = now(), updated_at = now()
      WHERE platform_settings.efi_pix_key_last_create_attempt_at IS NULL
         OR platform_settings.efi_pix_key_last_create_attempt_at <= now() - (${intervalSeconds} || ' seconds')::interval
    RETURNING id
  `) as unknown as Array<{ id: string }>;
  return rows.length > 0;
}

export interface LovableSettings {
  /** percentual retido pela plataforma na venda de acesso Lovable, em basis points. */
  feeBps: number;
  /** URL de download da extensão. Vazia = botão desabilitado no painel. */
  extensionUrl: string;
}

const LOVABLE_DEFAULTS: LovableSettings = { feeBps: 2000, extensionUrl: '' };

/** Sem linha 'global' ainda = 20% e sem URL de extensão. */
export async function getLovableSettings(db: DB | Tx): Promise<LovableSettings> {
  const [r] = await db
    .select({ feeBps: platformSettings.lovableFeeBps, extensionUrl: platformSettings.lovableExtensionUrl })
    .from(platformSettings)
    .where(eq(platformSettings.id, 'global'));
  return r ?? LOVABLE_DEFAULTS;
}

export async function setLovableSettings(db: DB, patch: Partial<LovableSettings>): Promise<void> {
  if (patch.feeBps !== undefined) {
    if (!Number.isInteger(patch.feeBps) || patch.feeBps < 0 || patch.feeBps > 10000) {
      throw new DomainError('taxa da plataforma inválida (0 a 10000 bps)', 'INVALID_LOVABLE_FEE');
    }
  }
  if (patch.extensionUrl !== undefined && patch.extensionUrl !== '' && !/^https:\/\//.test(patch.extensionUrl)) {
    throw new DomainError('URL da extensão precisa começar com https://', 'INVALID_EXTENSION_URL');
  }
  const current = await getLovableSettings(db);
  const next = { ...current, ...patch };
  const values = {
    id: 'global' as const,
    lovableFeeBps: next.feeBps,
    lovableExtensionUrl: next.extensionUrl,
    updatedAt: new Date(),
  };
  await db.insert(platformSettings).values(values)
    .onConflictDoUpdate({ target: platformSettings.id, set: values });
}
