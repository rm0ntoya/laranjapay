// src/lib/telegram/normalize.test.ts
import { describe, it, expect } from "vitest";
import { normalizeUpdate } from "./normalize";

describe("normalizeUpdate", () => {
  it("/start com parâmetro vira kind=start com startParameter", () => {
    const ev = normalizeUpdate({
      update_id: 1,
      message: {
        message_id: 10,
        text: "/start aff_123",
        chat: { id: 555 },
        from: {
          id: 999,
          first_name: "Ana",
          last_name: "Silva",
          username: "ana",
          language_code: "pt-br",
        },
      },
    });
    expect(ev).toMatchObject({
      kind: "start",
      telegramUserId: "999",
      chatId: "555",
      firstName: "Ana",
      startParameter: "aff_123",
      text: "/start aff_123",
    });
  });
  it("mensagem comum vira kind=message", () => {
    const ev = normalizeUpdate({
      update_id: 2,
      message: { message_id: 11, text: "oi", chat: { id: 1 }, from: { id: 2, first_name: "Jo" } },
    });
    expect(ev?.kind).toBe("message");
    expect(ev?.text).toBe("oi");
  });
  it("callback_query vira kind=callback_query com callbackData", () => {
    const ev = normalizeUpdate({
      update_id: 3,
      callback_query: {
        id: "cbq1",
        data: "buy",
        message: { chat: { id: 7 } },
        from: { id: 8, first_name: "X" },
      },
    });
    expect(ev).toMatchObject({
      kind: "callback_query",
      callbackData: "buy",
      callbackQueryId: "cbq1",
      chatId: "7",
    });
  });
  it("update irrelevante retorna null", () => {
    expect(normalizeUpdate({ update_id: 4 })).toBeNull();
  });
});
