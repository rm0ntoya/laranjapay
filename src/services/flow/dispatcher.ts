import type { DB } from "@/db/client";
import type { NormalizedEvent } from "@/lib/telegram/types";
import type { FlowGraph } from "@/domain/flow/node-schema";
import type { ExecutionContext } from "./executors";
// registra os executores (efeito colateral de import)
import "./executors/register-all";

function buildVariables(ev: NormalizedEvent): Record<string, unknown> {
  return {
    telegram: {
      id: ev.telegramUserId,
      chat_id: ev.chatId,
      first_name: ev.firstName,
      last_name: ev.lastName,
      username: ev.username,
      language_code: ev.languageCode,
      start_parameter: ev.startParameter,
      last_message_text: ev.text,
      last_callback_data: ev.callbackData,
    },
    lead: {},
  };
}

export async function dispatchEvent(
  db: DB,
  input: { botId: string; ev: NormalizedEvent },
): Promise<void> {
  const { botId, ev } = input;
  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { telegramFor } = await import("@/lib/telegram/client");
  const { getPublishedGraph } = await import("@/services/flow");
  const { upsertContact, startExecution, findWaitingExecution } = await import("./execution-state");
  const { walkFrom } = await import("./engine");
  const { startNodeId } = await import("./graph-utils");

  const { bot, token } = await getBotDecryptedToken(db, botId);
  const tg = telegramFor(token);
  const contact = await upsertContact(db, { userId: bot.userId, botId, ev });

  const published = await getPublishedGraph(db, botId);
  if (!published) return; // sem fluxo publicado
  const graph: FlowGraph = {
    nodes: published.version.nodesJson,
    edges: published.version.edgesJson,
  };

  const baseCtx = (executionId: string, variables: Record<string, unknown>): ExecutionContext => ({
    db,
    tg,
    botId,
    userId: bot.userId,
    flowId: published.flow.id,
    executionId,
    contactId: contact.id,
    chatId: ev.chatId,
    variables,
    inbound: { kind: ev.kind, callbackData: ev.callbackData, text: ev.text },
  });

  if (ev.kind === "start") {
    const variables = buildVariables(ev);
    const exec = await startExecution(db, {
      userId: bot.userId,
      botId,
      flowId: published.flow.id,
      flowVersionId: published.version.id,
      contactId: contact.id,
      variables,
    });
    const start = startNodeId(graph);
    if (start) await walkFrom(baseCtx(exec.id, variables), graph, start);
    return;
  }

  if (ev.kind === "callback_query") {
    if (ev.callbackQueryId) await tg.answerCallbackQuery(ev.callbackQueryId);
    const exec = await findWaitingExecution(db, contact.id, "button");
    if (!exec || !exec.currentNodeId) return;
    const variables = { ...exec.variablesJson };
    (variables.telegram as Record<string, unknown>) = {
      ...(variables.telegram as Record<string, unknown>),
      last_callback_data: ev.callbackData,
    };
    variables.last_button_clicked = ev.callbackData;
    await walkFrom(baseCtx(exec.id, variables), graph, exec.currentNodeId);
    return;
  }

  // kind === 'message' aguardando texto: fora do MVP1
}
