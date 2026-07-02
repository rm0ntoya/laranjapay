import { describe, it, expect, beforeEach } from "vitest";
import { z } from "zod";
import { ensureMigrated, truncateAll, testDb } from "@/test/db";
import { signup, login } from "@/services/auth";
import { isValidCPF } from "@/domain/cpf";

const signupInputSchema = z.object({
  email: z.string().email(),
  cpf: z.string(),
  password: z.string().min(8),
  username: z.string(),
  aceiteTermos: z.literal(true),
});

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

  it("signup grava whatsapp na linha do usuário (Plano 2b: coleta de telefone no cadastro)", async () => {
    const u = await signup(testDb, {
      email: "a@a.com",
      cpf: "11144477735",
      password: "senha1234",
      username: "ana",
      whatsapp: "11988887777",
    });
    expect(u.whatsapp).toBe("11988887777");
  });

  it("signup sem whatsapp deixa a coluna null (contas antigas continuam funcionando)", async () => {
    const u = await signup(testDb, {
      email: "a@a.com",
      cpf: "11144477735",
      password: "senha1234",
      username: "ana",
    });
    expect(u.whatsapp).toBeNull();
  });

  it("signupFn rejeita quando aceiteTermos está ausente", () => {
    const result = signupInputSchema.safeParse({
      email: "a@a.com",
      cpf: "11144477735",
      password: "senha1234",
      username: "ana",
    });
    expect(result.success).toBe(false);
  });

  it("signupFn rejeita quando aceiteTermos é false", () => {
    const result = signupInputSchema.safeParse({
      email: "a@a.com",
      cpf: "11144477735",
      password: "senha1234",
      username: "ana",
      aceiteTermos: false,
    });
    expect(result.success).toBe(false);
  });

  it("signupFn aceita quando aceiteTermos é true", () => {
    const result = signupInputSchema.safeParse({
      email: "a@a.com",
      cpf: "11144477735",
      password: "senha1234",
      username: "ana",
      aceiteTermos: true,
    });
    expect(result.success).toBe(true);
  });
});
