import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import { telegramBots } from "@/db/schema";
import { criarFunnel } from "./funnel.service";
import { atualizarConfig, vincularBot, listarBotsDoFunnel } from "./funnel-config.service";
import { defaultFunnelConfig } from "@/domain/funnel/config-schema";

let userId: string;
let funnelId: string;
beforeAll(async () => {
  await ensureMigrated();
});
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser();
  userId = user.id;
  funnelId = (await criarFunnel(testDb, { userId, name: "F" })).id;
});

async function makeBot() {
  const [b] = await testDb
    .insert(telegramBots)
    .values({ userId, name: "B", tokenEncrypted: "x", tokenMask: "****0", webhookSecret: "s" })
    .returning();
  return b.id;
}

describe("funnel-config.service", () => {
  it("atualizarConfig grava config válida", async () => {
    const cfg = defaultFunnelConfig();
    cfg.welcome.message = "Olá!";
    const f = await atualizarConfig(testDb, userId, funnelId, cfg);
    expect(f.configJson.welcome.message).toBe("Olá!");
  });
  it("atualizarConfig rejeita config inválida", async () => {
    const bad = {
      ...defaultFunnelConfig(),
      plans: Array.from({ length: 11 }, (_, i) => ({ id: `p${i}` })),
    } as never;
    await expect(atualizarConfig(testDb, userId, funnelId, bad)).rejects.toThrow();
  });
  it("vincularBot insere e sincroniza linkedBotIds", async () => {
    const botId = await makeBot();
    await vincularBot(testDb, userId, funnelId, botId);
    expect(await listarBotsDoFunnel(testDb, userId, funnelId)).toContain(botId);
  });
  it("vincularBot recusa o 6º bot", async () => {
    const cfg = defaultFunnelConfig();
    cfg.bots.linkedBotIds = ["1", "2", "3", "4", "5"];
    await atualizarConfig(testDb, userId, funnelId, cfg);
    const botId = await makeBot();
    await expect(vincularBot(testDb, userId, funnelId, botId)).rejects.toThrow();
  });
});
