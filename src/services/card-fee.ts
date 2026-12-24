import { eq, and, lte, gte } from 'drizzle-orm';
import type { AnyDb } from '@/services/ledger';
import type { FeeSchedule } from '@/domain/fee/fee-config';
import { cardSettings, cardFeeTiers, type CardFeeTierRow } from '@/db/schema';
import { DomainError } from '@/lib/errors';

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
  holdDays: number;
  minAmountCents: number;
}

/** Margem única: soma no percentual (cost+margin) e multiplica o fixo
 *  (cost*(1+margin)) — um só número de margem cobre as duas partes. */
export async function setCardFeeConfig(db: AnyDb, args: SetCardFeeArgs): Promise<void> {
  for (const t of args.tiers) {
    await db.update(cardFeeTiers).set({
      costPercentBps: t.costPercentBps,
      costFixedCents: t.costFixedCents,
      chargedPercentBps: t.costPercentBps + args.marginPercentBps,
      chargedFixedCents: Math.round(t.costFixedCents * (1 + args.marginPercentBps / 10000)),
      updatedAt: new Date(),
    }).where(eq(cardFeeTiers.id, t.id));
  }
  await db.insert(cardSettings)
    .values({
      id: 'global',
      marginPercentBps: args.marginPercentBps,
      marginFixedCents: 0,
      holdDays: args.holdDays,
      minAmountCents: args.minAmountCents,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: cardSettings.id,
      set: {
        marginPercentBps: args.marginPercentBps,
        marginFixedCents: 0,
        holdDays: args.holdDays,
        minAmountCents: args.minAmountCents,
        updatedAt: new Date(),
      },
    });
}

/** Faixa cujo [min,max] contém installmentCount; fallback à faixa à vista (nunca deixa a
 *  cobrança sem taxa). charged = cobrado do vendedor; cost = nosso custo (custoGateway).
 *
 *  Se nem a faixa à vista existir, ERRA alto em vez de estourar um `TypeError` opaco lá na
 *  frente — e jamais chuta uma taxa padrão: `card_fee_tiers` vazia significa configuração
 *  ausente (seed da migration 0076 não aplicado, ou linhas removidas), e cobrar um valor
 *  inventado seria pior que recusar. Esse caminho é quente e público: `previewCardInstallments`
 *  roda em todo `/pay/:slug` com cartão habilitado. */
export async function resolveCardFee(db: AnyDb, installmentCount: number): Promise<{ charged: FeeSchedule; cost: FeeSchedule }> {
  const [tier] = await db.select().from(cardFeeTiers).where(and(
    lte(cardFeeTiers.minInstallments, installmentCount),
    gte(cardFeeTiers.maxInstallments, installmentCount),
  ));
  const chosen = tier ?? (await db.select().from(cardFeeTiers).where(eq(cardFeeTiers.id, 'a_vista')))[0];
  if (!chosen) {
    throw new DomainError(
      'taxas de cartão não configuradas — rode a migration 0076 ou configure em /admin/taxas-cartao',
      'CARD_FEE_NOT_CONFIGURED',
    );
  }
  return {
    charged: { percentBps: chosen.chargedPercentBps, fixedCents: chosen.chargedFixedCents },
    cost: { percentBps: chosen.costPercentBps, fixedCents: chosen.costFixedCents },
  };
}
