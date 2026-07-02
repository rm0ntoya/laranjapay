import { eq } from 'drizzle-orm';
import type { DB } from '@/db/client';
import { whatsappFeeConfig, type WhatsappFeeConfig } from '@/db/schema';

const DEFAULT_CONFIG_VALUES = {
  id: 'global' as const,
  platformNumberPercentBps: 0,
  platformNumberFixedCents: 0,
  ownNumberPercentBps: 0,
  ownNumberFixedCents: 0,
  updatedAt: new Date(0),
};

/** Lê a config global (linha única `id='global'`) de fee adicional do WhatsApp.
 *  Se não houver linha salva ainda, retorna defaults zerados (sem gravar nada). */
export async function getWhatsappFeeConfig(db: DB): Promise<WhatsappFeeConfig> {
  const [r] = await db.select().from(whatsappFeeConfig).where(eq(whatsappFeeConfig.id, 'global'));
  if (!r) return DEFAULT_CONFIG_VALUES;
  return r;
}

export async function setWhatsappFeeConfig(
  db: DB,
  cfg: {
    platformNumberPercentBps: number;
    platformNumberFixedCents: number;
    ownNumberPercentBps: number;
    ownNumberFixedCents: number;
  },
): Promise<void> {
  const values = {
    id: 'global' as const,
    platformNumberPercentBps: cfg.platformNumberPercentBps,
    platformNumberFixedCents: cfg.platformNumberFixedCents,
    ownNumberPercentBps: cfg.ownNumberPercentBps,
    ownNumberFixedCents: cfg.ownNumberFixedCents,
    updatedAt: new Date(),
  };
  await db.insert(whatsappFeeConfig).values(values).onConflictDoUpdate({ target: whatsappFeeConfig.id, set: values });
}

/** Calcula o fee ADICIONAL (em cents) cobrado por cima do fee normal de cash-in,
 *  aplicado quando a cobrança foi enviada por WhatsApp. Usa o par platform_* ou
 *  own_* conforme a origem do número (`ownNumber`). Percentual arredondado pra baixo. */
export function aplicarFeeWhatsapp(baseCents: number, cfg: WhatsappFeeConfig, ownNumber: boolean): number {
  const percentBps = ownNumber ? cfg.ownNumberPercentBps : cfg.platformNumberPercentBps;
  const fixedCents = ownNumber ? cfg.ownNumberFixedCents : cfg.platformNumberFixedCents;
  return Math.floor((percentBps * baseCents) / 10000) + fixedCents;
}
