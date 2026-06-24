import type { NormalizedEvent } from "./types";

interface RawFrom {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}
interface RawChat {
  id: number;
}
interface RawMessage {
  message_id: number;
  text?: string;
  chat: RawChat;
  from: RawFrom;
}
interface RawUpdate {
  message?: RawMessage;
  callback_query?: { id: string; data?: string; message?: { chat: RawChat }; from: RawFrom };
}

function base(
  from: RawFrom,
): Omit<
  NormalizedEvent,
  "kind" | "chatId" | "text" | "startParameter" | "callbackData" | "callbackQueryId"
> {
  return {
    telegramUserId: String(from.id),
    firstName: from.first_name ?? null,
    lastName: from.last_name ?? null,
    username: from.username ?? null,
    languageCode: from.language_code ?? null,
  };
}

/** Converte um Update cru da Bot API no evento normalizado, ou null se irrelevante. */
export function normalizeUpdate(raw: unknown): NormalizedEvent | null {
  const u = raw as RawUpdate;
  if (u.callback_query) {
    const cq = u.callback_query;
    return {
      ...base(cq.from),
      kind: "callback_query",
      chatId: String(cq.message?.chat.id ?? cq.from.id),
      text: null,
      startParameter: null,
      callbackData: cq.data ?? null,
      callbackQueryId: cq.id,
    };
  }
  if (u.message) {
    const m = u.message;
    const text = m.text ?? null;
    const isStart = !!text && text.startsWith("/start");
    return {
      ...base(m.from),
      kind: isStart ? "start" : "message",
      chatId: String(m.chat.id),
      text,
      startParameter: isStart ? (text!.split(" ")[1] ?? null) : null,
      callbackData: null,
      callbackQueryId: null,
    };
  }
  return null;
}
