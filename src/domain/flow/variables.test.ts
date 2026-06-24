import { describe, it, expect } from "vitest";
import { resolveVariables } from "./variables";

describe("resolveVariables", () => {
  it("substitui caminho com ponto", () => {
    const out = resolveVariables("Olá {{telegram.first_name}}!", {
      telegram: { first_name: "Ana" },
    });
    expect(out).toBe("Olá Ana!");
  });
  it("deixa placeholder desconhecido como string vazia", () => {
    expect(resolveVariables("x{{nao.existe}}y", {})).toBe("xy");
  });
  it("tolera espaços dentro das chaves", () => {
    expect(
      resolveVariables("{{ payment.pix_copy_paste }}", { payment: { pix_copy_paste: "PIX123" } }),
    ).toBe("PIX123");
  });
  it("converte número para string", () => {
    expect(resolveVariables("R$ {{product.price}}", { product: { price: 49.9 } })).toBe("R$ 49.9");
  });
});
