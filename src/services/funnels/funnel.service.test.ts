import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { createUser } from "@/test/factories";
import {
  criarFunnel,
  listarFunnels,
  obterFunnel,
  atualizarStatus,
  duplicarFunnel,
  setAiModeEnabled,
  setAiApiKey,
  toClientFunnel,
} from "./funnel.service";

let userId: string;
beforeAll(async () => {
  await ensureMigrated();
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 4).toString("base64");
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

describe('Modo IA — ativação e chave', () => {
  it('setAiModeEnabled liga/desliga o toggle sem tocar em configJson', async () => {
    const { user } = await createUser();
    const f = await criarFunnel(testDb, { userId: user.id, name: 'Teste' });
    const updated = await setAiModeEnabled(testDb, user.id, f.id, true);
    expect(updated.aiModeEnabled).toBe(true);
    expect(updated.configJson).toEqual(f.configJson);
  });

  it('setAiApiKey criptografa a chave; não aceita string vazia', async () => {
    const { user } = await createUser();
    const f = await criarFunnel(testDb, { userId: user.id, name: 'Teste' });
    const updated = await setAiApiKey(testDb, user.id, f.id, 'sk-or-v1-abc123');
    expect(updated.aiApiKeyEncrypted).not.toBeNull();
    expect(updated.aiApiKeyEncrypted).not.toContain('sk-or-v1-abc123');
    await expect(setAiApiKey(testDb, user.id, f.id, '')).rejects.toMatchObject({ code: 'INVALID_API_KEY' });
  });

  it('toClientFunnel nunca expõe aiApiKeyEncrypted, só aiApiKeyConfigured', async () => {
    const { user } = await createUser();
    const f = await criarFunnel(testDb, { userId: user.id, name: 'Teste' });
    const withKey = await setAiApiKey(testDb, user.id, f.id, 'sk-or-v1-abc123');
    const client = toClientFunnel(withKey);
    expect(client).not.toHaveProperty('aiApiKeyEncrypted');
    expect(client.aiApiKeyConfigured).toBe(true);
    const clientNoKey = toClientFunnel(f);
    expect(clientNoKey.aiApiKeyConfigured).toBe(false);
  });
});
