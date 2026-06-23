import { describe, it, expect, beforeAll } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { telegramBots, flows, flowVersions, telegramContacts, flowExecutions, flowJobs } from '@/db/schema';
import { processDueJobs } from './flow-jobs';
import type { FlowGraph } from '@/domain/flow/node-schema';

let executionId: string; let jobId: string;
const graph: FlowGraph = {
  nodes: [
    { id: 'wp', type: 'wait_payment', name: 'wp', position: { x: 0, y: 0 }, config: { timeoutMinutes: 15 } },
    { id: 'ex', type: 'send_message', name: 'ex', position: { x: 1, y: 0 }, config: { text: 'PIX expirou' } },
  ],
  edges: [{ id: 'e', sourceNodeId: 'wp', sourceHandle: 'expired', targetNodeId: 'ex', targetHandle: 'input' }],
};

beforeAll(async () => {
  await ensureMigrated();
  await truncateAll();
  process.env.TELEGRAM_FAKE = '1';
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 6).toString('base64');
  const { encryptSecret } = await import('@/lib/crypto/secret-box');
  const { user: u } = await createUser();
  const [b] = await testDb.insert(telegramBots).values({ userId: u.id, name: 'B', tokenEncrypted: encryptSecret('1:TOK'), tokenMask: '****0', webhookSecret: 's' }).returning();
  const [f] = await testDb.insert(flows).values({ userId: u.id, botId: b.id, name: 'F' }).returning();
  const [v] = await testDb.insert(flowVersions).values({ flowId: f.id, versionNumber: 1, nodesJson: graph.nodes, edgesJson: graph.edges }).returning();
  const [c] = await testDb.insert(telegramContacts).values({ userId: u.id, botId: b.id, telegramUserId: '1', chatId: '1' }).returning();
  const [e] = await testDb.insert(flowExecutions).values({
    userId: u.id, botId: b.id, flowId: f.id, flowVersionId: v.id, contactId: c.id,
    status: 'waiting', waitingFor: 'payment', currentNodeId: 'wp', variablesJson: { payment: { status: 'pending' } },
  }).returning();
  executionId = e.id;
  const [job] = await testDb.insert(flowJobs).values({ executionId: e.id, kind: 'timeout', runAt: new Date(Date.now() - 1000) }).returning();
  jobId = job.id;
});

describe('processDueJobs', () => {
  it('expira o pagamento e avança pelo handle expired', async () => {
    const r = await processDueJobs(testDb);
    expect(r.processed).toBeGreaterThanOrEqual(1);
    const [e] = await testDb.select().from(flowExecutions).where(eq(flowExecutions.id, executionId));
    expect(e.status).toBe('completed');
    const [job] = await testDb.select().from(flowJobs).where(eq(flowJobs.id, jobId));
    expect(job.status).toBe('done');
  });
});
