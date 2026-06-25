import type { TelegramClient } from "./types";
import type { MediaAsset } from "@/domain/funnel/config-types";

/**
 * Envia uma lista de MediaAsset despachando pro método certo do TelegramClient por `type`.
 * Único ponto de envio de mídia do funil — reaproveitado em boas-vindas, order bump,
 * templates de pagamento, sequências de upsell/downsell e entrega de produto.
 */
export async function sendMediaAssets(
  tg: TelegramClient,
  chatId: string,
  media: MediaAsset[],
): Promise<void> {
  for (const m of media) {
    if (!m.url) continue;
    const caption = m.caption ?? undefined;
    switch (m.type) {
      case "image":
        await tg.sendPhoto({ chatId, photoUrl: m.url, caption });
        break;
      case "video":
        await tg.sendVideo({ chatId, videoUrl: m.url, caption });
        break;
      case "audio":
        await tg.sendAudio({ chatId, audioUrl: m.url, caption });
        break;
      case "voice":
        await tg.sendVoice({ chatId, voiceUrl: m.url, caption });
        break;
      case "video_note":
        await tg.sendVideoNote({ chatId, videoNoteUrl: m.url });
        break;
      case "document":
        await tg.sendDocument({ chatId, documentUrl: m.url, caption });
        break;
    }
  }
}
