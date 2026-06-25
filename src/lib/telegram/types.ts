/** Evento normalizado de um Update do Telegram Bot API. */
export type NormalizedEvent = {
  kind: "start" | "message" | "callback_query";
  telegramUserId: string;
  chatId: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  languageCode: string | null;
  text: string | null;
  startParameter: string | null;
  callbackData: string | null;
  callbackQueryId: string | null;
};

/** Input para enviar uma mensagem de texto. */
export type SendMessageInput = {
  chatId: string;
  text: string;
  buttons?: { label: string; value: string }[];
  parseMode?: "HTML" | "MarkdownV2";
};

/** Input para enviar uma foto. */
export type SendPhotoInput = {
  chatId: string;
  photoUrl: string;
  caption?: string;
  buttons?: { label: string; value: string }[];
};

/** Resposta de enviar mensagem. */
export type SendMessageResponse = {
  messageId: number;
};

/** Resposta de enviar foto. */
export type SendPhotoResponse = {
  messageId: number;
};

/** Identidade do bot. */
export type BotMe = {
  id: number;
  username: string;
  firstName: string;
};

/** Cliente Telegram para enviar mensagens e fotos, gerenciar webhook. */
export interface TelegramClient {
  getMe(): Promise<BotMe>;
  setWebhook(url: string, secretToken?: string): Promise<void>;
  sendMessage(input: SendMessageInput): Promise<SendMessageResponse>;
  sendPhoto(input: SendPhotoInput): Promise<SendPhotoResponse>;
  answerCallbackQuery(callbackQueryId: string, text?: string): Promise<void>;
  createInviteLink(
    chatId: string,
    opts?: { memberLimit?: number; expireUnixSeconds?: number },
  ): Promise<{ inviteLink: string }>;
  kickMember(chatId: string, telegramUserId: string): Promise<void>;
}
