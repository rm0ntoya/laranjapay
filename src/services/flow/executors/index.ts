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

// Registro construído estaticamente (não via efeito-colateral de import) para
// não depender de side-effect imports cruzando chunks em build serverless com
// code-splitting (Vercel/Nitro pode dar a cada import dinâmico sua própria
// instância de módulo — o padrão anterior de `registerExecutor()` chamado em
// cada arquivo de executor podia popular um Map que `getExecutor()` aqui nunca
// via, produzindo "sem executor para o nó tipo X" em produção mesmo com tudo
// correto localmente). Importar os executores diretamente aqui garante que o
// registro aconteça sempre na MESMA instância de módulo que getExecutor lê.
import { triggerStartExecutor } from "./trigger-start";
import { sendMessageExecutor } from "./send-message";
import { conditionButtonExecutor } from "./condition-button";
import { createPixExecutor } from "./create-pix";
import { sendPixExecutor } from "./send-pix";
import { waitPaymentExecutor } from "./wait-payment";
import { deliverAccessExecutor } from "./deliver-access";

const registry = new Map<NodeType, NodeExecutor>([
  [triggerStartExecutor.type, triggerStartExecutor],
  [sendMessageExecutor.type, sendMessageExecutor],
  [conditionButtonExecutor.type, conditionButtonExecutor],
  [createPixExecutor.type, createPixExecutor],
  [sendPixExecutor.type, sendPixExecutor],
  [waitPaymentExecutor.type, waitPaymentExecutor],
  [deliverAccessExecutor.type, deliverAccessExecutor],
]);

/** Mantido para compatibilidade — uso normal não precisa mais chamar isto. */
export function registerExecutor(ex: NodeExecutor): void {
  registry.set(ex.type, ex);
}
export function getExecutor(type: NodeType): NodeExecutor {
  const ex = registry.get(type);
  if (!ex) throw new Error(`sem executor para o nó tipo ${type}`);
  return ex;
}
