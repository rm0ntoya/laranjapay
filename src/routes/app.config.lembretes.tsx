import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail, MessageCircle, Loader2 } from "lucide-react";
import {
  listChargeMessageConfigsFn,
  upsertChargeMessageConfigFn,
  deleteChargeMessageConfigFn,
  listarReminderLogsFn,
} from "@/lib/api/cobranca-reminders.functions";

type Channel = "email" | "whatsapp";

interface ConfigRow {
  id: string;
  channel: Channel;
  kind: "reminder" | "thank_you";
  stepNumber: number;
  delayMinutes: number | null;
  messageTemplate: string;
  discountPercent: number | null;
  enabled: boolean;
  bumpTitle: string | null;
  bumpDescription: string | null;
  bumpAmountCents: number | null;
}

const VARS_LEGEND = [
  ["{{nome}}", "nome do vendedor"],
  ["{{valor}}", "valor da cobrança formatado (R$ 00,00)"],
  ["{{descricao}}", "descrição da cobrança"],
  ["{{link}}", "link da página de status do pagamento"],
  ["{{desconto}}", "texto do desconto, se houver (ex: 10% de desconto)"],
  ["{{codigo_pix}}", "código copia-e-cola do PIX"],
  ["{{bump_titulo}}", "título do order bump, se houver"],
  ["{{bump_valor}}", "valor adicional do order bump formatado"],
  ["{{bump_link}}", "link pra aceitar o order bump"],
] as const;

function VariablesLegend() {
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {VARS_LEGEND.map(([v, desc]) => (
        <span key={v}>
          <code className="rounded bg-muted px-1 py-0.5 text-foreground">{v}</code> {desc}
        </span>
      ))}
    </div>
  );
}

function StepEditor({
  channel,
  step,
  row,
  onSaved,
}: {
  channel: Channel;
  step: 1 | 2 | 3;
  row?: ConfigRow;
  onSaved: () => void;
}) {
  const [delayMinutes, setDelayMinutes] = useState(row?.delayMinutes?.toString() ?? "30");
  const [messageTemplate, setMessageTemplate] = useState(
    row?.messageTemplate ??
      "Olá {{nome}} por aqui! Notamos que seu pagamento de {{valor}} ainda não foi identificado. {{desconto}}\n\nPague com o código PIX: {{codigo_pix}}\nAcompanhe: {{link}}",
  );
  const [discountPercent, setDiscountPercent] = useState(row?.discountPercent?.toString() ?? "");
  const [enabled, setEnabled] = useState(row?.enabled ?? false);
  const [bumpTitle, setBumpTitle] = useState(row?.bumpTitle ?? "");
  const [bumpDescription, setBumpDescription] = useState(row?.bumpDescription ?? "");
  const [bumpValorReais, setBumpValorReais] = useState(
    row?.bumpAmountCents != null ? (row.bumpAmountCents / 100).toFixed(2).replace(".", ",") : "",
  );

  const mut = useMutation({
    mutationFn: () => {
      const bumpTitleTrimmed = bumpTitle.trim();
      const bumpValorTrimmed = bumpValorReais.trim();
      const bumpAmountCents = bumpValorTrimmed
        ? Math.round(Number(bumpValorTrimmed.replace(",", ".")) * 100)
        : null;
      return upsertChargeMessageConfigFn({
        data: {
          channel,
          kind: "reminder",
          stepNumber: step,
          delayMinutes: Number(delayMinutes) || 0,
          messageTemplate,
          discountPercent: discountPercent.trim() ? Number(discountPercent) : null,
          enabled,
          bumpTitle: bumpTitleTrimmed || null,
          bumpDescription: bumpDescription.trim() || null,
          bumpAmountCents,
        },
      });
    },
    onSuccess: () => {
      toast.success(`Lembrete ${step} salvo.`);
      onSaved();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Erro ao salvar"),
  });

  const del = useMutation({
    mutationFn: async () => {
      if (row) await deleteChargeMessageConfigFn({ data: { id: row.id } });
    },
    onSuccess: () => {
      toast.success(`Lembrete ${step} removido.`);
      onSaved();
    },
  });

  return (
    <div className="rounded-xl border border-border p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Lembrete {step}</h3>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Ativo
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Enviar após (minutos)</label>
          <input
            type="number"
            min={1}
            value={delayMinutes}
            onChange={(e) => setDelayMinutes(e.target.value)}
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Desconto (%) — opcional</label>
          <input
            type="number"
            min={0}
            max={100}
            value={discountPercent}
            onChange={(e) => setDiscountPercent(e.target.value)}
            placeholder="ex: 10"
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light"
          />
        </div>
      </div>
      <div className="mt-3">
        <label className="mb-1 block text-xs font-medium text-muted-foreground">Mensagem</label>
        <textarea
          value={messageTemplate}
          onChange={(e) => setMessageTemplate(e.target.value)}
          rows={4}
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-lp-orange-light"
        />
        <VariablesLegend />
      </div>

      <div className="mt-4 rounded-lg border border-dashed border-border p-3">
        <p className="mb-2 text-xs font-semibold text-foreground">Order bump (oferta adicional) — opcional</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Título</label>
            <input
              type="text"
              value={bumpTitle}
              onChange={(e) => setBumpTitle(e.target.value)}
              placeholder="ex: Suporte prioritário"
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Valor adicional (R$)</label>
            <input
              type="text"
              inputMode="decimal"
              value={bumpValorReais}
              onChange={(e) => setBumpValorReais(e.target.value)}
              placeholder="ex: 19,90"
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none focus:border-lp-orange-light"
            />
          </div>
        </div>
        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Descrição — opcional</label>
          <textarea
            value={bumpDescription}
            onChange={(e) => setBumpDescription(e.target.value)}
            rows={2}
            placeholder="Detalhe rápido do que o pagador está adicionando"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-lp-orange-light"
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Se preenchido, um link de aceite é acrescentado automaticamente na mensagem (WhatsApp) e num bloco
          visual no email — use <code className="rounded bg-muted px-1 py-0.5 text-foreground">{"{{bump_link}}"}</code> na
          mensagem pra escolher onde ele aparece.
        </p>
      </div>

      <div className="mt-3 flex gap-2">
        <button
          onClick={() => mut.mutate()}
          disabled={mut.isPending || !messageTemplate.trim()}
          className="h-9 rounded-lg bg-gradient-brand px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}
        </button>
        {row && (
          <button
            onClick={() => del.mutate()}
            disabled={del.isPending}
            className="h-9 rounded-lg border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted"
          >
            Remover
          </button>
        )}
      </div>
    </div>
  );
}

function ThankYouEditor({ channel, row, onSaved }: { channel: Channel; row?: ConfigRow; onSaved: () => void }) {
  const [messageTemplate, setMessageTemplate] = useState(
    row?.messageTemplate ?? "Obrigado, {{nome}}! Recebemos seu pagamento de {{valor}}. Até a próxima!",
  );
  const [enabled, setEnabled] = useState(row?.enabled ?? false);

  const mut = useMutation({
    mutationFn: () =>
      upsertChargeMessageConfigFn({
        data: { channel, kind: "thank_you", messageTemplate, enabled },
      }),
    onSuccess: () => {
      toast.success("Mensagem de agradecimento salva.");
      onSaved();
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : "Erro ao salvar"),
  });

  return (
    <div className="rounded-xl border border-border p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Mensagem de agradecimento</h3>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Ativo
        </label>
      </div>
      <textarea
        value={messageTemplate}
        onChange={(e) => setMessageTemplate(e.target.value)}
        rows={3}
        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-lp-orange-light"
      />
      <VariablesLegend />
      <button
        onClick={() => mut.mutate()}
        disabled={mut.isPending || !messageTemplate.trim()}
        className="mt-3 h-9 rounded-lg bg-gradient-brand px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}
      </button>
    </div>
  );
}

function ChannelPanel({ channel, configs, onSaved }: { channel: Channel; configs: ConfigRow[]; onSaved: () => void }) {
  const reminders = configs.filter((c) => c.channel === channel && c.kind === "reminder");
  const thankYou = configs.find((c) => c.channel === channel && c.kind === "thank_you");

  return (
    <div className="space-y-4">
      {[1, 2, 3].map((step) => (
        <StepEditor
          key={step}
          channel={channel}
          step={step as 1 | 2 | 3}
          row={reminders.find((r) => r.stepNumber === step)}
          onSaved={onSaved}
        />
      ))}
      <ThankYouEditor channel={channel} row={thankYou} onSaved={onSaved} />
    </div>
  );
}

interface LogRow {
  id: string;
  channel: Channel;
  kind: "reminder" | "thank_you";
  stepNumber: number;
  success: boolean;
  error: string | null;
  createdAt: string | Date;
}

function RecentDispatches() {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["reminder-send-logs"],
    queryFn: () => listarReminderLogsFn() as Promise<LogRow[]>,
  });

  return (
    <div className="rounded-xl border border-border p-4">
      <h2 className="mb-3 text-sm font-semibold text-foreground">Últimos disparos</h2>
      {isLoading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </div>
      ) : logs.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum disparo registrado ainda.</p>
      ) : (
        <ul className="divide-y divide-border">
          {logs.map((log) => (
            <li key={log.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
              <span className="text-xs text-muted-foreground">
                {new Date(log.createdAt).toLocaleString("pt-BR")}
              </span>
              <span className="flex items-center gap-1 text-foreground">
                {log.channel === "email" ? <Mail className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />}
                {log.channel === "email" ? "Email" : "WhatsApp"}
              </span>
              <span className="text-muted-foreground">
                {log.kind === "thank_you" ? "Agradecimento" : `Lembrete ${log.stepNumber}`}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                  log.success
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "bg-red-500/15 text-red-600 dark:text-red-400"
                }`}
              >
                {log.success ? "Enviado" : "Falhou"}
              </span>
              {!log.success && log.error && (
                <span className="w-full truncate text-xs text-red-600/80 dark:text-red-400/80" title={log.error}>
                  {log.error}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LembretesPage() {
  const [tab, setTab] = useState<Channel>("email");
  const queryClient = useQueryClient();

  const { data: configs = [], isLoading } = useQuery({
    queryKey: ["charge-message-configs"],
    queryFn: () => listChargeMessageConfigsFn() as Promise<ConfigRow[]>,
  });

  const onSaved = () => queryClient.invalidateQueries({ queryKey: ["charge-message-configs"] });

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-bold text-foreground">Lembretes de cobrança</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Configure até 3 lembretes automáticos por canal para cobranças PIX pendentes, com desconto
          opcional, e uma mensagem de agradecimento enviada quando o pagamento é confirmado.
        </p>
      </div>

      <div className="flex gap-2 border-b border-border">
        <button
          onClick={() => setTab("email")}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold ${tab === "email" ? "border-b-2 border-lp-orange-light text-foreground" : "text-muted-foreground"}`}
        >
          <Mail className="h-4 w-4" /> Email
        </button>
        <button
          onClick={() => setTab("whatsapp")}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold ${tab === "whatsapp" ? "border-b-2 border-lp-orange-light text-foreground" : "text-muted-foreground"}`}
        >
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <ChannelPanel channel={tab} configs={configs} onSaved={onSaved} />
      )}

      <RecentDispatches />
    </div>
  );
}

export const Route = createFileRoute("/app/config/lembretes")({
  component: LembretesPage,
});
