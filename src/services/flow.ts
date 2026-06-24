import { eq, and, desc, count, sum } from "drizzle-orm";
import type { DB } from "@/db/client";
import {
  flows,
  flowVersions,
  telegramBots,
  flowExecutions,
  telegramContacts,
  cobrancas,
  type Flow,
  type FlowVersion,
} from "@/db/schema";
import type { FlowGraph } from "@/domain/flow/node-schema";
import { validateFlow } from "@/domain/flow/validator";
import { NotFoundError, DomainError } from "@/lib/errors";

async function requireFlow(db: DB, userId: string, flowId: string): Promise<Flow> {
  const [f] = await db
    .select()
    .from(flows)
    .where(and(eq(flows.id, flowId), eq(flows.userId, userId)));
  if (!f) throw new NotFoundError("fluxo não encontrado");
  return f;
}

async function latestVersion(db: DB, flowId: string): Promise<FlowVersion> {
  const [v] = await db
    .select()
    .from(flowVersions)
    .where(eq(flowVersions.flowId, flowId))
    .orderBy(desc(flowVersions.versionNumber))
    .limit(1);
  if (!v) throw new NotFoundError("versão não encontrada");
  return v;
}

export async function criarFlow(
  db: DB,
  input: { userId: string; botId: string; name: string; description?: string },
): Promise<Flow> {
  const [bot] = await db
    .select()
    .from(telegramBots)
    .where(and(eq(telegramBots.id, input.botId), eq(telegramBots.userId, input.userId)));
  if (!bot) throw new NotFoundError("bot não encontrado");
  const [f] = await db
    .insert(flows)
    .values({
      userId: input.userId,
      botId: input.botId,
      name: input.name,
      description: input.description,
    })
    .returning();
  await db
    .insert(flowVersions)
    .values({ flowId: f.id, versionNumber: 1, status: "draft", createdBy: input.userId });
  return f;
}

export async function listarFlows(db: DB, userId: string, botId?: string): Promise<Flow[]> {
  const where = botId
    ? and(eq(flows.userId, userId), eq(flows.botId, botId))
    : eq(flows.userId, userId);
  return db.select().from(flows).where(where).orderBy(desc(flows.createdAt));
}

export async function obterFlowComVersao(
  db: DB,
  userId: string,
  flowId: string,
): Promise<{ flow: Flow; draft: FlowVersion }> {
  const flow = await requireFlow(db, userId, flowId);
  return { flow, draft: await latestVersion(db, flowId) };
}

export async function salvarRascunho(
  db: DB,
  userId: string,
  flowId: string,
  graph: FlowGraph,
): Promise<FlowVersion> {
  await requireFlow(db, userId, flowId);
  const draft = await latestVersion(db, flowId);
  if (draft.status !== "draft") throw new DomainError("versão atual não é rascunho", "NOT_DRAFT");
  const [v] = await db
    .update(flowVersions)
    .set({ nodesJson: graph.nodes, edgesJson: graph.edges })
    .where(eq(flowVersions.id, draft.id))
    .returning();
  await db.update(flows).set({ updatedAt: new Date() }).where(eq(flows.id, flowId));
  return v;
}

export async function publicarFlow(
  db: DB,
  userId: string,
  flowId: string,
): Promise<{ flow: Flow; version: FlowVersion }> {
  await requireFlow(db, userId, flowId);
  const draft = await latestVersion(db, flowId);
  const graph: FlowGraph = { nodes: draft.nodesJson, edges: draft.edgesJson };
  const v = validateFlow(graph);
  if (!v.ok) throw new DomainError(`fluxo inválido: ${v.errors.join("; ")}`, "INVALID_FLOW");

  return db.transaction(async (tx) => {
    const [published] = await tx
      .update(flowVersions)
      .set({ status: "published", publishedAt: new Date() })
      .where(eq(flowVersions.id, draft.id))
      .returning();
    const [flow] = await tx
      .update(flows)
      .set({ status: "published", publishedVersionId: published.id, updatedAt: new Date() })
      .where(eq(flows.id, flowId))
      .returning();
    // nova draft clonando o grafo publicado
    await tx.insert(flowVersions).values({
      flowId,
      versionNumber: published.versionNumber + 1,
      status: "draft",
      nodesJson: graph.nodes,
      edgesJson: graph.edges,
      createdBy: userId,
    });
    return { flow, version: published };
  });
}

/** USO DO ENGINE: fluxo publicado padrão do bot. */
export async function getPublishedGraph(
  db: DB,
  botId: string,
): Promise<{ flow: Flow; version: FlowVersion } | null> {
  const [bot] = await db.select().from(telegramBots).where(eq(telegramBots.id, botId));

  if (bot?.defaultFlowId) {
    const [flow] = await db
      .select()
      .from(flows)
      .where(and(eq(flows.id, bot.defaultFlowId), eq(flows.status, "published")));
    if (flow && flow.publishedVersionId) {
      const [version] = await db
        .select()
        .from(flowVersions)
        .where(eq(flowVersions.id, flow.publishedVersionId));
      if (version) return { flow, version };
    }
  }

  const [flow] = await db
    .select()
    .from(flows)
    .where(and(eq(flows.botId, botId), eq(flows.status, "published")))
    .orderBy(desc(flows.updatedAt))
    .limit(1);
  if (!flow || !flow.publishedVersionId) return null;
  const [version] = await db
    .select()
    .from(flowVersions)
    .where(eq(flowVersions.id, flow.publishedVersionId));
  return version ? { flow, version } : null;
}

export async function dashboardDoBot(
  db: DB,
  userId: string,
  botId: string,
): Promise<{ leads: number; execucoes: number; vendas: number; receitaCents: number }> {
  const [leadsRow] = await db
    .select({ n: count() })
    .from(telegramContacts)
    .where(and(eq(telegramContacts.userId, userId), eq(telegramContacts.botId, botId)));
  const [execRow] = await db
    .select({ n: count() })
    .from(flowExecutions)
    .where(and(eq(flowExecutions.userId, userId), eq(flowExecutions.botId, botId)));
  const [vendaRow] = await db
    .select({ n: count(), total: sum(cobrancas.valorBaseCents) })
    .from(cobrancas)
    .where(and(eq(cobrancas.userId, userId), eq(cobrancas.status, "paid")));
  return {
    leads: leadsRow?.n ?? 0,
    execucoes: execRow?.n ?? 0,
    vendas: vendaRow?.n ?? 0,
    receitaCents: Number(vendaRow?.total ?? 0),
  };
}
