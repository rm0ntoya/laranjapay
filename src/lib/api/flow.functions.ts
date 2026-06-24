import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth-middleware";

const nodeSchema = z.object({
  id: z.string(),
  type: z.string(),
  name: z.string(),
  position: z.object({ x: z.number(), y: z.number() }),
  config: z.record(z.string(), z.unknown()),
});
const edgeSchema = z.object({
  id: z.string(),
  sourceNodeId: z.string(),
  sourceHandle: z.string(),
  targetNodeId: z.string(),
  targetHandle: z.string(),
});

// `nodesJson`/`edgesJson` carregam `config: Record<string, unknown>`; o checker de
// serialização do TanStack Start não consegue provar que `unknown` é serializável,
// então o retorno é convertido para um shape JSON-safe equivalente (mesmo padrão
// usado em app-stats.functions.ts).
type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
type SerializableFlowVersion = Record<string, JsonValue>;
type SerializableFlow = Record<string, JsonValue>;

export const listarFlowsFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid().optional() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { listarFlows } = await import("@/services/flow");
    return listarFlows(getDb(), context.userId, data.botId);
  });

export const criarFlowFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(
    z.object({
      botId: z.string().uuid(),
      name: z.string().min(1).max(120),
      description: z.string().max(500).optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { criarFlow } = await import("@/services/flow");
    return criarFlow(getDb(), { userId: context.userId, ...data });
  });

export const obterFlowFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ flowId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { obterFlowComVersao } = await import("@/services/flow");
    const result = await obterFlowComVersao(getDb(), context.userId, data.flowId);
    return result as unknown as { flow: SerializableFlow; draft: SerializableFlowVersion };
  });

export const salvarRascunhoFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(
    z.object({ flowId: z.string().uuid(), nodes: z.array(nodeSchema), edges: z.array(edgeSchema) }),
  )
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { salvarRascunho } = await import("@/services/flow");
    const result = await salvarRascunho(getDb(), context.userId, data.flowId, {
      nodes: data.nodes as never,
      edges: data.edges as never,
    });
    return result as unknown as SerializableFlowVersion;
  });

export const publicarFlowFn = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ flowId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { publicarFlow } = await import("@/services/flow");
    const result = await publicarFlow(getDb(), context.userId, data.flowId);
    return result as unknown as { flow: SerializableFlow; version: SerializableFlowVersion };
  });

export const dashboardBotFn = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .inputValidator(z.object({ botId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { getDb } = await import("@/lib/server/db.server");
    const { dashboardDoBot } = await import("@/services/flow");
    return dashboardDoBot(getDb(), context.userId, data.botId);
  });
