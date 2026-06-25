import type { TelegramClient, SendMessageInput, SendPhotoInput } from "./types";

const API = "https://api.telegram.org";

function inlineKeyboard(buttons?: { label: string; value: string }[]) {
  if (!buttons?.length) return undefined;
  return { inline_keyboard: buttons.map((b) => [{ text: b.label, callback_data: b.value }]) };
}

/** Adapter real da Telegram Bot API. Egress direto (Telegram não exige IP whitelist). */
export function createRealTelegram(token: string): TelegramClient {
  async function call<T>(method: string, payload: Record<string, unknown>): Promise<T> {
    const res = await fetch(`${API}/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await res.json()) as { ok: boolean; result: T; description?: string };
    if (!json.ok) throw new Error(json.description ?? `telegram ${method} falhou`);
    return json.result;
  }
  return {
    async getMe() {
      const r = await call<{ id: number; username: string; first_name: string }>("getMe", {});
      return { id: r.id, username: r.username, firstName: r.first_name };
    },
    async setWebhook(url, secretToken) {
      await call("setWebhook", {
        url,
        secret_token: secretToken,
        allowed_updates: ["message", "callback_query", "my_chat_member"],
      });
    },
    async sendMessage(i: SendMessageInput) {
      const r = await call<{ message_id: number }>("sendMessage", {
        chat_id: i.chatId,
        text: i.text,
        parse_mode: i.parseMode,
        reply_markup: inlineKeyboard(i.buttons),
      });
      return { messageId: r.message_id };
    },
    async sendPhoto(i: SendPhotoInput) {
      const r = await call<{ message_id: number }>("sendPhoto", {
        chat_id: i.chatId,
        photo: i.photoUrl,
        caption: i.caption,
        reply_markup: inlineKeyboard(i.buttons),
      });
      return { messageId: r.message_id };
    },
    async answerCallbackQuery(id, text) {
      await call("answerCallbackQuery", { callback_query_id: id, text });
    },
    async sendVideo(i) {
      const r = await call<{ message_id: number }>("sendVideo", {
        chat_id: i.chatId,
        video: i.videoUrl,
        caption: i.caption,
        reply_markup: inlineKeyboard(i.buttons),
      });
      return { messageId: r.message_id };
    },
    async sendAudio(i) {
      const r = await call<{ message_id: number }>("sendAudio", {
        chat_id: i.chatId,
        audio: i.audioUrl,
        caption: i.caption,
        reply_markup: inlineKeyboard(i.buttons),
      });
      return { messageId: r.message_id };
    },
    async sendVoice(i) {
      const r = await call<{ message_id: number }>("sendVoice", {
        chat_id: i.chatId,
        voice: i.voiceUrl,
        caption: i.caption,
      });
      return { messageId: r.message_id };
    },
    async sendVideoNote(i) {
      const r = await call<{ message_id: number }>("sendVideoNote", {
        chat_id: i.chatId,
        video_note: i.videoNoteUrl,
      });
      return { messageId: r.message_id };
    },
    async sendDocument(i) {
      const r = await call<{ message_id: number }>("sendDocument", {
        chat_id: i.chatId,
        document: i.documentUrl,
        caption: i.caption,
        reply_markup: inlineKeyboard(i.buttons),
      });
      return { messageId: r.message_id };
    },
    async sendChatAction(chatId, action) {
      await call("sendChatAction", { chat_id: chatId, action });
    },
    async createInviteLink(chatId, opts) {
      const r = await call<{ invite_link: string }>("createChatInviteLink", {
        chat_id: chatId,
        ...(opts?.memberLimit != null ? { member_limit: opts.memberLimit } : {}),
        ...(opts?.expireUnixSeconds != null ? { expire_date: opts.expireUnixSeconds } : {}),
      });
      return { inviteLink: r.invite_link };
    },
    async kickMember(chatId, telegramUserId) {
      await call("banChatMember", { chat_id: chatId, user_id: telegramUserId });
      await call("unbanChatMember", { chat_id: chatId, user_id: telegramUserId });
    },
    async getChatMember(chatId, userId) {
      const r = await call<{ status: string; can_invite_users?: boolean; can_restrict_members?: boolean }>(
        "getChatMember",
        { chat_id: chatId, user_id: userId },
      );
      return {
        status: r.status as import("./types").ChatMemberStatus,
        canInviteUsers: r.can_invite_users,
        canRestrictMembers: r.can_restrict_members,
      };
    },
  };
}
