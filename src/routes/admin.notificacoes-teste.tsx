import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  buscarUsuariosParaNotificacaoTesteFn,
  agendarNotificacaoTesteFn,
} from "@/lib/api/admin-notificacao-teste.functions";
import { NOTIFICACAO_TEMPLATES, NOTIFICACAO_TEMPLATE_LABELS, type NotificacaoTemplate } from "@/lib/notificacao-teste";

export const Route = createFileRoute("/admin/notificacoes-teste")({
  head: () => ({ meta: [{ title: "Admin — Teste de notificações" }] }),
  component: AdminNotificacoesTeste,
});

type Canal = "ambos" | "expo" | "webpush";
type IntervaloModo = "fixo" | "aleatorio";

const CANAL_LABELS: Record<Canal, string> = {
  ambos: "Ambos (Expo + Web Push)",
  expo: "Só Expo (app nativo)",
  webpush: "Só Web Push (PWA iOS)",
};

function formatDelay(segundos: number): string {
  if (segundos === 0) return "agora";
  if (segundos < 60) return `+${segundos}s`;
  const minutos = segundos / 60;
  if (minutos < 60) return `+${minutos.toFixed(minutos % 1 === 0 ? 0 : 1)}min`;
  return `+${(minutos / 60).toFixed(1)}h`;
}

function AdminNotificacoesTeste() {
  const [busca, setBusca] = useState("");
  const [buscaAtiva, setBuscaAtiva] = useState("");
  const [usuarioSelecionado, setUsuarioSelecionado] = useState<{ id: string; label: string } | null>(null);

  const [canal, setCanal] = useState<Canal>("ambos");
  const [template, setTemplate] = useState<NotificacaoTemplate>("pix_recebido");
  const [valor, setValor] = useState("100,00");
  const [quantidade, setQuantidade] = useState(3);
  const [intervaloModo, setIntervaloModo] = useState<IntervaloModo>("fixo");
  const [intervaloUnidade, setIntervaloUnidade] = useState<"minutos" | "horas">("minutos");
  const [intervaloMin, setIntervaloMin] = useState("1");
  const [intervaloMax, setIntervaloMax] = useState("20");

  const { data: usuariosEncontrados = [], isFetching: buscando } = useQuery({
    queryKey: ["admin-buscar-usuario-notificacao-teste", buscaAtiva],
    queryFn: () => buscarUsuariosParaNotificacaoTesteFn({ data: { q: buscaAtiva } }),
    enabled: buscaAtiva.length > 0,
  });

  const enviar = useMutation({
    mutationFn: () => {
      const fator = intervaloUnidade === "horas" ? 60 : 1;
      return agendarNotificacaoTesteFn({
        data: {
          userId: usuarioSelecionado!.id,
          canal,
          template,
          valorReais: Number(valor.replace(/\./g, "").replace(",", ".")),
          quantidade,
          intervaloModo,
          intervaloMinMinutos: Number(intervaloMin) * fator,
          ...(intervaloModo === "aleatorio" ? { intervaloMaxMinutos: Number(intervaloMax) * fator } : {}),
        },
      });
    },
    onSuccess: (r) => {
      const delays = r.delaysSegundos.map(formatDelay).join(", ");
      toast.success(`${r.agendadas} notificação(ões) agendada(s): ${delays}`);
    },
    onError: (e: unknown) => toast.error((e as { message?: string })?.message ?? "Falha ao agendar notificações"),
  });

  const valorNumerico = Number(valor.replace(/\./g, "").replace(",", "."));
  const podeEnviar =
    !!usuarioSelecionado &&
    valorNumerico > 0 &&
    quantidade >= 1 &&
    quantidade <= 50 &&
    Number(intervaloMin) > 0 &&
    (intervaloModo === "fixo" || Number(intervaloMax) >= Number(intervaloMin));

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-bold text-foreground">Teste de notificações</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Dispara notificações de teste (Expo push e/ou Web Push) para um usuário selecionado, simulando eventos
          reais em intervalos configuráveis. Uso interno para validar o recebimento no app/PWA.
        </p>
      </div>

      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        {/* Usuário */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">Usuário</label>
          {usuarioSelecionado ? (
            <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3 py-2 text-sm">
              <span className="truncate text-foreground">{usuarioSelecionado.label}</span>
              <button
                type="button"
                onClick={() => setUsuarioSelecionado(null)}
                className="ml-2 shrink-0 text-xs font-medium text-lp-orange hover:underline"
              >
                Trocar
              </button>
            </div>
          ) : (
            <div className="relative">
              <input
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setBuscaAtiva(e.target.value.trim());
                }}
                placeholder="Buscar por nome, e-mail, usuário ou CPF"
                className="h-11 w-full rounded-xl border border-border bg-background px-4 text-[16px] text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40 sm:text-sm"
              />
              {buscaAtiva && (
                <div className="mt-1 max-h-56 overflow-y-auto rounded-xl border border-border bg-card shadow-elevated">
                  {buscando && <p className="p-3 text-sm text-muted-foreground">Buscando…</p>}
                  {!buscando && usuariosEncontrados.length === 0 && (
                    <p className="p-3 text-sm text-muted-foreground">Nenhum usuário encontrado.</p>
                  )}
                  {usuariosEncontrados.map((u) => {
                    const label = `${u.fullName ?? u.username ?? u.email} (${u.email})`;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setUsuarioSelecionado({ id: u.id, label });
                          setBusca("");
                          setBuscaAtiva("");
                        }}
                        className="block w-full truncate px-3 py-2 text-left text-sm text-foreground hover:bg-muted"
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Canal */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">Canal</label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(Object.keys(CANAL_LABELS) as Canal[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCanal(c)}
                className={`h-11 rounded-xl border-2 px-3 text-sm font-medium transition-[border-color,background-color,transform] active:scale-[0.97] ${
                  canal === c
                    ? "border-lp-orange bg-lp-orange/10 text-lp-orange-deep"
                    : "border-border bg-background text-foreground hover:border-muted-foreground/30"
                }`}
              >
                {CANAL_LABELS[c]}
              </button>
            ))}
          </div>
        </div>

        {/* Modelo + valor */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Modelo</label>
            <select
              value={template}
              onChange={(e) => setTemplate(e.target.value as NotificacaoTemplate)}
              className="h-11 w-full rounded-xl border border-border bg-background px-3 text-[16px] text-foreground outline-none focus:border-lp-orange-light sm:text-sm"
            >
              {NOTIFICACAO_TEMPLATES.map((t) => (
                <option key={t} value={t}>
                  {NOTIFICACAO_TEMPLATE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Valor (R$)</label>
            <input
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              inputMode="decimal"
              placeholder="100,00"
              className="h-11 w-full rounded-xl border border-border bg-background px-3 text-[16px] tabular-nums text-foreground outline-none focus:border-lp-orange-light sm:text-sm"
            />
          </div>
        </div>

        {/* Quantidade */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">Quantidade de notificações</label>
          <input
            type="number"
            min={1}
            max={50}
            value={quantidade}
            onChange={(e) => setQuantidade(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
            className="h-11 w-32 rounded-xl border border-border bg-background px-3 text-[16px] tabular-nums text-foreground outline-none focus:border-lp-orange-light sm:text-sm"
          />
        </div>

        {/* Intervalo */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">Intervalo entre notificações</label>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={intervaloModo}
              onChange={(e) => setIntervaloModo(e.target.value as IntervaloModo)}
              className="h-11 rounded-xl border border-border bg-background px-3 text-[16px] text-foreground outline-none focus:border-lp-orange-light sm:text-sm"
            >
              <option value="fixo">Fixo</option>
              <option value="aleatorio">Aleatório (min–max)</option>
            </select>
            <input
              type="number"
              min={0}
              step="any"
              value={intervaloMin}
              onChange={(e) => setIntervaloMin(e.target.value)}
              className="h-11 w-20 rounded-xl border border-border bg-background px-3 text-center text-[16px] tabular-nums text-foreground outline-none focus:border-lp-orange-light sm:text-sm"
            />
            {intervaloModo === "aleatorio" && (
              <>
                <span className="text-sm text-muted-foreground">a</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={intervaloMax}
                  onChange={(e) => setIntervaloMax(e.target.value)}
                  className="h-11 w-20 rounded-xl border border-border bg-background px-3 text-center text-[16px] tabular-nums text-foreground outline-none focus:border-lp-orange-light sm:text-sm"
                />
              </>
            )}
            <select
              value={intervaloUnidade}
              onChange={(e) => setIntervaloUnidade(e.target.value as "minutos" | "horas")}
              className="h-11 rounded-xl border border-border bg-background px-3 text-[16px] text-foreground outline-none focus:border-lp-orange-light sm:text-sm"
            >
              <option value="minutos">minutos</option>
              <option value="horas">horas</option>
            </select>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            A primeira notificação sempre dispara na hora; as seguintes respeitam o intervalo escolhido.
          </p>
        </div>

        <button
          type="button"
          disabled={!podeEnviar || enviar.isPending}
          onClick={() => enviar.mutate()}
          className="h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {enviar.isPending ? "Agendando…" : "Enviar notificações de teste"}
        </button>
      </div>
    </div>
  );
}
