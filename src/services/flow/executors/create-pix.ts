import { and, eq } from "drizzle-orm";
import { registerExecutor, type NodeExecutor } from "./index";
import { cobrancas, products } from "@/db/schema";

interface Cfg {
  productId: string;
  amountCents?: number;
  expiresInMinutes: number;
}

/** Formata centavos como BRL sem símbolo: 4990 -> "49,90". */
function formatCents(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export const createPixExecutor: NodeExecutor = {
  type: "create_pix_payment",
  async execute(ctx, config) {
    const c = config as unknown as Cfg;
    const [prod] = await ctx.db
      .select()
      .from(products)
      .where(and(eq(products.id, c.productId), eq(products.userId, ctx.userId)));
    const valorCents = c.amountCents ?? 0;
    if (!prod || valorCents <= 0) {
      // sem produto/valor válido não dá pra cobrar — encerra com erro de fluxo
      return { kind: "end" };
    }
    const { pix } = await import("@/lib/payments/instance");
    const { criarCobranca } = await import("@/services/cobranca");
    const cob = await criarCobranca(ctx.db, pix, {
      userId: ctx.userId,
      valorCents,
      descricao: prod.name,
      postbackUrl: "",
    });
    await ctx.db
      .update(cobrancas)
      .set({ flowExecutionId: ctx.executionId })
      .where(eq(cobrancas.id, cob.id));
    ctx.variables.payment = {
      id: cob.id,
      amount_cents: valorCents,
      amount_formatted: formatCents(valorCents),
      pix_copy_paste: cob.qrCode,
      status: "pending",
      expires_at: cob.expiresAt.toISOString(),
    };
    ctx.variables.product = {
      id: prod.id,
      name: prod.name,
      price_formatted: formatCents(valorCents),
    };
    return { kind: "advance", handle: "success" };
  },
};
registerExecutor(createPixExecutor);
