import { describe, it, expect, beforeEach } from "vitest";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { signup, login } from "@/services/auth";
import { isValidCPF } from "@/domain/cpf";

beforeEach(async () => {
  await ensureMigrated();
  await truncateAll();
});

describe("auth backend (via service used by server fns)", () => {
  it("CPF de teste é válido", () => {
    expect(isValidCPF("11144477735")).toBe(true);
  });

  it("signup cria usuário; login confere", async () => {
    await signup(testDb, {
      email: "a@a.com",
      cpf: "11144477735",
      password: "senha1234",
      username: "ana",
    });
    const u = await login(testDb, "a@a.com", "senha1234");
    expect(u).not.toBeNull();
  });

  it("login com senha errada retorna null", async () => {
    await signup(testDb, {
      email: "a@a.com",
      cpf: "11144477735",
      password: "senha1234",
      username: "ana",
    });
    expect(await login(testDb, "a@a.com", "errada999")).toBeNull();
  });
});
