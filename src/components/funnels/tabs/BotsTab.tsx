import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { listarBotsFn } from "@/lib/api/telegram-bot.functions";
import { funnelLinkBotFn, funnelUnlinkBotFn } from "@/lib/api/funnel.functions";
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function BotsTab({
  funnelId,
  config,
  onChange,
}: {
  funnelId: string;
  config: FunnelConfig;
  onChange: (c: FunnelConfig) => void;
}) {
  const qc = useQueryClient();
  const { data: bots = [] } = useQuery({ queryKey: ["bots"], queryFn: () => listarBotsFn() });
  const linked = new Set(config.bots.linkedBotIds);
  const link = useMutation({
    mutationFn: (botId: string) => funnelLinkBotFn({ data: { funnelId, botId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["funnel", funnelId] });
      toast.success("Bot vinculado");
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha"),
  });
  const unlink = useMutation({
    mutationFn: (botId: string) => funnelUnlinkBotFn({ data: { funnelId, botId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["funnel", funnelId] }),
  });
  const setBots = (patch: Partial<FunnelConfig["bots"]>) =>
    onChange({ ...config, bots: { ...config.bots, ...patch } });
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="mb-3 font-medium">Bots vinculados ({linked.size}/5)</p>
        <ul className="space-y-2">
          {bots.map((b) => (
            <li
              key={b.id}
              className="flex items-center justify-between rounded-lg border border-border p-3"
            >
              <span className="text-sm">
                {b.name} · @{b.username ?? "—"} · {b.status}
              </span>
              {linked.has(b.id) ? (
                <Button variant="ghost" size="sm" onClick={() => unlink.mutate(b.id)}>
                  Desvincular
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={linked.size >= 5}
                  onClick={() => link.mutate(b.id)}
                >
                  Vincular
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <Field label="Canal/grupo de cache de mídia (chat_id)" htmlFor="media-cache">
          <Input
            id="media-cache"
            value={config.bots.mediaCacheChatId ?? ""}
            onChange={(e) => setBots({ mediaCacheChatId: e.target.value || null })}
          />
        </Field>
        <Field label="@suporte (opcional)" htmlFor="support">
          <Input
            id="support"
            value={config.bots.supportUsername ?? ""}
            onChange={(e) => setBots({ supportUsername: e.target.value || null })}
          />
        </Field>
      </div>
    </div>
  );
}
