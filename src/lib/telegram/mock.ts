import type { TelegramClient, SendMessageInput, SendPhotoInput } from "./types";

/** Cliente Telegram determinístico para testes — não faz rede; acumula o que "enviaria". */
export function createMockTelegram(): TelegramClient & {
  sent: SendMessageInput[];
  photos: SendPhotoInput[];
} {
  const sent: SendMessageInput[] = [];
  const photos: SendPhotoInput[] = [];
  let n = 0;
  return {
    sent,
    photos,
    async getMe() {
      return { id: 42, username: "mock_bot", firstName: "Mock" };
    },
    async setWebhook() {
      /* no-op */
    },
    async sendMessage(i) {
      sent.push(i);
      return { messageId: ++n };
    },
    async sendPhoto(i) {
      photos.push(i);
      return { messageId: ++n };
    },
    async answerCallbackQuery() {
      /* no-op */
    },
  };
}
