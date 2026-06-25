import { describe, it, expect } from "vitest";
import { createMockTelegram } from "./mock";
import { withTypingIndicator } from "./typing-decorator";

describe("withTypingIndicator", () => {
  it('dispara sendChatAction "typing" antes de sendMessage', async () => {
    const inner = createMockTelegram();
    const tg = withTypingIndicator(inner);
    await tg.sendMessage({ chatId: "5", text: "oi" });
    expect(inner.chatActions).toEqual([{ chatId: "5", action: "typing" }]);
    expect(inner.sent).toEqual([{ chatId: "5", text: "oi" }]);
  });
  it('dispara "upload_photo" antes de sendPhoto e "upload_video_note" antes de sendVideoNote', async () => {
    const inner = createMockTelegram();
    const tg = withTypingIndicator(inner);
    await tg.sendPhoto({ chatId: "5", photoUrl: "https://x.com/a.jpg" });
    await tg.sendVideoNote({ chatId: "5", videoNoteUrl: "https://x.com/v.mp4" });
    expect(inner.chatActions).toEqual([
      { chatId: "5", action: "upload_photo" },
      { chatId: "5", action: "upload_video_note" },
    ]);
  });
  it("nao quebra o envio se sendChatAction falhar (best-effort)", async () => {
    const inner = createMockTelegram();
    inner.sendChatAction = async () => {
      throw new Error("rate limit");
    };
    const tg = withTypingIndicator(inner);
    await expect(tg.sendMessage({ chatId: "5", text: "oi" })).resolves.toEqual({ messageId: 1 });
  });
  it("preserva propriedades extras do cliente original (arrays de teste)", async () => {
    const inner = createMockTelegram();
    const tg = withTypingIndicator(inner) as typeof inner;
    await tg.sendMessage({ chatId: "5", text: "oi" });
    expect(tg.sent.length).toBe(1);
  });
  it("nao decora metodos sem chat action equivalente (answerCallbackQuery, kickMember)", async () => {
    const inner = createMockTelegram();
    const tg = withTypingIndicator(inner);
    await tg.answerCallbackQuery("q1");
    await tg.kickMember("-100", "1");
    expect(inner.chatActions).toEqual([]);
  });
});
