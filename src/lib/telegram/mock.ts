import type {
  TelegramClient,
  SendMessageInput,
  SendPhotoInput,
  SendVideoInput,
  SendAudioInput,
  SendVoiceInput,
  SendVideoNoteInput,
  SendDocumentInput,
  ChatAction,
} from "./types";

/** Cliente Telegram determinístico para testes — não faz rede; acumula o que "enviaria". */
export function createMockTelegram(): TelegramClient & {
  sent: SendMessageInput[];
  photos: SendPhotoInput[];
  videos: SendVideoInput[];
  audios: SendAudioInput[];
  voices: SendVoiceInput[];
  videoNotes: SendVideoNoteInput[];
  documents: SendDocumentInput[];
  chatActions: { chatId: string; action: ChatAction }[];
  inviteLinksCreated: {
    chatId: string;
    opts?: { memberLimit?: number; expireUnixSeconds?: number };
  }[];
  kicked: { chatId: string; telegramUserId: string }[];
} {
  const sent: SendMessageInput[] = [];
  const photos: SendPhotoInput[] = [];
  const videos: SendVideoInput[] = [];
  const audios: SendAudioInput[] = [];
  const voices: SendVoiceInput[] = [];
  const videoNotes: SendVideoNoteInput[] = [];
  const documents: SendDocumentInput[] = [];
  const chatActions: { chatId: string; action: ChatAction }[] = [];
  const inviteLinksCreated: {
    chatId: string;
    opts?: { memberLimit?: number; expireUnixSeconds?: number };
  }[] = [];
  const kicked: { chatId: string; telegramUserId: string }[] = [];
  let n = 0;
  return {
    sent,
    photos,
    videos,
    audios,
    voices,
    videoNotes,
    documents,
    chatActions,
    inviteLinksCreated,
    kicked,
    async getMe() {
      return { id: 42, username: "mock_bot", firstName: "Mock" };
    },
    async setWebhook() {},
    async sendMessage(i) {
      sent.push(i);
      return { messageId: ++n };
    },
    async sendPhoto(i) {
      photos.push(i);
      return { messageId: ++n };
    },
    async sendVideo(i) {
      videos.push(i);
      return { messageId: ++n };
    },
    async sendAudio(i) {
      audios.push(i);
      return { messageId: ++n };
    },
    async sendVoice(i) {
      voices.push(i);
      return { messageId: ++n };
    },
    async sendVideoNote(i) {
      videoNotes.push(i);
      return { messageId: ++n };
    },
    async sendDocument(i) {
      documents.push(i);
      return { messageId: ++n };
    },
    async sendChatAction(chatId, action) {
      chatActions.push({ chatId, action });
    },
    async answerCallbackQuery() {},
    async createInviteLink(chatId, opts) {
      inviteLinksCreated.push({ chatId, opts });
      return { inviteLink: `https://t.me/+mock-${chatId}-${inviteLinksCreated.length}` };
    },
    async kickMember(chatId, telegramUserId) {
      kicked.push({ chatId, telegramUserId });
    },
    async getChatMember(_chatId, _userId) {
      return { status: "administrator", canInviteUsers: true, canRestrictMembers: true };
    },
  };
}
