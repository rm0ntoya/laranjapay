import { and, eq, isNotNull } from "drizzle-orm";
import type { DB } from "@/db/client";
import { cobrancas, flowExecutions, flowVersions } from "@/db/schema";
import type { FlowGraph } from "@/domain/flow/node-schema";
import type { ExecutionContext } from "./executors";
import "./executors/register-all";

/** Retoma a execução parada em wait_payment quando a cobrança correspondente é paga. Idempotente. */
export async function resumeAfterPayment(db: DB, cobrancaId: string): Promise<void> {
  const [cob] = await db.select().from(cobrancas).where(eq(cobrancas.id, cobrancaId));
  if (!cob?.flowExecutionId) return;

  // Claim atômico: UPDATE com as mesmas condições que antes eram só lidas via SELECT.
  // Zera waitingFor (que só faz sentido com status='waiting') como marcador de "já reivindicado" —
  // se o cron (flow-jobs.ts) já tiver vencido essa corrida e mudado waitingFor antes, esta UPDATE
  // não casa nenhuma linha (WHERE falha) e devolve array vazio, então não prosseguimos.
  const [exec] = await db
    .update(flowExecutions)
    .set({ waitingFor: null })
    .where(
      and(
        eq(flowExecutions.id, cob.flowExecutionId),
        eq(flowExecutions.status, "waiting"),
        eq(flowExecutions.waitingFor, "payment"),
        isNotNull(flowExecutions.currentNodeId),
      ),
    )
    .returning();
  if (!exec || !exec.currentNodeId) return;

  const [version] = await db
    .select()
    .from(flowVersions)
    .where(eq(flowVersions.id, exec.flowVersionId));
  if (!version) return;
  const graph: FlowGraph = { nodes: version.nodesJson, edges: version.edgesJson };

  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { telegramFor } = await import("@/lib/telegram/client");
  const { walkFrom } = await import("./engine");
  const { telegramContacts } = await import("@/db/schema");
  const { token } = await getBotDecryptedToken(db, exec.botId);
  const [contact] = await db
    .select()
    .from(telegramContacts)
    .where(eq(telegramContacts.id, exec.contactId));

  const variables = { ...exec.variablesJson };
  variables.payment = { ...(variables.payment as Record<string, unknown>), status: "paid" };

  const ctx: ExecutionContext = {
    db,
    tg: telegramFor(token),
    botId: exec.botId,
    userId: exec.userId,
    flowId: exec.flowId,
    executionId: exec.id,
    contactId: exec.contactId,
    chatId: contact?.chatId ?? "",
    variables,
  };
  await walkFrom(ctx, graph, exec.currentNodeId);
}
