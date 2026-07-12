import { eq, and, lte, gte } from 'drizzle-orm';
import type { AnyDb } from '@/services/ledger';
import type { FeeSchedule } from '@/domain/fee/fee-config';
import { cardSettings, cardFeeTiers, type CardFeeTierRow } from '@/db/schema';

const DEFAULT_SETTINGS = { marginPercentBps: 0, marginFixedCents: 0, holdDays: 2, minAmountCents: 500 };

export async function getCardSettings(db: AnyDb) {
  const [r] = await db.select().from(cardSettings).where(eq(cardSettings.id, 'global'));
  if (!r) return DEFAULT_SETTINGS;
  return {
    marginPercentBps: r.marginPercentBps,
    marginFixedCents: r.marginFixedCents,
    holdDays: r.holdDays,
    minAmountCents: r.minAmountCents,
  };
}

export async function getCardFeeTiers(db: AnyDb): Promise<CardFeeTierRow[]> {
  return db.select().from(cardFeeTiers).orderBy(cardFeeTiers.minInstallments);
}

export interface SetCardFeeArgs {
  tiers: { id: string; costPercentBps: number; costFixedCents: number }[];
  marginPercentBps: number;
  marginFixedCents: number;
  holdDays: number;
  minAmountCents: number;
}

export async function setCardFeeConfig(db: AnyDb, args: SetCardFeeArgs): Promise<void> {
  for (const t of args.tiers) {
    await db.update(cardFeeTiers).set({
      costPercentBps: t.costPercentBps,
      costFixedCents: t.costFixedCents,
      chargedPercentBps: t.costPercentBps + args.marginPercentBps,
      chargedFixedCents: t.costFixedCents + args.marginFixedCents,
      updatedAt: new Date(),
    }).where(eq(cardFeeTiers.id, t.id));
  }
  await db.insert(cardSettings)
    .values({
      id: 'global',
      marginPercentBps: args.marginPercentBps,
      marginFixedCents: args.marginFixedCents,
      holdDays: args.holdDays,
      minAmountCents: args.minAmountCents,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: cardSettings.id,
      set: {
        marginPercentBps: args.marginPercentBps,
        marginFixedCents: args.marginFixedCents,
        holdDays: args.holdDays,
        minAmountCents: args.minAmountCents,
        updatedAt: new Date(),
      },
    });
}

/** Faixa cujo [min,max] contém installmentCount; fallback à faixa à vista (nunca deixa a
 *  cobrança sem taxa). charged = cobrado do vendedor; cost = nosso custo (custoGateway). */
export async function resolveCardFee(db: AnyDb, installmentCount: number): Promise<{ charged: FeeSchedule; cost: FeeSchedule }> {
  const [tier] = await db.select().from(cardFeeTiers).where(and(
    lte(cardFeeTiers.minInstallments, installmentCount),
    gte(cardFeeTiers.maxInstallments, installmentCount),
  ));
  const chosen = tier ?? (await db.select().from(cardFeeTiers).where(eq(cardFeeTiers.id, 'a_vista')))[0];
  return {
    charged: { percentBps: chosen.chargedPercentBps, fixedCents: chosen.chargedFixedCents },
    cost: { percentBps: chosen.costPercentBps, fixedCents: chosen.costFixedCents },
  };
}
