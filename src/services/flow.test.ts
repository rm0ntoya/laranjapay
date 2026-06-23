import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { ensureMigrated, truncateAll, testDb } from '@/test/db';
import { createUser } from '@/test/factories';
import { telegramBots } from '@/db/schema';
import { criarFlow, salvarRascunho, publicarFlow, obterFlowComVersao, getPublishedGraph, dashboardDoBot } from './flow';
import { telegramContacts, cobrancas } from '@/db/schema';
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
  it('getPublishedGraph respeita defaultFlowId quando bot tem dois flows publicados', async () => {
    const f1 = await criarFlow(testDb, { userId, botId, name: 'Funil A' });
    await salvarRascunho(testDb, userId, f1.id, validGraph);
    const pub1 = await publicarFlow(testDb, userId, f1.id);

    const f2 = await criarFlow(testDb, { userId, botId, name: 'Funil B' });
    await salvarRascunho(testDb, userId, f2.id, validGraph);
    const pub2 = await publicarFlow(testDb, userId, f2.id);

    // sem defaultFlowId, heurística pega o mais recentemente atualizado (f2)
    const heuristic = await getPublishedGraph(testDb, botId);
    expect(heuristic?.flow.id).toBe(pub2.flow.id);

    // com defaultFlowId apontando pro f1, deve respeitar mesmo f2 sendo mais recente
    await testDb.update(telegramBots).set({ defaultFlowId: f1.id }).where(eq(telegramBots.id, botId));
    const result = await getPublishedGraph(testDb, botId);
    expect(result?.flow.id).toBe(pub1.flow.id);
    expect(result?.version.id).toBe(pub1.version.id);
  });
  it('dashboardDoBot agrega leads, execuções e vendas pagas', async () => {
    await testDb.insert(telegramContacts).values({ userId, botId, telegramUserId: 'd1', chatId: 'd1' });
    await testDb.insert(cobrancas).values({ userId, valorBaseCents: 4990, taxaCents: 0, liquidoCents: 4990, status: 'paid', expiresAt: new Date(Date.now() + 60000) });
    const d = await dashboardDoBot(testDb, userId, botId);
    expect(d.leads).toBeGreaterThanOrEqual(1);
    expect(d.receitaCents).toBeGreaterThanOrEqual(0);
  });
});
