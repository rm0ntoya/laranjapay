import type { FlowGraph, NodeType } from "@/domain/flow/node-schema";
import { getExecutor, type ExecutionContext } from "./executors";
import { findNode, nextNodeId } from "./graph-utils";
import type { ExecutionPatch } from "./execution-state";
import type { DB } from "@/db/client";

const MAX_STEPS = 200;

export interface EngineHooks {
  persist: (executionId: string, patch: ExecutionPatch) => Promise<void>;
  log: (
    executionId: string,
    type: string,
    nodeId?: string,
    payload?: Record<string, unknown>,
  ) => Promise<void>;
}

async function defaultHooks(db: DB): Promise<EngineHooks> {
  const m = await import("./execution-state");
  return {
    persist: (executionId, patch) => m.persistExecution(db, executionId, patch),
    log: (executionId, type, nodeId, payload) => m.logEvent(db, executionId, type, nodeId, payload),
  };
}

/** Caminha o grafo a partir de startNodeId até esperar/encerrar. Idempotente por execução. */
export async function walkFrom(
  ctx: ExecutionContext,
  graph: FlowGraph,
  startNodeId: string,
  hooks?: EngineHooks,
): Promise<void> {
  const h = hooks ?? (await defaultHooks(ctx.db));
  let currentId: string | undefined = startNodeId;
  let steps = 0;

  while (currentId) {
    if (++steps > MAX_STEPS) {
      await h.log(ctx.executionId, "flow.aborted.maxsteps", currentId);
      await h.persist(ctx.executionId, { status: "failed", finishedAt: new Date() });
      return;
    }
    const node = findNode(graph, currentId);
    if (!node) {
      await h.persist(ctx.executionId, { status: "failed", finishedAt: new Date() });
      return;
    }
    await h.log(ctx.executionId, "flow.node.entered", node.id);
    const outcome = await getExecutor(node.type as NodeType).execute(ctx, node.config);
    ctx.inbound = undefined; // só o nó de espera atual consome o evento

    if (outcome.kind === "wait") {
      await h.persist(ctx.executionId, {
        status: "waiting",
        waitingFor: outcome.waitingFor,
        waitingUntil: outcome.until,
        currentNodeId: node.id,
        variables: ctx.variables,
      });
      await h.log(ctx.executionId, "flow.waiting.started", node.id, {
        waitingFor: outcome.waitingFor,
      });
      return;
    }
    if (outcome.kind === "end") {
      await h.persist(ctx.executionId, {
        status: "completed",
        currentNodeId: node.id,
        variables: ctx.variables,
        finishedAt: new Date(),
      });
      await h.log(ctx.executionId, "flow.completed", node.id);
      return;
    }
    // advance
    const next: string | undefined = nextNodeId(graph, node.id, outcome.handle);
    await h.persist(ctx.executionId, { currentNodeId: node.id, variables: ctx.variables });
    if (!next) {
      await h.persist(ctx.executionId, { status: "completed", finishedAt: new Date() });
      await h.log(ctx.executionId, "flow.completed", node.id);
      return;
    }
    currentId = next;
  }
}
