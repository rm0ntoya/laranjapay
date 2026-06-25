import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  listarBotsFn,
  listarChatsBotFn,
  atualizarChatsBotFn,
} from "@/lib/api/telegram-bot.functions";
import { funnelLinkBotFn, funnelUnlinkBotFn } from "@/lib/api/funnel.functions";
import type { FunnelConfig } from "@/domain/funnel/config-types";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

function BotChats({ botId }: { botId: string }) {
  const qc = useQueryClient();
  const { data: chats = [] } = useQuery({
    queryKey: ["bot-chats", botId],
    queryFn: () => listarChatsBotFn({ data: { botId } }),
  });
  const refresh = useMutation({
    mutationFn: () => atualizarChatsBotFn({ data: { botId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bot-chats", botId] }),
  });
  return (
    <div className="mt-2 space-y-2 rounded-lg border border-border bg-muted/30 p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">Grupos/canais conhecidos</p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => refresh.mutate()}
          disabled={refresh.isPending}
        >
          Atualizar
        </Button>
      </div>
      {chats.length === 0 ? (
        <p className="text-xs text-muted-foreground">Nenhum grupo/canal conhecido ainda.</p>
      ) : (
        <ul className="space-y-1">
          {chats.map((c) => (
            <li key={c.id} className="flex items-center justify-between text-xs">
              <span>
                {c.chatTitle ?? c.chatId} · {c.chatType}
              </span>
              <span
                className={
                  c.status === "administrator"
                    ? "rounded-full bg-success/15 px-2 py-0.5 text-success"
                    : "rounded-full bg-muted px-2 py-0.5 text-muted-foreground"
                }
              >
                {c.status}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Mostra grupos/canais que o bot já foi adicionado. Não descobre grupo novo — adicione o bot
        lá primeiro.
      </p>
    </div>
  );
}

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
            <li key={b.id} className="rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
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
              </div>
              {linked.has(b.id) && <BotChats botId={b.id} />}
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
