import { describe, expect, it } from "vitest";
import {
  formatarLinhaDigitavel,
  linhaDigitavelParaCodigoBarras,
  modulo10,
} from "./linha-digitavel";

// Par válido (DVs módulo-10/11 calculados): banco 461, R$ 1.497,90, fator 1518.
const LINHA = "46191.23450 67890.123457 67890.123457 5 15180000149790";
const BARRAS = "46195151800001497901234567890123456789012345";

describe("modulo10", () => {
  it("calcula DV FEBRABAN", () => {
    expect(modulo10("461912345")).toBe(0);
    expect(modulo10("6789012345")).toBe(7);
  });
});

describe("linhaDigitavelParaCodigoBarras", () => {
  it("reconstrói o código de barras de 44 dígitos", () => {
    expect(linhaDigitavelParaCodigoBarras(LINHA)).toBe(BARRAS);
  });

  it("aceita linha sem máscara", () => {
    expect(linhaDigitavelParaCodigoBarras(LINHA.replace(/\D/g, ""))).toBe(BARRAS);
  });

  it("rejeita linha com tamanho errado", () => {
    expect(linhaDigitavelParaCodigoBarras("1234")).toBeNull();
  });

  it("rejeita DV de campo inválido", () => {
    const corrompida = LINHA.replace("46191.23450", "46191.23451");
    expect(linhaDigitavelParaCodigoBarras(corrompida)).toBeNull();
  });
});

describe("formatarLinhaDigitavel", () => {
  it("aplica a máscara padrão", () => {
    expect(formatarLinhaDigitavel(LINHA.replace(/\D/g, ""))).toBe(
      "46191.23450 67890.123457 67890.123457 5 15180000149790",
    );
  });

  it("devolve entrada intacta quando não tem 47 dígitos", () => {
    expect(formatarLinhaDigitavel("abc")).toBe("abc");
  });
});
