import { describe, expect, it } from "vitest";
import { fmtBRL, parseCentavos } from "./fee-utils";

describe("fmtBRL", () => {
  it("formata com 2 casas e vírgula", () => {
    expect(fmtBRL(1234.5)).toBe("1.234,50");
    expect(fmtBRL(0)).toBe("0,00");
  });
});

describe("parseCentavos", () => {
  it("extrai dígitos", () => {
    expect(parseCentavos("1.234,50")).toBe(123450);
    expect(parseCentavos("abc")).toBe(0);
    expect(parseCentavos("")).toBe(0);
  });
  it("limita a 9 dígitos", () => {
    expect(parseCentavos("12345678901234")).toBe(123456789);
  });
});
