// src/lib/telegram/mock.test.ts
import { describe, it, expect } from "vitest";
import { createMockTelegram } from "./mock";

describe("createMockTelegram", () => {
  it("registra mensagens enviadas", async () => {
    const tg = createMockTelegram();
    await tg.sendMessage({
      chatId: "1",
      text: "oi",
      buttons: [{ label: "Comprar", value: "buy" }],
    });
    expect(tg.sent).toHaveLength(1);
    expect(tg.sent[0].buttons?.[0].value).toBe("buy");
  });
  it("getMe retorna identidade fake", async () => {
    const tg = createMockTelegram();
    expect((await tg.getMe()).username).toBe("mock_bot");
  });
});
