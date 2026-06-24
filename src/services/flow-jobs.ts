import { and, eq, isNotNull, lte } from "drizzle-orm";
import type { DB } from "@/db/client";
import { flowJobs, flowExecutions, flowVersions, telegramContacts } from "@/db/schema";
import type { FlowGraph } from "@/domain/flow/node-schema";
import type { ExecutionContext } from "./flow/executors";
import "./flow/executors/register-all";

/** Processa jobs de timeout vencidos (flow_jobs): expira pagamento pendente e retoma o grafo. */
export async function processDueJobs(
  db: DB,
  now: Date = new Date(),
): Promise<{ processed: number }> {
  const due = await db
    .select()
    .from(flowJobs)
    .where(and(eq(flowJobs.status, "pending"), lte(flowJobs.runAt, now)))
    .limit(100);

  const { telegramFor } = await import("@/lib/telegram/client");
  const { getBotDecryptedToken } = await import("@/services/telegram-bot");
  const { walkFrom } = await import("./flow/engine");

  let processed = 0;
  for (const job of due) {
    try {
      // Claim atômico: UPDATE com as mesmas condições que antes eram só lidas via SELECT.
      // Zera waitingFor (só faz sentido com status='waiting') como marcador de "já reivindicado" —
      // se o webhook (resume-payment.ts) já tiver vencido essa corrida e mudado waitingFor antes,
      // esta UPDATE não casa nenhuma linha (WHERE falha) e devolve array vazio, então pulamos o job.
      const [exec] = await db
        .update(flowExecutions)
        .set({ waitingFor: null })
        .where(
          and(
            eq(flowExecutions.id, job.executionId),
            eq(flowExecutions.status, "waiting"),
            eq(flowExecutions.waitingFor, "payment"),
            isNotNull(flowExecutions.currentNodeId),
          ),
        )
        .returning();
      if (exec && exec.currentNodeId) {
        const [version] = await db
          .select()
          .from(flowVersions)
          .where(eq(flowVersions.id, exec.flowVersionId));
        const [contact] = await db
          .select()
          .from(telegramContacts)
          .where(eq(telegramContacts.id, exec.contactId));
        if (version) {
          const graph: FlowGraph = { nodes: version.nodesJson, edges: version.edgesJson };
          const variables = { ...exec.variablesJson };
          variables.payment = {
            ...(variables.payment as Record<string, unknown>),
            status: "expired",
          };
          const { token } = await getBotDecryptedToken(db, exec.botId);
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
      }
    } catch (e) {
      // Isola falha por job (bot deletado, erro de decriptação, erro do executor/Telegram API) para não
      // bloquear o processamento dos demais jobs do batch (head-of-line blocking). Job é marcado 'done'
      // mesmo assim: reprocessar um job "envenenado" a cada tick para sempre é pior do que desistir após
      // uma tentativa — evita um loop infinito de erro consumindo o cron indefinidamente.
      console.error(`[flow-jobs] erro ao processar job ${job.id}:`, e);
    }
    await db.update(flowJobs).set({ status: "done" }).where(eq(flowJobs.id, job.id));
    processed++;
  }
  return { processed };
}
