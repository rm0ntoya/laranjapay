import { registerExecutor, type NodeExecutor } from "./index";
import { resolveVariables } from "@/domain/flow/variables";

interface Cfg {
  deliveryType: "fixed_link" | "message";
  link?: string;
  message?: string;
}

export const deliverAccessExecutor: NodeExecutor = {
  type: "deliver_access",
  async execute(ctx, config) {
    const c = config as unknown as Cfg;
    const text =
      c.deliveryType === "fixed_link"
        ? `Acesso liberado! Entre aqui:\n${c.link ?? ""}`
        : resolveVariables(c.message ?? "", ctx.variables);
    await ctx.tg.sendMessage({ chatId: ctx.chatId, text });
    return { kind: "end" };
  },
};
registerExecutor(deliverAccessExecutor);
