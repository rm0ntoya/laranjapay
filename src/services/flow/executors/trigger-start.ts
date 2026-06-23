import { registerExecutor, type NodeExecutor } from './index';

export const triggerStartExecutor: NodeExecutor = {
  type: 'trigger_start',
  async execute(ctx, config) {
    if ((config as { captureStartParameter?: boolean }).captureStartParameter) {
      const tg = ctx.variables.telegram as Record<string, unknown> | undefined;
      const lead = (ctx.variables.lead as Record<string, unknown>) ?? {};
      lead.origin = tg?.start_parameter ?? null;
      ctx.variables.lead = lead;
    }
    return { kind: 'advance', handle: 'next' };
  },
};
registerExecutor(triggerStartExecutor);
