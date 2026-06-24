import { registerExecutor, type NodeExecutor } from "./index";
import { flowJobs } from "@/db/schema";

interface Cfg {
  timeoutMinutes: number;
}

export const waitPaymentExecutor: NodeExecutor = {
  type: "wait_payment",
  async execute(ctx, config) {
    const status = (ctx.variables.payment as { status?: string } | undefined)?.status;
    if (status === "paid") return { kind: "advance", handle: "paid" };
    if (status === "expired") return { kind: "advance", handle: "expired" };
    const c = config as unknown as Cfg;
    const until = new Date(Date.now() + c.timeoutMinutes * 60_000);
    await ctx.db
      .insert(flowJobs)
      .values({ executionId: ctx.executionId, kind: "timeout", runAt: until });
    return { kind: "wait", waitingFor: "payment", until };
  },
};
registerExecutor(waitPaymentExecutor);
