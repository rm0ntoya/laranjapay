import { describe, it, expect, vi, afterEach } from "vitest";
import { createRealTelegram } from "./real";

afterEach(() => vi.restoreAllMocks());

function stubFetch(json: unknown, ok = true) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(
    async () =>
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
  it("createInviteLink chama createChatInviteLink com member_limit e retorna o link", async () => {
    const spy = stubFetch({ invite_link: "https://t.me/+abc123" });
    const tg = createRealTelegram("TOK");
    const r = await tg.createInviteLink("-100123", { memberLimit: 1 });
    expect(r.inviteLink).toBe("https://t.me/+abc123");
    const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toEqual({ chat_id: "-100123", member_limit: 1 });
    expect(spy.mock.calls[0][0] as string).toContain("createChatInviteLink");
  });
  it("kickMember bane e desbane o membro (kick sem ban permanente)", async () => {
    const spy = stubFetch(true);
    const tg = createRealTelegram("TOK");
    await tg.kickMember("-100123", "999");
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[0][0] as string).toContain("banChatMember");
    expect(spy.mock.calls[1][0] as string).toContain("unbanChatMember");
    const banBody = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
    expect(banBody).toEqual({ chat_id: "-100123", user_id: "999" });
  });
  it("sendVideo chama sendVideo da Bot API", async () => {
    const spy = stubFetch({ message_id: 1 });
    const tg = createRealTelegram("TOK");
    await tg.sendVideo({ chatId: "5", videoUrl: "https://x.com/v.mp4", caption: "oi" });
    expect(spy.mock.calls[0][0] as string).toContain("/sendVideo");
    const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toEqual({
      chat_id: "5",
      video: "https://x.com/v.mp4",
      caption: "oi",
      reply_markup: undefined,
    });
  });
  it("sendVoice chama sendVoice da Bot API", async () => {
    const spy = stubFetch({ message_id: 1 });
    const tg = createRealTelegram("TOK");
    await tg.sendVoice({ chatId: "5", voiceUrl: "https://x.com/a.ogg" });
    expect(spy.mock.calls[0][0] as string).toContain("/sendVoice");
  });
  it("sendVideoNote chama sendVideoNote da Bot API (sem caption)", async () => {
    const spy = stubFetch({ message_id: 1 });
    const tg = createRealTelegram("TOK");
    await tg.sendVideoNote({ chatId: "5", videoNoteUrl: "https://x.com/n.mp4" });
    expect(spy.mock.calls[0][0] as string).toContain("/sendVideoNote");
    const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toEqual({ chat_id: "5", video_note: "https://x.com/n.mp4" });
  });
  it("sendDocument chama sendDocument da Bot API", async () => {
    const spy = stubFetch({ message_id: 1 });
    const tg = createRealTelegram("TOK");
    await tg.sendDocument({ chatId: "5", documentUrl: "https://x.com/d.pdf" });
    expect(spy.mock.calls[0][0] as string).toContain("/sendDocument");
  });
  it("sendChatAction chama sendChatAction da Bot API", async () => {
    const spy = stubFetch(true);
    const tg = createRealTelegram("TOK");
    await tg.sendChatAction("5", "typing");
    expect(spy.mock.calls[0][0] as string).toContain("/sendChatAction");
    const body = JSON.parse((spy.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toEqual({ chat_id: "5", action: "typing" });
  });
  it("getChatMember chama getChatMember da Bot API e mapeia o status", async () => {
    stubFetch({ status: "administrator", can_invite_users: true, can_restrict_members: true });
    const tg = createRealTelegram("TOK");
    const r = await tg.getChatMember("-100123", "999");
    expect(r).toEqual({ status: "administrator", canInviteUsers: true, canRestrictMembers: true });
  });
});
