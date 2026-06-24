import { z } from "zod";
import { MIN_PIX_CENTS } from "@/domain/fee/fee-engine";

export type NodeType =
  | "trigger_start"
  | "send_message"
  | "condition_button"
  | "create_pix_payment"
  | "send_pix"
  | "wait_payment"
  | "deliver_access";

export interface FlowNode {
  id: string;
  type: NodeType;
  name: string;
  position: { x: number; y: number };
  config: Record<string, unknown>;
}
export interface FlowEdge {
  id: string;
  sourceNodeId: string;
  sourceHandle: string;
  targetNodeId: string;
  targetHandle: string;
}
export interface FlowGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

const button = z.object({ label: z.string().min(1).max(64), value: z.string().min(1).max(64) });

export const nodeConfigSchemas: Record<NodeType, z.ZodTypeAny> = {
  trigger_start: z.object({ captureStartParameter: z.boolean().optional() }),
  send_message: z.object({
    text: z.string().min(1).max(4096),
    buttons: z.array(button).max(8).optional(),
  }),
  condition_button: z.object({}), // roteia pelos handles button_<value>; sem config
  create_pix_payment: z.object({
    productId: z.string().min(1),
    amountCents: z.number().int().min(MIN_PIX_CENTS).optional(), // sobrepõe preço do produto; mínimo PIX é R$5,00
    expiresInMinutes: z.number().int().positive().max(1440),
  }),
  send_pix: z.object({
    caption: z.string().max(1024).optional(),
    paidButtonLabel: z.string().max(64).optional(),
  }),
  wait_payment: z.object({ timeoutMinutes: z.number().int().positive().max(1440) }),
  deliver_access: z.object({
    deliveryType: z.enum(["fixed_link", "message"]),
    link: z.string().url().optional(),
    message: z.string().max(2048).optional(),
  }),
};

export function validateNodeConfig(
  type: NodeType,
  config: unknown,
): { success: true; data: unknown } | { success: false; error: string } {
  const schema = nodeConfigSchemas[type];
  if (!schema) return { success: false, error: `tipo de nó desconhecido: ${type}` };
  const r = schema.safeParse(config);
  return r.success ? { success: true, data: r.data } : { success: false, error: r.error.message };
}
