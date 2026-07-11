import { describe, expect, it } from "vitest";
import { itfBarcodeSvg, renderBoletoHtml, type BoletoTemplateDados } from "./boleto-html";

const dados: BoletoTemplateDados = {
  numeroDocumento: "LP-000451",
  nossoNumero: "000000123456-7",
  dataEmissao: new Date("2026-07-11T12:00:00-03:00"),
  dueDateIso: "2026-07-25",
  valorCents: 149790,
  descricao: "Assinatura Plano Pro",
  instrucoes: ["Após o vencimento, cobrar multa de 2,00%."],
  beneficiarioNome: "LaranjaPay Pagamentos",
  beneficiarioDocumento: "CNPJ 12.345.678/0001-90",
  sacadorNome: "Loja do João",
  sacadorDocumento: "123.456.789-00",
  pagadorNome: "Maria de Souza",
  pagadorDocumento: "987.654.321-00",
  linhaDigitavel: "46191.23450 67890.123457 67890.123457 5 15180000149790",
  codigoBarras: "46195151800001497901234567890123456789012345",
};

describe("itfBarcodeSvg", () => {
  it("gera SVG com barras para código de 44 dígitos", () => {
    const svg = itfBarcodeSvg(dados.codigoBarras);
    // start (2 barras) + 44 dígitos × 5 barras/2 + stop (2 barras)
    expect((svg.match(/<rect/g) ?? []).length).toBe(2 + (44 / 2) * 5 + 2);
  });

  it("rejeita quantidade ímpar de dígitos e não-dígitos", () => {
    expect(() => itfBarcodeSvg("123")).toThrow();
    expect(() => itfBarcodeSvg("12ab")).toThrow();
  });
});

describe("renderBoletoHtml", () => {
  it("inclui dados essenciais", () => {
    const html = renderBoletoHtml(dados);
    expect(html).toContain("46191.23450 67890.123457 67890.123457 5 15180000149790");
    expect(html).toContain("LaranjaPay Pagamentos");
    expect(html).toContain("Maria de Souza");
    expect(html).toContain("Loja do João");
    expect(html).toContain("25/07/2026");
    expect(html).toContain("Asaas IP S.A.");
    expect(html).toContain(">461<");
    expect(html).toContain("<svg");
    expect(html).not.toContain("PAGO");
  });

  it("exibe nosso número como travessão quando ausente", () => {
    const html = renderBoletoHtml({ ...dados, nossoNumero: null });
    expect(html).not.toContain("000000123456-7");
  });

  it("marca d'água PAGO quando pago", () => {
    expect(renderBoletoHtml({ ...dados, pago: true })).toContain("PAGO");
  });

  it("escapa HTML nos campos", () => {
    const html = renderBoletoHtml({ ...dados, pagadorNome: "<script>alert(1)</script>" });
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toContain("&lt;script&gt;");
  });
});
