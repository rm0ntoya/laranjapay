import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, Loader2, Webhook, Pause, Play, Trash2, LayoutDashboard } from "lucide-react";
import { toast } from "sonner";
import {
  listarBotsFn,
  criarBotFn,
  setupWebhookFn,
  pausarBotFn,
  excluirBotFn,
} from "@/lib/api/telegram-bot.functions";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export const Route = createFileRoute("/app/bots/")({
  head: () => ({ meta: [{ title: "Bots & Fluxos — LaranjaPay" }] }),
  component: BotsPage,
});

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
    <div className="space-y-6">
      <PageHeader
        title="Bots & Fluxos"
        subtitle="Conecte um bot do Telegram (token do @BotFather) e monte funis de venda com PIX."
      />

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-[1fr_1.5fr_auto] sm:items-end">
          <Field label="Nome interno" htmlFor="bot-nome">
            <Input
              id="bot-nome"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Bot VIP"
            />
          </Field>
          <Field label="Token do BotFather" htmlFor="bot-token">
            <Input
              id="bot-token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="123456:ABC-DEF..."
            />
          </Field>
          <Button disabled={!name || !token || criar.isPending} onClick={() => criar.mutate()}>
            {criar.isPending ? <Loader2 className="size-4 animate-spin" /> : "Conectar bot"}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center p-10">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : bots.length === 0 ? (
        <EmptyState
          icon={Bot}
          title="Nenhum bot ainda"
          description="Conecte seu primeiro bot acima para começar."
        />
      ) : (
        <ul className="grid gap-3">
          {bots.map((b) => (
            <li
              key={b.id}
              className="rounded-2xl border border-border bg-card p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="font-medium flex items-center gap-2">
                  <Bot className="size-4" /> {b.name}
                </p>
                <p className="text-sm text-muted-foreground truncate">
                  @{b.username ?? "—"} · token {b.tokenMask} · {b.status}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button asChild variant="outline" size="sm">
                  <Link to="/app/fluxos" search={{ botId: b.id }}>
                    Fluxos
                  </Link>
                </Button>
                <Button asChild variant="ghost" size="icon" title="Dashboard">
                  <Link to="/app/bots/$botId/dashboard" params={{ botId: b.id }}>
                    <LayoutDashboard className="size-4" />
                  </Link>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Configurar webhook"
                  onClick={() => webhook.mutate(b.id)}
                >
                  <Webhook className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  title={b.status === "active" ? "Pausar" : "Ativar"}
                  onClick={() =>
                    pausar.mutate({
                      botId: b.id,
                      status: b.status === "active" ? "paused" : "active",
                    })
                  }
                >
                  {b.status === "active" ? (
                    <Pause className="size-4" />
                  ) : (
                    <Play className="size-4" />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Excluir"
                  onClick={() => excluir.mutate(b.id)}
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
