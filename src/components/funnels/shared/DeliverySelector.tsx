import type { DeliveryConfig } from "@/domain/funnel/config-types";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const TYPES: DeliveryConfig["type"][] = [
  "telegram_group",
  "telegram_channel",
  "external_link",
  "message",
  "media",
];
const LABELS: Record<DeliveryConfig["type"], string> = {
  telegram_group: "Grupo Telegram",
  telegram_channel: "Canal Telegram",
  external_link: "Link externo",
  message: "Mensagem",
  media: "Mídia",
};
export function DeliverySelector({
  value,
  onChange,
}: {
  value: DeliveryConfig;
  onChange: (d: DeliveryConfig) => void;
}) {
  return (
    <div className="space-y-2">
      <select
        className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm"
        value={value.type}
        onChange={(e) => onChange({ ...value, type: e.target.value as DeliveryConfig["type"] })}
      >
        {TYPES.map((t) => (
          <option key={t} value={t}>
            {LABELS[t]}
          </option>
        ))}
      </select>
      {(value.type === "telegram_group" || value.type === "telegram_channel") && (
        <Input
          placeholder="chat_id ou @username"
          value={value.chatId ?? ""}
          onChange={(e) => onChange({ ...value, chatId: e.target.value })}
        />
      )}
      {value.type === "external_link" && (
        <Input
          placeholder="https://..."
          value={value.externalUrl ?? ""}
          onChange={(e) => onChange({ ...value, externalUrl: e.target.value })}
        />
      )}
      {value.type === "message" && (
        <Textarea
          placeholder="Mensagem de entrega"
          value={value.message ?? ""}
          onChange={(e) => onChange({ ...value, message: e.target.value })}
        />
      )}
    </div>
  );
}
