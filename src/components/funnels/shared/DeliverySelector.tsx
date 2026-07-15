import { useMutation } from "@tanstack/react-query";
import type { DeliveryConfig } from "@/domain/funnel/config-types";
import { Info, CheckCircle2, AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { testarPermissaoGrupoFn } from "@/lib/api/funnel.functions";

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
  funnelId,
}: {
  value: DeliveryConfig;
  onChange: (d: DeliveryConfig) => void;
  funnelId?: string;
}) {
  const testar = useMutation({
    mutationFn: () =>
      testarPermissaoGrupoFn({ data: { funnelId: funnelId!, chatId: value.chatId ?? "" } }),
  });
  return (
    <div className="space-y-2">
      <select
        className="h-10 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 text-sm"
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
        <>
          <Input
            placeholder="chat_id ou @username"
            value={value.chatId ?? ""}
            onChange={(e) => onChange({ ...value, chatId: e.target.value })}
          />
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed text-warning-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              O bot precisa ser administrador deste grupo/canal com permissão de remover membros e
              criar links de convite — sem isso, a entrega e a remoção automática falham
              silenciosamente (caem no link estático configurado, sem antifraude de uso único).
            </span>
          </div>
          {funnelId && value.chatId && (
            <div className="space-y-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => testar.mutate()}
                disabled={testar.isPending}
              >
                Testar permissões
              </Button>
              {testar.data && (
                <p
                  className={
                    testar.data.isAdmin
                      ? "flex items-center gap-1 text-xs text-emerald-400"
                      : "flex items-center gap-1 text-xs text-red-400"
                  }
                >
                  {testar.data.isAdmin
                    ? <><CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> Bot é admin — pode convidar e remover membros.</>
                    : <><AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Bot não é admin deste grupo/canal — adicione como admin com permissão de convidar e remover.</>}
                </p>
              )}
            </div>
          )}
        </>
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
