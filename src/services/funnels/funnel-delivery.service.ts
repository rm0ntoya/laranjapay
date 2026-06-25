import type { TelegramClient } from "@/lib/telegram/types";
import type { DeliveryConfig } from "@/domain/funnel/config-types";
import { renderVars } from "@/domain/funnel/variables";

export async function entregar(
  tg: TelegramClient,
  chatId: string,
  delivery: DeliveryConfig,
  vars: Record<string, string>,
): Promise<void> {
  switch (delivery.type) {
    case "external_link":
      await tg.sendMessage({
        chatId,
        text: `Acesso liberado! Entre aqui:\n${delivery.externalUrl ?? ""}`,
      });
      return;
    case "telegram_group":
    case "telegram_channel": {
      let link = delivery.inviteLink ?? delivery.chatId ?? "";
      if (delivery.chatId) {
        try {
          const r = await tg.createInviteLink(delivery.chatId, { memberLimit: 1 });
          link = r.inviteLink;
        } catch (e) {
          console.error("[funnel-delivery] createInviteLink falhou (bot sem permissao de admin?)", e);
        }
      }
      await tg.sendMessage({ chatId, text: `Acesso liberado! Entre aqui:\n${link}` });
      return;
    }
    case "message":
      await tg.sendMessage({ chatId, text: renderVars(delivery.message ?? "", vars) });
      return;
    case "media": {
      for (const m of delivery.media ?? []) {
        if (m.url) await tg.sendPhoto({ chatId, photoUrl: m.url, caption: m.caption ?? undefined });
      }
      return;
    }
  }
}
