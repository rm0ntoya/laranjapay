// src/domain/funnel/variables.test.ts
import { describe, it, expect } from "vitest";
import { renderVars, saudacao } from "./variables";

describe("renderVars", () => {
  it("substitui {nome} e {bot.nome}", () => {
    expect(renderVars("Olá {nome}, do bot {bot.nome}", { nome: "Ana", "bot.nome": "VIP" })).toBe(
      "Olá Ana, do bot VIP",
    );
  });
  it("chave ausente vira vazio", () => {
    expect(renderVars("x{nao_existe}y", {})).toBe("xy");
  });
  it("saudacao retorna por faixa de hora", () => {
    expect(saudacao(new Date("2026-01-01T09:00:00"))).toBe("Bom dia");
    expect(saudacao(new Date("2026-01-01T15:00:00"))).toBe("Boa tarde");
    expect(saudacao(new Date("2026-01-01T21:00:00"))).toBe("Boa noite");
  });
});
