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
  cobrancas,
} from "@/db/schema";
import { createMockTelegram } from "@/lib/telegram/mock";
import type { FlowGraph } from "@/domain/flow/node-schema";

// Mock compartilhado: telegramFor é chamado de novo dentro de cada resumeAfterPayment(),
// então sem isso não há como inspecionar `sent` do mock real usado internamente.
// Forçar telegramFor a sempre devolver a MESMA instância deixa o teste observar
// diretamente quantas vezes sendMessage foi chamado entre as duas chamadas.
const sharedMock = createMockTelegram();
vi.mock("@/lib/telegram/client", () => ({
  telegramFor: () => sharedMock,
}));

const { resumeAfterPayment } = await import("./resume-payment");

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
  ],
};

beforeAll(async () => {
  await ensureMigrated();
  await truncateAll();
  process.env.TELEGRAM_FAKE = "1";
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 4).toString("base64");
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
});

describe("resumeAfterPayment", () => {
  it("retoma, entrega e completa; idempotente na 2ª chamada", async () => {
    await resumeAfterPayment(testDb, cobrancaId);
    const [e1] = await testDb
      .select()
      .from(flowExecutions)
      .where(eq(flowExecutions.id, executionId));
    expect(e1.status).toBe("completed");
    // 2ª chamada não deve reabrir/reprocessar
    await resumeAfterPayment(testDb, cobrancaId);
    const [e2] = await testDb
      .select()
      .from(flowExecutions)
      .where(eq(flowExecutions.id, executionId));
    expect(e2.status).toBe("completed");
    // Prova direta: a mensagem de entrega (deliver_access) foi enviada UMA única vez,
    // mesmo com duas chamadas a resumeAfterPayment (webhook PENDING + COMPLETE do GGPix).
    expect(sharedMock.sent.length).toBe(1);
  });
});
