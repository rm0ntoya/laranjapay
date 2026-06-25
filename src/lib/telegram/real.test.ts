import { describe, it, expect, vi, afterEach } from "vitest";
import { createRealTelegram } from "./real";

afterEach(() => vi.restoreAllMocks());

function stubFetch(json: unknown, ok = true) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ ok, result: json, description: ok ? undefined : "boom" }), {
      status: 200,
    }),
  );
}

describe("createRealTelegram", () => {
  it("getMe parseia o result", async () => {
    stubFetch({ id: 7, username: "real_bot", first_name: "Real" });
    const tg = createRealTelegram("TOK");
    expect(await tg.getMe()).toEqual({ id: 7, username: "real_bot", firstName: "Real" });
  });
  it("sendMessage monta inline_keyboard a partir de buttons", async () => {
    const spy = stubFetch({ message_id: 99 });
    const tg = createRealTelegram("TOK");
    await tg.sendMessage({
      chatId: "5",
      text: "oi",
      buttons: [{ label: "Comprar", value: "buy" }],
    });
    const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
    expect(body.reply_markup.inline_keyboard[0][0]).toEqual({
      text: "Comprar",
      callback_data: "buy",
    });
  });
  it("cada botao fica em sua propria linha do teclado (1 por linha, nao lado a lado)", async () => {
    const spy = stubFetch({ message_id: 100 });
    const tg = createRealTelegram("TOK");
    await tg.sendMessage({
      chatId: "5",
      text: "Escolha seu plano:",
      buttons: [
        { label: "1 Dia — R$ 9,90", value: "plan:a" },
        { label: "7 Dias — R$ 14,90", value: "plan:b" },
        { label: "30 Dias — R$ 25,90", value: "plan:c" },
      ],
    });
    const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
    expect(body.reply_markup.inline_keyboard).toEqual([
      [{ text: "1 Dia — R$ 9,90", callback_data: "plan:a" }],
      [{ text: "7 Dias — R$ 14,90", callback_data: "plan:b" }],
      [{ text: "30 Dias — R$ 25,90", callback_data: "plan:c" }],
    ]);
  });
  it("lança quando a API responde ok:false", async () => {
    stubFetch(null, false);
    await expect(createRealTelegram("TOK").getMe()).rejects.toThrow("boom");
  });
});
