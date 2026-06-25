import type {
  TelegramClient,
  ChatAction,
  SendMessageInput,
  SendPhotoInput,
  SendVideoInput,
  SendAudioInput,
  SendVoiceInput,
  SendVideoNoteInput,
  SendDocumentInput,
} from "./types";

async function notify(tg: TelegramClient, chatId: string, action: ChatAction): Promise<void> {
  try {
    await tg.sendChatAction(chatId, action);
  } catch {
    // best-effort — nunca bloqueia o envio real por causa do indicador de digitando
  }
}

/**
 * Decora um TelegramClient pra disparar `sendChatAction` (digitando/enviando foto/etc)
 * automaticamente antes de cada envio. Aplicado uma única vez em `telegramFor()` —
 * nenhum call site de envio precisa mudar.
 */
export function withTypingIndicator(tg: TelegramClient): TelegramClient {
  return {
    ...tg,
    async sendMessage(i: SendMessageInput) {
      await notify(tg, i.chatId, "typing");
      return tg.sendMessage(i);
    },
    async sendPhoto(i: SendPhotoInput) {
      await notify(tg, i.chatId, "upload_photo");
      return tg.sendPhoto(i);
    },
    async sendVideo(i: SendVideoInput) {
      await notify(tg, i.chatId, "upload_video");
      return tg.sendVideo(i);
    },
    async sendAudio(i: SendAudioInput) {
      await notify(tg, i.chatId, "upload_voice");
      return tg.sendAudio(i);
    },
    async sendVoice(i: SendVoiceInput) {
      await notify(tg, i.chatId, "record_voice");
      return tg.sendVoice(i);
    },
    async sendVideoNote(i: SendVideoNoteInput) {
      await notify(tg, i.chatId, "upload_video_note");
      return tg.sendVideoNote(i);
    },
    async sendDocument(i: SendDocumentInput) {
      await notify(tg, i.chatId, "upload_document");
      return tg.sendDocument(i);
    },
  };
}
