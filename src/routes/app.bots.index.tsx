import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, Loader2, Webhook, Pause, Play, Trash2, LayoutDashboard, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  listarBotsFn,
  criarBotFn,
  setupWebhookFn,
  pausarBotFn,
  excluirBotFn,
} from "@/lib/api/telegram-bot.functions";

export const Route = createFileRoute("/app/bots/")({
  head: () => ({ meta: [{ title: "Meus Bots — LaranjaPay" }] }),
  component: BotsPage,
});

const inputCls =
  "h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50";

function BotsPage() {
  const qc = useQueryClient();
  const { data: bots = [], isLoading } = useQuery({
    queryKey: ["bots"],
    queryFn: () => listarBotsFn(),
  });
  const [name, setName] = useState("");
  const [token, setToken] = useState("");

  const criar = useMutation({
    mutationFn: () => criarBotFn({ data: { name, token } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["bots"] });
      setName("");
      setToken("");
      toast.success("Bot conectado!");
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Token inválido"),
  });
  const webhook = useMutation({
    mutationFn: (botId: string) => setupWebhookFn({ data: { botId } }),
    onSuccess: () => toast.success("Webhook configurado"),
    onError: (e: unknown) =>
      toast.error((e as { message?: string })?.message ?? "Falha no webhook"),
  });
  const pausar = useMutation({
    mutationFn: (v: { botId: string; status: "active" | "paused" }) => pausarBotFn({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bots"] }),
  });
  const excluir = useMutation({
    mutationFn: (botId: string) => excluirBotFn({ data: { botId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bots"] }),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Automação</p>
        <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">
          Meus Bots
        </h2>
        <p className="mt-1.5 text-sm text-white/55">
          Conecte um bot do Telegram (token do @BotFather) e vincule a um funil em{" "}
          <Link to="/app/meus-fluxos" className="text-[#ff8a3d] hover:underline">
            Meus Fluxos
          </Link>
          .
        </p>
      </div>

      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        <div className="mb-4 flex items-center gap-2">
          <Plus className="h-4 w-4 text-[#ff8a3d]" />
          <h3 className="text-sm font-semibold text-white">Cadastrar bot</h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
          <label className="block">
            <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
              Nome interno
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Bot VIP"
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
              Token do BotFather
            </span>
            <input
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="123456:ABC-DEF..."
              className={inputCls}
            />
          </label>
          <button
            disabled={!name || !token || criar.isPending}
            onClick={() => criar.mutate()}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-brand px-5 text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:pointer-events-none disabled:opacity-40"
          >
            {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Conectar bot"}
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center p-10">
          <Loader2 className="h-6 w-6 animate-spin text-white/40" />
        </div>
      ) : bots.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-16 text-center">
          <Bot className="mx-auto h-8 w-8 text-white/20" />
          <p className="mt-3 text-sm font-medium text-white/60">Nenhum bot ainda</p>
          <p className="mt-1 text-[13px] text-white/35">Conecte seu primeiro bot acima para começar.</p>
        </div>
      ) : (
        <ul className="grid gap-2.5">
          {bots.map((b) => (
            <li
              key={b.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium text-white/90">
                  <Bot className="h-4 w-4 shrink-0 text-white/50" /> {b.name}
                </p>
                <p className="truncate text-sm text-white/45">
                  @{b.username ?? "—"} · token {b.tokenMask} · {b.status}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Link
                  to="/app/fluxos"
                  search={{ botId: b.id }}
                  className="rounded-lg border border-white/[0.08] px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wide text-white/70 transition-colors hover:border-[#ff6a00]/40 hover:text-white"
                >
                  Fluxos
                </Link>
                <Link
                  to="/app/bots/$botId/dashboard"
                  params={{ botId: b.id }}
                  title="Dashboard"
                  className="grid h-8 w-8 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  <LayoutDashboard className="h-4 w-4" />
                </Link>
                <button
                  title="Configurar webhook"
                  onClick={() => webhook.mutate(b.id)}
                  className="grid h-8 w-8 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  <Webhook className="h-4 w-4" />
                </button>
                <button
                  title={b.status === "active" ? "Pausar" : "Ativar"}
                  onClick={() =>
                    pausar.mutate({
                      botId: b.id,
                      status: b.status === "active" ? "paused" : "active",
                    })
                  }
                  className="grid h-8 w-8 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/[0.06] hover:text-white"
                >
                  {b.status === "active" ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button
                  title="Excluir"
                  onClick={() => excluir.mutate(b.id)}
                  className="grid h-8 w-8 place-items-center rounded-lg text-red-400/80 transition-colors hover:bg-red-500/10 hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
