import type { FlowGraph, FlowNode } from "@/domain/flow/node-schema";

export function findNode(graph: FlowGraph, id: string): FlowNode | undefined {
  return graph.nodes.find((n) => n.id === id);
}
export function startNodeId(graph: FlowGraph): string | undefined {
  return graph.nodes.find((n) => n.type === "trigger_start")?.id;
}
export function nextNodeId(graph: FlowGraph, fromId: string, handle: string): string | undefined {
  return graph.edges.find((e) => e.sourceNodeId === fromId && e.sourceHandle === handle)
    ?.targetNodeId;
}
