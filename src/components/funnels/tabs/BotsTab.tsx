import { Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bot, Plus, RefreshCw } from "lucide-react";
import {
  listarBotsFn,
  listarChatsBotFn,
  atualizarChatsBotFn,
} from "@/lib/api/telegram-bot.functions";
import { funnelLinkBotFn, funnelUnlinkBotFn } from "@/lib/api/funnel.functions";
import type { FunnelConfig } from "@/domain/funnel/config-types";

const inputCls =
  "h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50";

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
    <div className="mt-2 space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-white/50">Grupos/canais conhecidos</p>
        <button
          onClick={() => refresh.mutate()}
          disabled={refresh.isPending}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-[11px] uppercase tracking-wide text-[#ff8a3d] transition-colors hover:bg-white/[0.05] disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${refresh.isPending ? "animate-spin" : ""}`} /> Atualizar
        </button>
      </div>
      {chats.length === 0 ? (
        <p className="text-xs text-white/35">Nenhum grupo/canal conhecido ainda.</p>
      ) : (
        <ul className="space-y-1">
          {chats.map((c) => (
            <li key={c.id} className="flex items-center justify-between text-xs text-white/70">
              <span>
                {c.chatTitle ?? c.chatId} · {c.chatType}
              </span>
              <span
                className={
                  c.status === "administrator"
                    ? "rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-400"
                    : "rounded-full bg-white/[0.06] px-2 py-0.5 text-white/45"
                }
              >
                {c.status}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-relaxed text-white/35">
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
      <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
            Bots vinculados ({linked.size}/5)
          </p>
          <Link
            to="/app/bots"
            className="flex shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.08] px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide text-white/70 transition-colors hover:border-[#ff6a00]/40 hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" /> Cadastrar novo bot
          </Link>
        </div>

        {bots.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02] py-10 text-center">
            <Bot className="mx-auto h-7 w-7 text-white/20" />
            <p className="mt-2.5 text-sm font-medium text-white/60">Nenhum bot cadastrado ainda</p>
            <p className="mt-1 text-[13px] text-white/35">
              Cadastre um bot do Telegram (token do @BotFather) pra poder vinculá-lo aqui.
            </p>
            <Link
              to="/app/bots"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-4 py-2 font-mono text-[12px] uppercase tracking-wide text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Cadastrar bot
            </Link>
          </div>
        ) : (
          <ul className="space-y-2">
            {bots.map((b) => (
              <li key={b.id} className="rounded-xl border border-white/[0.08] p-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-sm text-white/85">
                    {b.name} · @{b.username ?? "—"} · {b.status}
                  </span>
                  {linked.has(b.id) ? (
                    <button
                      onClick={() => unlink.mutate(b.id)}
                      className="shrink-0 rounded-lg px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide text-white/50 transition-colors hover:bg-white/[0.05] hover:text-white"
                    >
                      Desvincular
                    </button>
                  ) : (
                    <button
                      disabled={linked.size >= 5}
                      onClick={() => link.mutate(b.id)}
                      className="shrink-0 rounded-lg border border-white/[0.08] px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide text-white/70 transition-colors hover:border-[#ff6a00]/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Vincular
                    </button>
                  )}
                </div>
                {linked.has(b.id) && <BotChats botId={b.id} />}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3 rounded-2xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
        <label className="block">
          <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
            Canal/grupo de cache de mídia (chat_id)
          </span>
          <input
            value={config.bots.mediaCacheChatId ?? ""}
            onChange={(e) => setBots({ mediaCacheChatId: e.target.value || null })}
            className={inputCls}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
            @suporte (opcional)
          </span>
          <input
            value={config.bots.supportUsername ?? ""}
            onChange={(e) => setBots({ supportUsername: e.target.value || null })}
            className={inputCls}
          />
        </label>
      </div>
    </div>
  );
}
