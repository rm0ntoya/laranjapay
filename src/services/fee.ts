import { eq, and } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { feeConfig, userFees } from '@/db/schema';
import { DEFAULT_FEE_CONFIG, type FeeConfig, type FeeSchedule } from '@/domain/fee/fee-config';
import { DomainError } from '@/lib/errors';
import type { WalletId } from '@/lib/payments/types';

export type AnyDb = DB | Parameters<Parameters<DB['transaction']>[0]>[0];

function validarSchedule(percentBps: number, fixedCents: number) {
  if (!Number.isInteger(percentBps) || percentBps < 0 || percentBps >= 10000)
    throw new DomainError('percentual inválido', 'INVALID_FEE');
  if (!Number.isInteger(fixedCents) || fixedCents < 0)
    throw new DomainError('taxa fixa inválida', 'INVALID_FEE');
}

function assertMargemPositiva(cfg: FeeConfig): void {
  if (cfg.supplierCashIn.percentBps > cfg.cashIn.percentBps || cfg.supplierCashIn.fixedCents > cfg.cashIn.fixedCents)
    throw new DomainError('custo do fornecedor não pode exceder a taxa cobrada (cash-in)', 'INVALID_FEE');
  if (cfg.supplierCashOut.percentBps > cfg.cashOut.percentBps || cfg.supplierCashOut.fixedCents > cfg.cashOut.fixedCents)
    throw new DomainError('custo do fornecedor não pode exceder a taxa cobrada (cash-out)', 'INVALID_FEE');
}

export async function getGlobalFeeConfig(db: AnyDb): Promise<FeeConfig> {
  const [r] = await db.select().from(feeConfig).where(eq(feeConfig.id, 'global'));
  if (!r) return DEFAULT_FEE_CONFIG;
  return {
    cashIn: { percentBps: r.cashInPercentBps, fixedCents: r.cashInFixedCents },
    cashOut: { percentBps: r.cashOutPercentBps, fixedCents: r.cashOutFixedCents },
    supplierCashIn: { percentBps: r.supplierCashInPercentBps, fixedCents: r.supplierCashInFixedCents },
    supplierCashOut: { percentBps: r.supplierCashOutPercentBps, fixedCents: r.supplierCashOutFixedCents },
  };
}

export async function setGlobalFeeConfig(db: AnyDb, config: FeeConfig): Promise<void> {
  assertMargemPositiva(config);
  validarSchedule(config.cashIn.percentBps, config.cashIn.fixedCents);
  validarSchedule(config.cashOut.percentBps, config.cashOut.fixedCents);
  validarSchedule(config.supplierCashIn.percentBps, config.supplierCashIn.fixedCents);
  validarSchedule(config.supplierCashOut.percentBps, config.supplierCashOut.fixedCents);
  const values = {
    id: 'global' as const,
    cashInPercentBps: config.cashIn.percentBps,
    cashInFixedCents: config.cashIn.fixedCents,
    cashOutPercentBps: config.cashOut.percentBps,
    cashOutFixedCents: config.cashOut.fixedCents,
    supplierCashInPercentBps: config.supplierCashIn.percentBps,
    supplierCashInFixedCents: config.supplierCashIn.fixedCents,
    supplierCashOutPercentBps: config.supplierCashOut.percentBps,
    supplierCashOutFixedCents: config.supplierCashOut.fixedCents,
    updatedAt: new Date(),
  };
  await db.insert(feeConfig).values(values).onConflictDoUpdate({ target: feeConfig.id, set: values });
}

export interface UserFeesPatch {
  cashInPercentBps?: number | null;
  cashInFixedCents?: number | null;
  cashOutPercentBps?: number | null;
  cashOutFixedCents?: number | null;
  supplierCashInPercentBps?: number | null;
  supplierCashInFixedCents?: number | null;
  supplierCashOutPercentBps?: number | null;
  supplierCashOutFixedCents?: number | null;
}

export async function getUserFees(db: AnyDb, userId: string, wallet: WalletId): Promise<UserFeesPatch | null> {
  const [r] = await db.select().from(userFees).where(and(eq(userFees.userId, userId), eq(userFees.wallet, wallet)));
  if (!r) return null;
  return {
    cashInPercentBps: r.cashInPercentBps,
    cashInFixedCents: r.cashInFixedCents,
    cashOutPercentBps: r.cashOutPercentBps,
    cashOutFixedCents: r.cashOutFixedCents,
    supplierCashInPercentBps: r.supplierCashInPercentBps,
    supplierCashInFixedCents: r.supplierCashInFixedCents,
    supplierCashOutPercentBps: r.supplierCashOutPercentBps,
    supplierCashOutFixedCents: r.supplierCashOutFixedCents,
  };
}

export async function setUserFees(db: AnyDb, userId: string, wallet: WalletId, patch: UserFeesPatch): Promise<void> {
  for (const [k, v] of Object.entries(patch)) {
    if (v != null && (!Number.isInteger(v) || v < 0 || (k.includes('Percent') && v >= 10000))) {
      throw new DomainError('valor de taxa inválido', 'INVALID_FEE');
    }
  }
  const values = { userId, wallet, ...patch, updatedAt: new Date() };
  await db
    .insert(userFees)
    .values(values)
    .onConflictDoUpdate({ target: [userFees.userId, userFees.wallet], set: { ...patch, updatedAt: new Date() } });
}

export async function clearUserFees(db: AnyDb, userId: string, wallet: WalletId): Promise<void> {
  await db.delete(userFees).where(and(eq(userFees.userId, userId), eq(userFees.wallet, wallet)));
}

export async function getWalletFeeConfig(db: AnyDb, wallet: WalletId): Promise<FeeConfig | null> {
  const [r] = await db.select().from(feeConfig).where(eq(feeConfig.id, wallet));
  if (!r) return null;
  return {
    cashIn: { percentBps: r.cashInPercentBps, fixedCents: r.cashInFixedCents },
    cashOut: { percentBps: r.cashOutPercentBps, fixedCents: r.cashOutFixedCents },
    supplierCashIn: { percentBps: r.supplierCashInPercentBps, fixedCents: r.supplierCashInFixedCents },
    supplierCashOut: { percentBps: r.supplierCashOutPercentBps, fixedCents: r.supplierCashOutFixedCents },
  };
}

export async function setWalletFeeConfig(db: AnyDb, wallet: WalletId, config: FeeConfig): Promise<void> {
  assertMargemPositiva(config);
  validarSchedule(config.cashIn.percentBps, config.cashIn.fixedCents);
  validarSchedule(config.cashOut.percentBps, config.cashOut.fixedCents);
  validarSchedule(config.supplierCashIn.percentBps, config.supplierCashIn.fixedCents);
  validarSchedule(config.supplierCashOut.percentBps, config.supplierCashOut.fixedCents);
  const values = {
    id: wallet as string,
    cashInPercentBps: config.cashIn.percentBps,
    cashInFixedCents: config.cashIn.fixedCents,
    cashOutPercentBps: config.cashOut.percentBps,
    cashOutFixedCents: config.cashOut.fixedCents,
    supplierCashInPercentBps: config.supplierCashIn.percentBps,
    supplierCashInFixedCents: config.supplierCashIn.fixedCents,
    supplierCashOutPercentBps: config.supplierCashOut.percentBps,
    supplierCashOutFixedCents: config.supplierCashOut.fixedCents,
    updatedAt: new Date(),
  };
  await db.insert(feeConfig).values(values).onConflictDoUpdate({ target: feeConfig.id, set: values });
}

export async function resolveFeeConfig(db: AnyDb, userId: string, wallet: WalletId = 'onlyup'): Promise<FeeConfig> {
  const globalBase = (await getWalletFeeConfig(db, wallet)) ?? await getGlobalFeeConfig(db);
  const ov = await getUserFees(db, userId, wallet);
  if (!ov) return globalBase;
  return {
    cashIn: {
      percentBps: ov.cashInPercentBps ?? globalBase.cashIn.percentBps,
      fixedCents: ov.cashInFixedCents ?? globalBase.cashIn.fixedCents,
    },
    cashOut: {
      percentBps: ov.cashOutPercentBps ?? globalBase.cashOut.percentBps,
      fixedCents: ov.cashOutFixedCents ?? globalBase.cashOut.fixedCents,
    },
    supplierCashIn: {
      percentBps: ov.supplierCashInPercentBps ?? globalBase.supplierCashIn.percentBps,
      fixedCents: ov.supplierCashInFixedCents ?? globalBase.supplierCashIn.fixedCents,
    },
    supplierCashOut: {
      percentBps: ov.supplierCashOutPercentBps ?? globalBase.supplierCashOut.percentBps,
      fixedCents: ov.supplierCashOutFixedCents ?? globalBase.supplierCashOut.fixedCents,
    },
  };
}

const TEMP_PIX_KEY_FEE_ID = 'temp_pix_key';
/** Schedule DEDICADO da chave Pix temporária da EFÍ — separado do 'temp_pix_key' da Asaas
 *  (sistemas paralelos, tarifas independentes configuráveis no admin). */
const EFI_PIX_KEY_FEE_ID = 'efi_temp_pix_key';

/** Schedule DEDICADO da chave Pix temporária — não é o cash-in da carteira Asaas normal
 *  (spec §21, decisão: repassar ao usuário com tarifa própria, configurável em Admin → Taxas).
 *  Sem linha configurada ainda, cai no default do produto (mesmo DEFAULT_FEE_CONFIG.cashIn
 *  usado por getGlobalFeeConfig) — nunca fica em 0/0 "por acidente" antes do admin mexer. */
export async function getTempPixKeyFeeSchedule(db: AnyDb): Promise<FeeSchedule> {
  const [r] = await db.select({
    percentBps: feeConfig.cashInPercentBps,
    fixedCents: feeConfig.cashInFixedCents,
  }).from(feeConfig).where(eq(feeConfig.id, TEMP_PIX_KEY_FEE_ID));
  return r ?? DEFAULT_FEE_CONFIG.cashIn;
}

/** cashOut/supplier* não fazem sentido pra esta feature (só recebimento, sem saque nem
 *  custo de fornecedor estimado — o custo real da Asaas vem direto de transaction.chargedFeeValue,
 *  não de um schedule) — gravados como 0 pra satisfazer as colunas NOT NULL de fee_config. */
export async function setTempPixKeyFeeSchedule(db: AnyDb, schedule: FeeSchedule): Promise<void> {
  validarSchedule(schedule.percentBps, schedule.fixedCents);
  const values = {
    id: TEMP_PIX_KEY_FEE_ID,
    cashInPercentBps: schedule.percentBps,
    cashInFixedCents: schedule.fixedCents,
    cashOutPercentBps: 0,
    cashOutFixedCents: 0,
    supplierCashInPercentBps: 0,
    supplierCashInFixedCents: 0,
    supplierCashOutPercentBps: 0,
    supplierCashOutFixedCents: 0,
    updatedAt: new Date(),
  };
  await db.insert(feeConfig).values(values).onConflictDoUpdate({ target: feeConfig.id, set: values });
}

/** Schedule da tarifa da PLATAFORMA repassada ao usuário nos recebimentos por chave Pix
 *  temporária da EFÍ (mesma mecânica de getTempPixKeyFeeSchedule, id próprio 'efi_temp_pix_key'
 *  — separado do da Asaas, sistemas paralelos). Sem linha configurada, cai no default do
 *  produto — nunca 0/0 por acidente. */
export async function getEfiPixKeyFeeSchedule(db: AnyDb): Promise<FeeSchedule> {
  const [r] = await db.select({
    percentBps: feeConfig.cashInPercentBps,
    fixedCents: feeConfig.cashInFixedCents,
  }).from(feeConfig).where(eq(feeConfig.id, EFI_PIX_KEY_FEE_ID));
  return r ?? DEFAULT_FEE_CONFIG.cashIn;
}

export async function setEfiPixKeyFeeSchedule(db: AnyDb, schedule: FeeSchedule): Promise<void> {
  validarSchedule(schedule.percentBps, schedule.fixedCents);
  const values = {
    id: EFI_PIX_KEY_FEE_ID,
    cashInPercentBps: schedule.percentBps,
    cashInFixedCents: schedule.fixedCents,
    cashOutPercentBps: 0,
    cashOutFixedCents: 0,
    supplierCashInPercentBps: 0,
    supplierCashInFixedCents: 0,
    supplierCashOutPercentBps: 0,
    supplierCashOutFixedCents: 0,
    updatedAt: new Date(),
  };
  await db.insert(feeConfig).values(values).onConflictDoUpdate({ target: feeConfig.id, set: values });
}
