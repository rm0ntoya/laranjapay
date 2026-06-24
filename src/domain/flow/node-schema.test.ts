import { describe, it, expect } from "vitest";
import { validateNodeConfig } from "./node-schema";

describe("validateNodeConfig", () => {
  it("aceita send_message válido com botões", () => {
    const r = validateNodeConfig("send_message", {
      text: "Olá {{telegram.first_name}}",
      buttons: [{ label: "Comprar", value: "buy" }],
    });
    expect(r.success).toBe(true);
  });
  it("rejeita send_message sem texto", () => {
    expect(validateNodeConfig("send_message", { buttons: [] }).success).toBe(false);
  });
  it("create_pix_payment exige productId e expiresInMinutes>0", () => {
    expect(
      validateNodeConfig("create_pix_payment", { productId: "x", expiresInMinutes: 15 }).success,
    ).toBe(true);
    expect(validateNodeConfig("create_pix_payment", { expiresInMinutes: 0 }).success).toBe(false);
  });
  it("tipo desconhecido falha", () => {
    expect(validateNodeConfig("nope" as never, {}).success).toBe(false);
  });
});
