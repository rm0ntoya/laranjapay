import { registerExecutor, type NodeExecutor } from "./index";
import { resolveVariables } from "@/domain/flow/variables";

interface Cfg {
  text: string;
  buttons?: { label: string; value: string }[];
}

export const sendMessageExecutor: NodeExecutor = {
  type: "send_message",
  async execute(ctx, config) {
    const c = config as unknown as Cfg;
    await ctx.tg.sendMessage({
      chatId: ctx.chatId,
      text: resolveVariables(c.text, ctx.variables),
      buttons: c.buttons,
    });
    return { kind: "advance", handle: "next" };
  },
};
registerExecutor(sendMessageExecutor);
