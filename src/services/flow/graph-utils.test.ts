import { describe, it, expect } from "vitest";
import { findNode, nextNodeId, startNodeId } from "./graph-utils";
import type { FlowGraph } from "@/domain/flow/node-schema";

const g: FlowGraph = {
  nodes: [
    { id: "s", type: "trigger_start", name: "start", position: { x: 0, y: 0 }, config: {} },
    { id: "m", type: "send_message", name: "m", position: { x: 1, y: 0 }, config: { text: "oi" } },
  ],
  edges: [
    { id: "e", sourceNodeId: "s", sourceHandle: "next", targetNodeId: "m", targetHandle: "input" },
  ],
};

describe("graph-utils", () => {
  it("startNodeId acha o trigger_start", () => expect(startNodeId(g)).toBe("s"));
  it("findNode por id", () => expect(findNode(g, "m")?.name).toBe("m"));
  it("nextNodeId segue o handle", () => expect(nextNodeId(g, "s", "next")).toBe("m"));
  it("nextNodeId retorna undefined sem aresta", () =>
    expect(nextNodeId(g, "m", "next")).toBeUndefined());
});
