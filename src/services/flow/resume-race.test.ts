import { describe, it, expect, beforeAll, vi } from "vitest";
import { eq } from "drizzle-orm";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  telegramBots,
  flows,
  flowVersions,
  telegramContacts,
  flowExecutions,
  flowJobs,
  cobrancas,
} from "@/db/schema";
import { createMockTelegram } from "@/lib/telegram/mock";
import type { FlowGraph } from "@/domain/flow/node-schema";

// Mock compartilhado: telegramFor é chamado de novo dentro de cada caminho (webhook e cron),
// então sem isso não há como inspecionar `sent` do mock real usado internamente por ambos.
const sharedMock = createMockTelegram();
vi.mock("@/lib/telegram/client", () => ({
  telegramFor: () => sharedMock,
}));

const { resumeAfterPayment } = await import("./resume-payment");
const { processDueJobs } = await import("../flow-jobs");

let cobrancaId: string;
let executionId: string;
const graph: FlowGraph = {
  nodes: [
    { id: "s", type: "trigger_start", name: "start", position: { x: 0, y: 0 }, config: {} },
    {
      id: "wp",
      type: "wait_payment",
      name: "wp",
      position: { x: 1, y: 0 },
      config: { timeoutMinutes: 15 },
    },
    {
      id: "dl",
      type: "deliver_access",
      name: "dl",
      position: { x: 2, y: 0 },
      config: { deliveryType: "fixed_link", link: "https://t.me/+vip" },
    },
    {
      id: "ex",
      type: "send_message",
      name: "ex",
      position: { x: 2, y: 1 },
      config: { text: "PIX expirou" },
    },
  ],
  edges: [
    {
      id: "e1",
      sourceNodeId: "s",
      sourceHandle: "next",
      targetNodeId: "wp",
      targetHandle: "input",
    },
    {
      id: "e2",
      sourceNodeId: "wp",
      sourceHandle: "paid",
      targetNodeId: "dl",
      targetHandle: "input",
    },
    {
      id: "e3",
      sourceNodeId: "wp",
      sourceHandle: "expired",
      targetNodeId: "ex",
      targetHandle: "input",
    },
  ],
};

beforeAll(async () => {
  await ensureMigrated();
  await truncateAll();
  process.env.TELEGRAM_FAKE = "1";
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 9).toString("base64");
  const { encryptSecret } = await import("@/lib/crypto/secret-box");
  const { user: u } = await createUser();
  const [b] = await testDb
    .insert(telegramBots)
    .values({
      userId: u.id,
      name: "B",
      tokenEncrypted: encryptSecret("1:TOK"),
      tokenMask: "****0",
      webhookSecret: "s",
    })
    .returning();
  const [f] = await testDb
    .insert(flows)
    .values({ userId: u.id, botId: b.id, name: "F", status: "published" })
    .returning();
  const [v] = await testDb
    .insert(flowVersions)
    .values({
      flowId: f.id,
      versionNumber: 1,
      status: "published",
      nodesJson: graph.nodes,
      edgesJson: graph.edges,
    })
    .returning();
  const [c] = await testDb
    .insert(telegramContacts)
    .values({ userId: u.id, botId: b.id, telegramUserId: "1", chatId: "1" })
    .returning();
  const [e] = await testDb
    .insert(flowExecutions)
    .values({
      userId: u.id,
      botId: b.id,
      flowId: f.id,
      flowVersionId: v.id,
      contactId: c.id,
      status: "waiting",
      waitingFor: "payment",
      currentNodeId: "wp",
      variablesJson: { payment: { status: "pending" } },
    })
    .returning();
  executionId = e.id;
  const [cob] = await testDb
    .insert(cobrancas)
    .values({
      userId: u.id,
      valorBaseCents: 4990,
      taxaCents: 0,
      liquidoCents: 4990,
      status: "paid",
      expiresAt: new Date(Date.now() + 60000),
      flowExecutionId: e.id,
    })
    .returning();
  cobrancaId = cob.id;
  // Job de timeout já vencido, simulando o cron disparando "ao mesmo tempo" que o webhook.
  await testDb
    .insert(flowJobs)
    .values({ executionId: e.id, kind: "timeout", runAt: new Date(Date.now() - 1000) });
});

describe("race: webhook (resumeAfterPayment) vs cron (processDueJobs) na mesma execução", () => {
  it("só um dos dois caminhos avança o grafo — claim atômico via UPDATE-with-guard fecha a corrida", async () => {
    // Dispara os dois caminhos concorrentes contra a MESMA execução, "ao mesmo tempo".
    const [resumeResult, jobsResult] = await Promise.all([
      resumeAfterPayment(testDb, cobrancaId),
      processDueJobs(testDb),
    ]);
    void resumeResult;
    void jobsResult;

    const [exec] = await testDb
      .select()
      .from(flowExecutions)
      .where(eq(flowExecutions.id, executionId));

    // A execução deve ter avançado por exatamente um dos dois ramos (paid -> deliver_access
    // OU expired -> send_message), nunca os dois. Provamos isso pela contagem de mensagens
    // enviadas ao mock compartilhado: cada ramo manda exatamente 1 mensagem: dupla-execução
    // mandaria 2.
    expect(exec.status).toBe("completed");
    expect(sharedMock.sent.length).toBe(1);
  });
});
