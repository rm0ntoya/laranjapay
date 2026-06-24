import { useCallback, useEffect, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
  type Node,
  type Edge,
  type Connection,
  type NodeChange,
  type EdgeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { nanoid } from "nanoid";
import { NodePalette } from "./NodePalette";
import { NodeConfigPanel } from "./NodeConfigPanel";
import { NODE_DEFS } from "./node-defs";
import type { FlowNode, FlowEdge, NodeType, FlowGraph } from "@/domain/flow/node-schema";

// Converte do nosso modelo para o do React Flow e vice-versa.
function toRf(nodes: FlowNode[]): Node[] {
  return nodes.map((n) => ({
    id: n.id,
    position: n.position,
    data: { label: `${NODE_DEFS[n.type].label}\n${n.name}` },
    type: "default",
  }));
}
function toRfEdges(edges: FlowEdge[]): Edge[] {
  return edges.map((e) => ({
    id: e.id,
    source: e.sourceNodeId,
    target: e.targetNodeId,
    sourceHandle: e.sourceHandle,
    label: e.sourceHandle,
  }));
}

export function FlowCanvas({
  initial,
  onChange,
}: {
  initial: FlowGraph;
  onChange: (g: FlowGraph) => void;
}) {
  const [model, setModel] = useState<FlowGraph>(initial);
  const [rfNodes, setRfNodes] = useState<Node[]>(() => toRf(initial.nodes));
  const [rfEdges, setRfEdges] = useState<Edge[]>(() => toRfEdges(initial.edges));
  const [selected, setSelected] = useState<string | null>(null);

  // O `useState` inicial só roda na primeira montagem. Se o pai buscar dados novos
  // (ex.: após publicar, o React Query invalida e re-fetch) e `initial` mudar de
  // referência, o canvas precisa re-sincronizar — sem isso, fica preso no snapshot
  // do primeiro carregamento mesmo com dados novos disponíveis.
  useEffect(() => {
    setModel(initial);
    setRfNodes(toRf(initial.nodes));
    setRfEdges(toRfEdges(initial.edges));
    setSelected(null);
  }, [initial]);

  const sync = useCallback(
    (next: FlowGraph) => {
      setModel(next);
      onChange(next);
    },
    [onChange],
  );

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const updated = applyNodeChanges(changes, rfNodes);
      setRfNodes(updated);
      const nodes = model.nodes
        .filter((n) => updated.some((u) => u.id === n.id))
        .map((n) => {
          const r = updated.find((u) => u.id === n.id);
          return r ? { ...n, position: r.position } : n;
        });
      sync({ ...model, nodes });
    },
    [model, rfNodes, sync],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => {
      const updated = applyEdgeChanges(changes, rfEdges);
      setRfEdges(updated);
      const edges = model.edges.filter((e) => updated.some((u) => u.id === e.id));
      sync({ ...model, edges });
    },
    [model, rfEdges, sync],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      if (!c.source || !c.target) return;
      const edge: FlowEdge = {
        id: nanoid(8),
        sourceNodeId: c.source,
        sourceHandle: c.sourceHandle ?? "next",
        targetNodeId: c.target,
        targetHandle: "input",
      };
      setRfEdges((eds) =>
        addEdge(
          {
            id: edge.id,
            source: c.source!,
            target: c.target!,
            sourceHandle: c.sourceHandle ?? undefined,
            label: edge.sourceHandle,
          },
          eds,
        ),
      );
      sync({ ...model, edges: [...model.edges, edge] });
    },
    [model, sync],
  );

  function addNode(type: NodeType) {
    const node: FlowNode = {
      id: nanoid(8),
      type,
      name: NODE_DEFS[type].label,
      position: { x: 120 + Math.random() * 200, y: 120 + Math.random() * 160 },
      config: {},
    };
    setRfNodes((nds) => [...nds, ...toRf([node])]);
    sync({ ...model, nodes: [...model.nodes, node] });
  }

  function updateConfig(cfg: Record<string, unknown>) {
    if (!selected) return;
    sync({
      ...model,
      nodes: model.nodes.map((n) => (n.id === selected ? { ...n, config: cfg } : n)),
    });
  }

  const selNode = model.nodes.find((n) => n.id === selected) ?? null;

  return (
    <div className="flex h-[calc(100vh-12rem)] rounded-2xl border border-border overflow-hidden">
      <NodePalette onAdd={addNode} />
      <div className="flex-1">
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_, n) => setSelected(n.id)}
          fitView
        >
          <Background />
          <Controls />
          <MiniMap />
        </ReactFlow>
      </div>
      {selNode && (
        <NodeConfigPanel node={selNode} onChange={updateConfig} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
