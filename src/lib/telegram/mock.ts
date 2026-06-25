import type { TelegramClient, SendMessageInput, SendPhotoInput } from "./types";

/** Cliente Telegram determinístico para testes — não faz rede; acumula o que "enviaria". */
export function createMockTelegram(): TelegramClient & {
  sent: SendMessageInput[];
  photos: SendPhotoInput[];
  inviteLinksCreated: { chatId: string; opts?: { memberLimit?: number; expireUnixSeconds?: number } }[];
  kicked: { chatId: string; telegramUserId: string }[];
} {
  const sent: SendMessageInput[] = [];
  const photos: SendPhotoInput[] = [];
  const inviteLinksCreated: { chatId: string; opts?: { memberLimit?: number; expireUnixSeconds?: number } }[] = [];
  const kicked: { chatId: string; telegramUserId: string }[] = [];
  let n = 0;
  return {
    sent,
    photos,
    inviteLinksCreated,
    kicked,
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
    async createInviteLink(chatId, opts) {
      inviteLinksCreated.push({ chatId, opts });
      return { inviteLink: `https://t.me/+mock-${chatId}-${inviteLinksCreated.length}` };
    },
    async kickMember(chatId, telegramUserId) {
      kicked.push({ chatId, telegramUserId });
    },
  };
}
