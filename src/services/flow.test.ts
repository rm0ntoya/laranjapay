import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { telegramBots } from '@/db/schema';
import { criarFlow, salvarRascunho, publicarFlow, obterFlowComVersao } from './flow';
import type { FlowGraph } from '@/domain/flow/node-schema';

let userId: string; let botId: string;
beforeAll(async () => {
  await ensureMigrated();
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 3).toString('base64');
});
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser();
  userId = user.id;
  const [b] = await testDb.insert(telegramBots).values({
    userId, name: 'B', tokenEncrypted: 'x', tokenMask: '****0000', webhookSecret: 's',
  }).returning();
  botId = b.id;
});

const validGraph: FlowGraph = {
  nodes: [
    { id: 's', type: 'trigger_start', name: 'start', position: { x: 0, y: 0 }, config: {} },
    { id: 'm', type: 'send_message', name: 'msg', position: { x: 1, y: 0 }, config: { text: 'oi' } },
  ],
  edges: [{ id: 'e', sourceNodeId: 's', sourceHandle: 'next', targetNodeId: 'm', targetHandle: 'input' }],
};

describe('flow service', () => {
  it('cria flow com versão 1 draft', async () => {
    const f = await criarFlow(testDb, { userId, botId, name: 'Funil' });
    const { draft } = await obterFlowComVersao(testDb, userId, f.id);
    expect(draft.versionNumber).toBe(1);
    expect(draft.status).toBe('draft');
  });
  it('salva rascunho e publica criando nova draft', async () => {
    const f = await criarFlow(testDb, { userId, botId, name: 'Funil2' });
    await salvarRascunho(testDb, userId, f.id, validGraph);
    const pub = await publicarFlow(testDb, userId, f.id);
    expect(pub.flow.status).toBe('published');
    expect(pub.flow.publishedVersionId).toBe(pub.version.id);
    const { draft } = await obterFlowComVersao(testDb, userId, f.id);
    expect(draft.versionNumber).toBe(2);   // nova draft criada
  });
  it('recusa publicar fluxo inválido', async () => {
    const f = await criarFlow(testDb, { userId, botId, name: 'Bad' });
    await salvarRascunho(testDb, userId, f.id, { nodes: [], edges: [] });
    await expect(publicarFlow(testDb, userId, f.id)).rejects.toThrow();
  });
});
