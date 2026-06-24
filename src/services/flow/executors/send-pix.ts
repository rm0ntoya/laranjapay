import { registerExecutor, type NodeExecutor } from "./index";
import { resolveVariables } from "@/domain/flow/variables";

interface Cfg {
  caption?: string;
  paidButtonLabel?: string;
}

export const sendPixExecutor: NodeExecutor = {
  type: "send_pix",
  async execute(ctx, config) {
    const c = config as unknown as Cfg;
    const payment = ctx.variables.payment as { pix_copy_paste?: string } | undefined;
    const intro = c.caption ? resolveVariables(c.caption, ctx.variables) + "\n\n" : "";
    const text = `${intro}PIX copia e cola:\n${payment?.pix_copy_paste ?? ""}`;
    await ctx.tg.sendMessage({
      chatId: ctx.chatId,
      text,
      buttons: [{ label: c.paidButtonLabel ?? "Já paguei", value: "paid_check" }],
    });
    return { kind: "advance", handle: "next" };
  },
};
registerExecutor(sendPixExecutor);
