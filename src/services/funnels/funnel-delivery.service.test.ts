import { describe, it, expect } from "vitest";
import { createMockTelegram } from "@/lib/telegram/mock";
import { entregar } from "./funnel-delivery.service";

describe("funnel-delivery", () => {
  it("entrega link externo", async () => {
    const tg = createMockTelegram();
    await entregar(tg, "5", { type: "external_link", externalUrl: "https://t.me/+vip" }, {});
    expect(tg.sent[0].text).toContain("https://t.me/+vip");
  });
  it("entrega mensagem com variáveis", async () => {
    const tg = createMockTelegram();
    await entregar(tg, "5", { type: "message", message: "Olá {nome}" }, { nome: "Ana" });
    expect(tg.sent[0].text).toBe("Olá Ana");
  });
  it("entrega invite link de grupo", async () => {
    const tg = createMockTelegram();
    await entregar(tg, "5", { type: "telegram_group", inviteLink: "https://t.me/+abc" }, {});
    expect(tg.sent[0].text).toContain("https://t.me/+abc");
  });
  it("entrega de grupo gera link de convite de uso unico quando chatId esta setado", async () => {
    const tg = createMockTelegram();
    await entregar(tg, "5", { type: "telegram_group", chatId: "-100999" }, {});
    expect(tg.inviteLinksCreated).toEqual([{ chatId: "-100999", opts: { memberLimit: 1 } }]);
    expect(tg.sent[0].text).toContain("https://t.me/+mock--100999-1");
  });
  it("cai no fallback estatico se createInviteLink falhar", async () => {
    const tg = createMockTelegram();
    tg.createInviteLink = async () => {
      throw new Error("sem permissao de admin");
    };
    await entregar(
      tg,
      "5",
      { type: "telegram_group", chatId: "-100999", inviteLink: "https://t.me/+estatico" },
      {},
    );
    expect(tg.sent[0].text).toContain("https://t.me/+estatico");
  });
});
