import { describe, it, expect } from 'vitest';
import { createMockTelegram } from '@/lib/telegram/mock';
import { walkFrom } from './engine';
import type { ExecutionContext } from './executors';
import type { FlowGraph } from '@/domain/flow/node-schema';
import '@/services/flow/executors/trigger-start';
import '@/services/flow/executors/send-message';
import '@/services/flow/executors/condition-button';

function makeCtx(tg = createMockTelegram()): ExecutionContext {
  return { db: {} as never, tg, botId: 'b', userId: 'u', flowId: 'f', executionId: 'e', contactId: 'c', chatId: '1', variables: {} };
}
const graph: FlowGraph = {
  nodes: [
    { id: 's', type: 'trigger_start', name: 'start', position: { x: 0, y: 0 }, config: {} },
    { id: 'm', type: 'send_message', name: 'm', position: { x: 1, y: 0 }, config: { text: 'oi', buttons: [{ label: 'Comprar', value: 'buy' }] } },
    { id: 'cond', type: 'condition_button', name: 'cond', position: { x: 2, y: 0 }, config: {} },
    { id: 'm2', type: 'send_message', name: 'm2', position: { x: 3, y: 0 }, config: { text: 'comprou!' } },
  ],
  edges: [
    { id: 'e1', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'm', targetHandle: 'input' },
    { id: 'e2', sourceNodeId: 'm', sourceHandle: 'next', targetNodeId: 'cond', targetHandle: 'input' },
    { id: 'e3', sourceNodeId: 'cond', sourceHandle: 'button_buy', targetNodeId: 'm2', targetHandle: 'input' },
  ],
};

describe('walkFrom', () => {
  it('envia msg e para esperando no condition_button', async () => {
    const tg = createMockTelegram();
    const patches: unknown[] = [];
    await walkFrom(makeCtx(tg), graph, 's', { persist: async (_id, p) => { patches.push(p); }, log: async () => {} });
    expect(tg.sent[0].text).toBe('oi');
    expect(patches.at(-1)).toMatchObject({ status: 'waiting', waitingFor: 'button', currentNodeId: 'cond' });
  });
  it('retomando no condition_button com callback avança e completa', async () => {
    const tg = createMockTelegram();
    const patches: { status?: string }[] = [];
    const ctx = makeCtx(tg);
    ctx.inbound = { kind: 'callback_query', callbackData: 'buy', text: null };
    await walkFrom(ctx, graph, 'cond', { persist: async (_id, p) => { patches.push(p as { status?: string }); }, log: async () => {} });
    expect(tg.sent[0].text).toBe('comprou!');
    expect(patches.at(-1)?.status).toBe('completed');
  });
});
