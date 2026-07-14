import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { motion } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Mail, MessageCircle, Loader2, Clock, Percent, Gift, Check, AlertTriangle, Sparkles,
} from "lucide-react";
import { Banner, SectionLabel } from "@/components/ui-pro/glass";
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

const inputCls =
  "h-10 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 text-[13px] text-white outline-none transition-colors focus:border-[#ff6a00]/50";

function formatDelay(min: number) {
  if (min < 60) return `${min} min`;
  if (min < 60 * 24) return `${Math.round(min / 60)} h`;
  return `${Math.round(min / (60 * 24))} d`;
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-[#ff6a00]" : "bg-white/[0.12]"}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[calc(100%-1.375rem)]" : "left-0.5"}`}
      />
    </button>
  );
}

function VariablesLegend({ onInsert }: { onInsert?: (v: string) => void }) {
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {VARS_LEGEND.map(([v, desc]) => (
        <button
          key={v}
          type="button"
          title={desc}
          onClick={() => onInsert?.(v)}
          className="rounded-md bg-white/[0.05] px-2 py-1 font-mono text-[10.5px] text-white/45 transition-colors hover:bg-[#ff6a00]/15 hover:text-[#ff8a3d]"
        >
          {v}
        </button>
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
  const [bumpEnabled, setBumpEnabled] = useState(
    !!(row?.bumpTitle || row?.bumpAmountCents),
  );
  const [bumpTitle, setBumpTitle] = useState(row?.bumpTitle ?? "");
  const [bumpDescription, setBumpDescription] = useState(row?.bumpDescription ?? "");
  const [bumpValorReais, setBumpValorReais] = useState(
    row?.bumpAmountCents != null ? (row.bumpAmountCents / 100).toFixed(2).replace(".", ",") : "",
  );

  const mut = useMutation({
    mutationFn: () => {
      const bumpOn = bumpEnabled;
      const bumpTitleTrimmed = bumpOn ? bumpTitle.trim() : "";
      const bumpValorTrimmed = bumpOn ? bumpValorReais.trim() : "";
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
          bumpDescription: bumpOn ? bumpDescription.trim() || null : null,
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

  const delayNum = Number(delayMinutes) || 0;

  return (
    <div className="relative flex gap-5 pb-8 last:pb-0">
      <div className="relative z-10 flex shrink-0 flex-col items-center">
        <span
          className={`grid h-14 w-14 place-items-center rounded-full border-2 font-mono text-[15px] font-semibold ${
            enabled
              ? "border-[#ff8a3d] bg-gradient-to-b from-[#ff8a3d] to-[#c24f00] text-white shadow-[0_0_20px_-4px_rgba(255,106,0,0.6)]"
              : "border-white/[0.12] bg-white/[0.03] text-white/30"
          }`}
        >
          {step}
        </span>
        {step > 1 && (
          <span className="mt-1 flex items-center gap-1 font-mono text-[10px] text-white/35">
            <Clock className="h-3 w-3" /> +{formatDelay(delayNum)}
          </span>
        )}
      </div>

      <div className="flex-1 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <p className="text-[14px] font-semibold text-white">Lembrete {step}</p>
          <Toggle checked={enabled} onChange={setEnabled} />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
              <Clock className="h-3 w-3" /> Enviar após (minutos)
            </label>
            <input
              type="number"
              min={1}
              value={delayMinutes}
              onChange={(e) => setDelayMinutes(e.target.value)}
              className={`${inputCls} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
              <Percent className="h-3 w-3" /> Desconto (%) — opcional
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={discountPercent}
              onChange={(e) => setDiscountPercent(e.target.value)}
              placeholder="ex: 10"
              className={`${inputCls} tabular-nums`}
            />
          </div>
        </div>

        <div className="mt-3">
          <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
            Mensagem
          </label>
          <textarea
            rows={3}
            value={messageTemplate}
            onChange={(e) => setMessageTemplate(e.target.value)}
            className="w-full resize-none rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-[13px] leading-relaxed text-white outline-none focus:border-[#ff6a00]/50"
          />
          <VariablesLegend onInsert={(v) => setMessageTemplate((m) => `${m} ${v}`)} />
        </div>

        <div className="mt-3.5 rounded-xl border border-white/[0.06] bg-black/20 p-3">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-white/70">
              <Gift className="h-3.5 w-3.5 text-[#ff8a3d]" /> Order bump nesse lembrete
            </p>
            <Toggle checked={bumpEnabled} onChange={setBumpEnabled} />
          </div>
          {bumpEnabled && (
            <>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <input
                  value={bumpTitle}
                  onChange={(e) => setBumpTitle(e.target.value)}
                  placeholder="Título do bump"
                  className={`${inputCls} h-9 text-[12.5px]`}
                />
                <input
                  inputMode="decimal"
                  value={bumpValorReais}
                  onChange={(e) => setBumpValorReais(e.target.value)}
                  placeholder="Valor (R$)"
                  className={`${inputCls} h-9 text-[12.5px] tabular-nums`}
                />
                <textarea
                  rows={2}
                  value={bumpDescription}
                  onChange={(e) => setBumpDescription(e.target.value)}
                  placeholder="Descrição curta do bump"
                  className="sm:col-span-2 w-full resize-none rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[12.5px] text-white outline-none focus:border-[#ff6a00]/50"
                />
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-white/35">
                Se preenchido, um link de aceite é acrescentado automaticamente na mensagem (WhatsApp) e num
                bloco visual no email — use{" "}
                <code className="rounded bg-white/[0.06] px-1 py-0.5 font-mono text-white/60">{"{{bump_link}}"}</code>{" "}
                na mensagem pra escolher onde ele aparece.
              </p>
            </>
          )}
        </div>

        <div className="mt-3.5 flex gap-2">
          <button
            onClick={() => mut.mutate()}
            disabled={mut.isPending || !messageTemplate.trim()}
            className="btn-brand flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold text-white disabled:opacity-60"
          >
            {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}
          </button>
          {row && (
            <button
              onClick={() => del.mutate()}
              disabled={del.isPending}
              className="h-9 rounded-lg border border-white/[0.08] px-4 text-[13px] font-semibold text-white/80 transition-colors hover:bg-white/[0.04]"
            >
              Remover
            </button>
          )}
        </div>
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
    <div className="relative flex gap-5">
      <div className="relative z-10 flex shrink-0 flex-col items-center">
        <span
          className={`grid h-14 w-14 place-items-center rounded-full border-2 ${
            enabled
              ? "border-emerald-400/60 bg-gradient-to-b from-emerald-500/80 to-emerald-700/60 text-white shadow-[0_0_20px_-4px_rgba(16,185,129,0.6)]"
              : "border-white/[0.12] bg-white/[0.03] text-white/30"
          }`}
        >
          <Sparkles className="h-5 w-5" />
        </span>
        <span className="mt-1 flex items-center gap-1 font-mono text-[10px] text-white/35">
          <Check className="h-3 w-3" /> ao pagar
        </span>
      </div>

      <div className="flex-1 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-[14px] font-semibold text-white">Mensagem de agradecimento</p>
          <Toggle checked={enabled} onChange={setEnabled} />
        </div>
        <textarea
          rows={2}
          value={messageTemplate}
          onChange={(e) => setMessageTemplate(e.target.value)}
          className="w-full resize-none rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-[13px] leading-relaxed text-white outline-none focus:border-[#ff6a00]/50"
        />
        <VariablesLegend onInsert={(v) => setMessageTemplate((m) => `${m} ${v}`)} />
        <button
          onClick={() => mut.mutate()}
          disabled={mut.isPending || !messageTemplate.trim()}
          className="btn-brand mt-3 flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-[13px] font-semibold text-white disabled:opacity-60"
        >
          {mut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar"}
        </button>
      </div>
    </div>
  );
}

function ChannelPanel({ channel, configs, onSaved }: { channel: Channel; configs: ConfigRow[]; onSaved: () => void }) {
  const reminders = configs.filter((c) => c.channel === channel && c.kind === "reminder");
  const thankYou = configs.find((c) => c.channel === channel && c.kind === "thank_you");

  return (
    <div className="relative rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
      <h3 className="mb-6 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
        Sequência de disparo
      </h3>
      <div className="relative space-y-0">
        <div className="absolute left-[27px] top-3 bottom-3 w-px bg-gradient-to-b from-[#ff6a00]/50 via-white/10 to-white/5" />
        {[1, 2, 3].map((step) => (
          <StepEditor
            key={`${channel}-${step}`}
            channel={channel}
            step={step as 1 | 2 | 3}
            row={reminders.find((r) => r.stepNumber === step)}
            onSaved={onSaved}
          />
        ))}
        <ThankYouEditor key={`${channel}-thanks`} channel={channel} row={thankYou} onSaved={onSaved} />
      </div>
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
    <div className="rounded-2xl border border-white/[0.08] bg-black/40 p-4 backdrop-blur-xl">
      <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Últimos disparos</p>
      {isLoading ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-white/40" />
        </div>
      ) : logs.length === 0 ? (
        <p className="text-[13px] text-white/50">Nenhum disparo registrado ainda.</p>
      ) : (
        <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {logs.map((log) => {
            const Icon = log.channel === "email" ? Mail : MessageCircle;
            const label = log.kind === "thank_you" ? "Agradecimento" : `Lembrete ${log.stepNumber}`;
            return (
              <div key={log.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-white/80">
                    <Icon className="h-3.5 w-3.5 text-white/40" /> {label}
                  </div>
                  <span
                    className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      log.success ? "bg-emerald-500/15 text-emerald-400" : "bg-red-500/15 text-red-400"
                    }`}
                  >
                    {log.success ? <Check className="h-2.5 w-2.5" /> : <AlertTriangle className="h-2.5 w-2.5" />}
                    {log.success ? "Enviado" : "Falhou"}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[10.5px] text-white/35">
                  {new Date(log.createdAt).toLocaleString("pt-BR")}
                </p>
                {!log.success && log.error && (
                  <p className="mt-1 truncate text-[11px] text-red-400/70" title={log.error}>
                    {log.error}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function LembretesPage() {
  const [canal, setCanal] = useState<Channel>("email");
  const queryClient = useQueryClient();

  const { data: configs = [], isLoading } = useQuery({
    queryKey: ["charge-message-configs"],
    queryFn: () => listChargeMessageConfigsFn() as Promise<ConfigRow[]>,
  });

  const onSaved = () => queryClient.invalidateQueries({ queryKey: ["charge-message-configs"] });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <SectionLabel>Automação de cobrança</SectionLabel>
        <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">
          Lembretes de pagamento
        </h2>
        <p className="mt-1.5 text-sm text-white/55">
          Configure até 3 lembretes automáticos por canal para cobranças PIX pendentes, com desconto
          opcional, e uma mensagem de agradecimento enviada quando o pagamento é confirmado.
        </p>
      </div>

      <Banner
        src="/images/email-banner.png"
        alt="Pintura em tons de laranja representando comunicação e mensagens"
      >
        <SectionLabel className="text-[#ff8a3d]">Recuperação automática</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">
          Nunca mais perca uma cobrança pendente
        </h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Dispare lembretes com desconto crescente, no horário certo, sem levantar um dedo.
        </p>
      </Banner>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <div className="flex gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1.5">
            {([
              { key: "email" as const, label: "Email", icon: Mail },
              { key: "whatsapp" as const, label: "WhatsApp", icon: MessageCircle },
            ]).map((c) => (
              <button
                key={c.key}
                onClick={() => setCanal(c.key)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-medium transition-colors ${
                  canal === c.key ? "bg-[#ff6a00] text-white" : "text-white/55 hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                <c.icon className="h-4 w-4" /> {c.label}
              </button>
            ))}
          </div>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-white/40" />
            </div>
          ) : (
            <motion.div
              key={canal}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            >
              <ChannelPanel channel={canal} configs={configs} onSaved={onSaved} />
            </motion.div>
          )}
        </div>

        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <RecentDispatches />
        </div>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/app/config/lembretes")({
  component: LembretesPage,
});
