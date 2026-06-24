import { describe, it, expect, beforeAll } from "vitest";
import { encryptSecret, decryptSecret, maskToken } from "./secret-box";

beforeAll(() => {
  // 32 bytes base64 determinístico para teste
  process.env.TOKEN_ENC_KEY = Buffer.alloc(32, 7).toString("base64");
});

describe("secret-box", () => {
  it("round-trips um segredo", () => {
    const plain = "123456:ABC-DEF_botFatherToken";
    const boxed = encryptSecret(plain);
    expect(boxed).not.toContain(plain);
    expect(boxed.startsWith("v1.")).toBe(true);
    expect(decryptSecret(boxed)).toBe(plain);
  });
  it("gera IV diferente a cada chamada (não determinístico)", () => {
    expect(encryptSecret("x")).not.toBe(encryptSecret("x"));
  });
  it("rejeita ciphertext adulterado (auth tag GCM)", () => {
    const boxed = encryptSecret("segredo");
    const parts = boxed.split(".");
    parts[3] = Buffer.from("adulterado").toString("base64");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });
  it("maskToken mostra só os últimos 4", () => {
    expect(maskToken("123456:ABCDEFG1234")).toBe("****1234");
  });
});
