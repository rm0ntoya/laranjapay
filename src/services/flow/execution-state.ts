import { eq, and, desc } from "drizzle-orm";
import type { DB } from "@/db/client";
import {
  telegramContacts,
  flowExecutions,
  flowEvents,
  type TelegramContact,
  type FlowExecution,
} from "@/db/schema";
import type { NormalizedEvent } from "@/lib/telegram/types";

export async function upsertContact(
  db: DB,
  input: { userId: string; botId: string; ev: NormalizedEvent },
): Promise<TelegramContact> {
  const { userId, botId, ev } = input;
  const [existing] = await db
    .select()
    .from(telegramContacts)
    .where(
      and(
        eq(telegramContacts.botId, botId),
        eq(telegramContacts.telegramUserId, ev.telegramUserId),
      ),
    );
  if (existing) {
    const [u] = await db
      .update(telegramContacts)
      .set({ chatId: ev.chatId, lastMessageAt: new Date(), updatedAt: new Date() })
      .where(eq(telegramContacts.id, existing.id))
      .returning();
    return u;
  }
  const [c] = await db
    .insert(telegramContacts)
    .values({
      userId,
      botId,
      telegramUserId: ev.telegramUserId,
      chatId: ev.chatId,
      firstName: ev.firstName,
      lastName: ev.lastName,
      username: ev.username,
      languageCode: ev.languageCode,
      origin: ev.startParameter ?? null,
      lastMessageAt: new Date(),
    })
    .returning();
  return c;
}

export async function startExecution(
  db: DB,
  input: {
    userId: string;
    botId: string;
    flowId: string;
    flowVersionId: string;
    contactId: string;
    variables: Record<string, unknown>;
  },
): Promise<FlowExecution> {
  const [e] = await db
    .insert(flowExecutions)
    .values({
      userId: input.userId,
      botId: input.botId,
      flowId: input.flowId,
      flowVersionId: input.flowVersionId,
      contactId: input.contactId,
      status: "running",
      variablesJson: input.variables,
    })
    .returning();
  return e;
}

export async function findWaitingExecution(
  db: DB,
  contactId: string,
  waitingFor: "button" | "payment",
): Promise<FlowExecution | null> {
  const [e] = await db
    .select()
    .from(flowExecutions)
    .where(
      and(
        eq(flowExecutions.contactId, contactId),
        eq(flowExecutions.status, "waiting"),
        eq(flowExecutions.waitingFor, waitingFor),
      ),
    )
    .orderBy(desc(flowExecutions.updatedAt))
    .limit(1);
  return e ?? null;
}

export interface ExecutionPatch {
  status?: FlowExecution["status"];
  currentNodeId?: string | null;
  variables?: Record<string, unknown>;
  waitingFor?: FlowExecution["waitingFor"];
  waitingUntil?: Date | null;
  finishedAt?: Date | null;
}
export async function persistExecution(
  db: DB,
  executionId: string,
  patch: ExecutionPatch,
): Promise<void> {
  await db
    .update(flowExecutions)
    .set({
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.currentNodeId !== undefined ? { currentNodeId: patch.currentNodeId } : {}),
      ...(patch.variables !== undefined ? { variablesJson: patch.variables } : {}),
      ...(patch.waitingFor !== undefined ? { waitingFor: patch.waitingFor } : {}),
      ...(patch.waitingUntil !== undefined ? { waitingUntil: patch.waitingUntil } : {}),
      ...(patch.finishedAt !== undefined ? { finishedAt: patch.finishedAt } : {}),
      updatedAt: new Date(),
    })
    .where(eq(flowExecutions.id, executionId));
}

export async function logEvent(
  db: DB,
  executionId: string,
  type: string,
  nodeId?: string,
  payload?: Record<string, unknown>,
): Promise<void> {
  await db
    .insert(flowEvents)
    .values({ executionId, type, nodeId: nodeId ?? null, payloadJson: payload ?? {} });
}
