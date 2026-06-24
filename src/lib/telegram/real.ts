import type { TelegramClient, SendMessageInput, SendPhotoInput } from "./types";

const API = "https://api.telegram.org";

function inlineKeyboard(buttons?: { label: string; value: string }[]) {
  if (!buttons?.length) return undefined;
  return { inline_keyboard: [buttons.map((b) => ({ text: b.label, callback_data: b.value }))] };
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
        allowed_updates: ["message", "callback_query"],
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
  };
}
