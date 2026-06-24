import type { DB } from "@/db/client";
import type { TelegramClient } from "@/lib/telegram/types";
import type { NodeType } from "@/domain/flow/node-schema";

export interface ExecutionContext {
  db: DB;
  tg: TelegramClient;
  botId: string;
  userId: string;
  flowId: string;
  executionId: string;
  contactId: string;
  chatId: string;
  variables: Record<string, unknown>;
  inbound?: {
    kind: "start" | "message" | "callback_query";
    callbackData: string | null;
    text: string | null;
  };
}
export type NodeOutcome =
  | { kind: "advance"; handle: string }
  | { kind: "wait"; waitingFor: "payment" | "button"; until: Date | null }
  | { kind: "end" };
export interface NodeExecutor {
  type: NodeType;
  execute(ctx: ExecutionContext, config: Record<string, unknown>): Promise<NodeOutcome>;
}

const registry = new Map<NodeType, NodeExecutor>();

export function registerExecutor(ex: NodeExecutor): void {
  registry.set(ex.type, ex);
}
export function getExecutor(type: NodeType): NodeExecutor {
  const ex = registry.get(type);
  if (!ex) throw new Error(`sem executor para o nó tipo ${type}`);
  return ex;
}
