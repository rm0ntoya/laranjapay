import type { TelegramClient } from './types';
import { createRealTelegram } from './real';
import { createMockTelegram } from './mock';

/** Factory por token. TELEGRAM_FAKE=1 força o mock (dev/preview sem bot real). */
export function telegramFor(token: string): TelegramClient {
  if (process.env.TELEGRAM_FAKE === '1') return createMockTelegram();
  return createRealTelegram(token);
}
