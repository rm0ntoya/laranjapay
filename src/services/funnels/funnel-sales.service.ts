// src/services/funnels/funnel-sales.service.ts
import { and, eq, ne } from "drizzle-orm";
import type { DB } from "@/db/client";
import type { PixProvider } from "@/lib/payments/types";
import { funnelSales, type FunnelSale } from "@/db/schema";
import type { SaleItem } from "@/domain/funnel/config-types";
import { computeCart } from "@/domain/funnel/cart";
import { MIN_PIX_CENTS } from "@/domain/fee/fee-engine";
import { DomainError, NotFoundError } from "@/lib/errors";

export async function criarCarrinho(
  db: DB,
  input: {
    userId: string;
    funnelId: string;
    botId: string;
    contactId: string;
    source: FunnelSale["source"];
    planId?: string | null;
    packId?: string | null;
    items: SaleItem[];
    discountCents?: number;
  },
): Promise<FunnelSale> {
  const { subtotalCents, discountCents, totalCents } = computeCart(input.items, {
    discountCents: input.discountCents,
  });
  const [sale] = await db
    .insert(funnelSales)
    .values({
      userId: input.userId,
      funnelId: input.funnelId,
      botId: input.botId,
      contactId: input.contactId,
      source: input.source,
      planId: input.planId ?? null,
      packId: input.packId ?? null,
      itemsJson: input.items,
      subtotalCents,
      discountCents,
      totalCents,
      status: "cart",
    })
    .returning();
  return sale;
}

export async function gerarPix(db: DB, pix: PixProvider, saleId: string): Promise<FunnelSale> {
  const [sale] = await db.select().from(funnelSales).where(eq(funnelSales.id, saleId));
  if (!sale) throw new NotFoundError("venda não encontrada");
  if (sale.totalCents < MIN_PIX_CENTS)
    throw new DomainError(
      `valor mínimo é R$ ${(MIN_PIX_CENTS / 100).toFixed(2).replace(".", ",")}`,
      "AMOUNT_BELOW_MIN",
    );
  const { criarCobranca } = await import("@/services/cobranca");
  const cob = await criarCobranca(db, pix, {
    userId: sale.userId,
    valorCents: sale.totalCents,
    descricao: `Funil ${sale.funnelId}`,
    postbackUrl: "",
  });
  const [updated] = await db
    .update(funnelSales)
    .set({
      provider: "ggpix",
      providerChargeId: cob.id,
      pixCopyPaste: cob.qrCode,
      expiresAt: cob.expiresAt,
      status: "pix_created",
      updatedAt: new Date(),
    })
    .where(eq(funnelSales.id, saleId))
    .returning();
  return updated;
}

/** Idempotente: marca a venda paga quando o webhook GGPix confirma a cobrança. */
export async function marcarPago(db: DB, cobrancaId: string): Promise<{ sale: FunnelSale } | null> {
  const [sale] = await db
    .select()
    .from(funnelSales)
    .where(eq(funnelSales.providerChargeId, cobrancaId));
  if (!sale) return null;
  // Claim atômico (CAS): só UM caller transiciona status != 'paid' -> 'paid'. Idempotente sob
  // webhooks duplicados/retries — mesmo padrão de `fulfillPaidSale`. Se já estava pago, retorna o atual.
  const [updated] = await db
    .update(funnelSales)
    .set({ status: "paid", paidAt: new Date(), updatedAt: new Date() })
    .where(and(eq(funnelSales.id, sale.id), ne(funnelSales.status, "paid")))
    .returning();
  return { sale: updated ?? sale };
}

export async function marcarExpirado(db: DB, saleId: string): Promise<void> {
  await db
    .update(funnelSales)
    .set({ status: "expired", updatedAt: new Date() })
    .where(eq(funnelSales.id, saleId));
}
