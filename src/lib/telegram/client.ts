import type { TelegramClient } from "./types";
import { createRealTelegram } from "./real";
import { createMockTelegram } from "./mock";
import { withTypingIndicator } from "./typing-decorator";

/** Factory por token. TELEGRAM_FAKE=1 força o mock (dev/preview sem bot real). */
export function telegramFor(token: string): TelegramClient {
  const tg = process.env.TELEGRAM_FAKE === "1" ? createMockTelegram() : createRealTelegram(token);
  return withTypingIndicator(tg);
}
