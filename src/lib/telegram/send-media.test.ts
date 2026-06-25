import { describe, it, expect } from "vitest";
import { createMockTelegram } from "./mock";
import { sendMediaAssets } from "./send-media";
import type { MediaAsset } from "@/domain/funnel/config-types";

function asset(type: MediaAsset["type"], url = "https://x.com/a"): MediaAsset {
  return { id: "m1", type, url, caption: "legenda" };
}

describe("sendMediaAssets", () => {
  it("despacha image -> sendPhoto", async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, "5", [asset("image")]);
    expect(tg.photos).toEqual([{ chatId: "5", photoUrl: "https://x.com/a", caption: "legenda" }]);
  });
  it("despacha video -> sendVideo", async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, "5", [asset("video")]);
    expect(tg.videos).toEqual([{ chatId: "5", videoUrl: "https://x.com/a", caption: "legenda" }]);
  });
  it("despacha audio -> sendAudio", async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, "5", [asset("audio")]);
    expect(tg.audios).toEqual([{ chatId: "5", audioUrl: "https://x.com/a", caption: "legenda" }]);
  });
  it("despacha voice -> sendVoice", async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, "5", [asset("voice")]);
    expect(tg.voices).toEqual([{ chatId: "5", voiceUrl: "https://x.com/a", caption: "legenda" }]);
  });
  it("despacha video_note -> sendVideoNote (sem caption, API nao suporta)", async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, "5", [asset("video_note")]);
    expect(tg.videoNotes).toEqual([{ chatId: "5", videoNoteUrl: "https://x.com/a" }]);
  });
  it("despacha document -> sendDocument", async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, "5", [asset("document")]);
    expect(tg.documents).toEqual([
      { chatId: "5", documentUrl: "https://x.com/a", caption: "legenda" },
    ]);
  });
  it("ignora itens sem url", async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, "5", [{ id: "m1", type: "image", url: "" }]);
    expect(tg.photos).toEqual([]);
  });
  it("envia múltiplos itens em ordem", async () => {
    const tg = createMockTelegram();
    await sendMediaAssets(tg, "5", [
      asset("image", "https://x.com/1"),
      asset("video", "https://x.com/2"),
    ]);
    expect(tg.photos.length).toBe(1);
    expect(tg.videos.length).toBe(1);
  });
});
