// src/domain/flow/validator.test.ts
import { describe, it, expect } from "vitest";
import { validateFlow } from "./validator";
import type { FlowGraph } from "./node-schema";

const start = {
  id: "s",
  type: "trigger_start" as const,
  name: "start",
  position: { x: 0, y: 0 },
  config: {},
};
const msg = {
  id: "m",
  type: "send_message" as const,
  name: "msg",
  position: { x: 1, y: 0 },
  config: { text: "oi" },
};

describe("validateFlow", () => {
  it("aprova fluxo mínimo válido", () => {
    const g: FlowGraph = {
      nodes: [start, msg],
      edges: [
        {
          id: "e",
          sourceNodeId: "s",
          sourceHandle: "next",
          targetNodeId: "m",
          targetHandle: "input",
        },
      ],
    };
    expect(validateFlow(g)).toEqual({ ok: true, errors: [] });
  });
  it("reprova sem nó start", () => {
    expect(validateFlow({ nodes: [msg], edges: [] }).ok).toBe(false);
  });
  it("reprova com dois starts", () => {
    const g: FlowGraph = { nodes: [start, { ...start, id: "s2" }], edges: [] };
    expect(validateFlow(g).errors.some((e) => e.includes("start"))).toBe(true);
  });
  it("reprova nó órfão (sem entrada)", () => {
    const g: FlowGraph = { nodes: [start, msg], edges: [] };
    expect(validateFlow(g).errors.some((e) => e.includes("órfão"))).toBe(true);
  });
  it("reprova aresta apontando para nó inexistente", () => {
    const g: FlowGraph = {
      nodes: [start],
      edges: [
        {
          id: "e",
          sourceNodeId: "s",
          sourceHandle: "next",
          targetNodeId: "ZZZ",
          targetHandle: "input",
        },
      ],
    };
    expect(validateFlow(g).ok).toBe(false);
  });
  it("reprova config de nó inválida", () => {
    const bad = { ...msg, config: {} };
    const g: FlowGraph = {
      nodes: [start, bad],
      edges: [
        {
          id: "e",
          sourceNodeId: "s",
          sourceHandle: "next",
          targetNodeId: "m",
          targetHandle: "input",
        },
      ],
    };
    expect(validateFlow(g).ok).toBe(false);
  });
  it("detecta ciclo", () => {
    const g: FlowGraph = {
      nodes: [start, msg],
      edges: [
        {
          id: "e1",
          sourceNodeId: "s",
          sourceHandle: "next",
          targetNodeId: "m",
          targetHandle: "input",
        },
        {
          id: "e2",
          sourceNodeId: "m",
          sourceHandle: "next",
          targetNodeId: "s",
          targetHandle: "input",
        },
      ],
    };
    expect(validateFlow(g).errors.some((e) => e.includes("ciclo"))).toBe(true);
  });
});
