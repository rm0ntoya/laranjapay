import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  criarFunnel,
  listarFunnels,
  obterFunnel,
  atualizarStatus,
  duplicarFunnel,
} from "./funnel.service";

let userId: string;
beforeAll(async () => {
  await ensureMigrated();
});
beforeEach(async () => {
  await truncateAll();
  const { user } = await createUser();
  userId = user.id;
});

describe("funnel.service", () => {
  it("cria funil com config default e status draft", async () => {
    const f = await criarFunnel(testDb, { userId, name: "Funil VIP" });
    expect(f.status).toBe("draft");
    expect(f.configJson.version).toBe(1);
    expect(f.configJson.plans).toEqual([]);
  });
  it("lista e obtém respeitando o tenant", async () => {
    const f = await criarFunnel(testDb, { userId, name: "A" });
    expect((await listarFunnels(testDb, userId)).length).toBe(1);
    expect((await obterFunnel(testDb, userId, f.id)).id).toBe(f.id);
  });
  it("obterFunnel de outro dono lança", async () => {
    const f = await criarFunnel(testDb, { userId, name: "A" });
    const { user: other } = await createUser();
    await expect(obterFunnel(testDb, other.id, f.id)).rejects.toThrow();
  });
  it("atualiza status", async () => {
    const f = await criarFunnel(testDb, { userId, name: "A" });
    expect((await atualizarStatus(testDb, userId, f.id, "active")).status).toBe("active");
  });
  it("duplica clonando a config", async () => {
    const f = await criarFunnel(testDb, { userId, name: "A" });
    const dup = await duplicarFunnel(testDb, userId, f.id);
    expect(dup.id).not.toBe(f.id);
    expect(dup.status).toBe("draft");
    expect(dup.configJson).toEqual(f.configJson);
  });
  it('funil novo nasce com aiModeEnabled=false e aiApiKeyEncrypted=null', async () => {
    const { user } = await createUser();
    const f = await criarFunnel(testDb, { userId: user.id, name: 'Teste IA' });
    expect(f.aiModeEnabled).toBe(false);
    expect(f.aiApiKeyEncrypted).toBeNull();
  });
});
