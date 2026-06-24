import { registerExecutor, type NodeExecutor } from "./index";

export const conditionButtonExecutor: NodeExecutor = {
  type: "condition_button",
  async execute(ctx) {
    const data = ctx.inbound?.callbackData;
    if (data) return { kind: "advance", handle: `button_${data}` };
    return { kind: "wait", waitingFor: "button", until: null };
  },
};
registerExecutor(conditionButtonExecutor);
