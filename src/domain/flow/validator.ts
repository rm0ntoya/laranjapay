// src/domain/flow/validator.ts
import type { FlowGraph, NodeType } from "./node-schema";
import { validateNodeConfig } from "./node-schema";

const MAX_DEPTH = 100;

/** Valida o grafo antes de publicar. Retorna todos os erros encontrados. */
export function validateFlow(graph: FlowGraph): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const ids = new Set(graph.nodes.map((n) => n.id));

  const starts = graph.nodes.filter((n) => n.type === "trigger_start");
  if (starts.length !== 1)
    errors.push(`fluxo precisa de exatamente 1 nó start (tem ${starts.length})`);

  for (const e of graph.edges) {
    if (!ids.has(e.sourceNodeId))
      errors.push(`aresta ${e.id} sai de nó inexistente ${e.sourceNodeId}`);
    if (!ids.has(e.targetNodeId))
      errors.push(`aresta ${e.id} aponta para nó inexistente ${e.targetNodeId}`);
  }

  const hasIncoming = new Set(graph.edges.map((e) => e.targetNodeId));
  for (const n of graph.nodes) {
    if (n.type !== "trigger_start" && !hasIncoming.has(n.id)) {
      errors.push(`nó órfão sem entrada: ${n.name} (${n.id})`);
    }
    const r = validateNodeConfig(n.type as NodeType, n.config);
    if (!r.success) errors.push(`config inválida em ${n.name}: ${r.error}`);
  }

  // detecção de ciclo via DFS com pilha de recursão
  const adj = new Map<string, string[]>();
  for (const e of graph.edges) {
    if (!adj.has(e.sourceNodeId)) adj.set(e.sourceNodeId, []);
    adj.get(e.sourceNodeId)!.push(e.targetNodeId);
  }
  const visiting = new Set<string>();
  const done = new Set<string>();
  let cycle = false;
  function dfs(id: string, depth: number) {
    if (depth > MAX_DEPTH) {
      errors.push("profundidade máxima excedida (possível loop)");
      return;
    }
    if (visiting.has(id)) {
      cycle = true;
      return;
    }
    if (done.has(id)) return;
    visiting.add(id);
    for (const next of adj.get(id) ?? []) dfs(next, depth + 1);
    visiting.delete(id);
    done.add(id);
  }
  if (starts[0]) dfs(starts[0].id, 0);
  if (cycle) errors.push("fluxo contém ciclo (loop infinito)");

  return { ok: errors.length === 0, errors };
}
