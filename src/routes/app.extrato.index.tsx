import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Search, Download, X, ArrowDownLeft, ArrowUpRight, Minus, Copy, Check, Share2, Webhook, RefreshCcw,
} from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { formatBRL, formatDate, formatDateLong, formatTime } from "@/lib/mock-data";
import { listarTransacoesFn, reenviarWebhookFn } from "@/lib/api/extrato.functions";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Banner } from "@/components/ui-pro/glass/Banner";
import { SkeletonBlock, SkeletonTableRows } from "@/components/ui-pro/SkeletonBlock";

// Shape real derivado do server fn (adapter toTxView). Só produz tipo
// "recebido"|"enviado" em runtime; banco/documento/descricao vêm undefined.
type Transacao = Awaited<ReturnType<typeof listarTransacoesFn>>[number];
type Tipo = Transacao["tipo"];
type Status = Transacao["status"];

const FILTERS = [
  { key: "todos", label: "Todos" },
  { key: "recebido", label: "Recebidos" },
  { key: "enviado", label: "Enviados" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

const TIPO_LABEL: Record<Tipo, string> = { recebido: "Recebido", enviado: "Enviado", taxa: "Taxa" };
const STATUS_LABEL: Record<Status, string> = { concluido: "Concluído", pendente: "Pendente", falhou: "Falhou" };
const STATUS_CLASS: Record<Status, string> = {
  concluido: "bg-emerald-500/15 text-emerald-400",
  pendente: "bg-[#ffb566]/15 text-[#ffb566]",
  falhou: "bg-red-500/15 text-red-400",
};

const searchSchema = z.object({
  tipo: z.enum(["todos", "recebido", "enviado"]).optional().default("todos"),
  q: z.string().optional().default(""),
});

export const Route = createFileRoute("/app/extrato/")({
  validateSearch: searchSchema,
  head: () => ({ meta: [{ title: "Extrato — LaranjaPay" }] }),
  loader: () => listarTransacoesFn(),
  component: Extrato,
  pendingComponent: ExtratoSkeleton,
  errorComponent: ExtratoError,
});

function groupLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.floor((today.getTime() - d.getTime()) / 86400000);
  if (diff <= 0) return "Hoje";
  if (diff === 1) return "Ontem";
  return formatDateLong(iso);
}

/** Escapa um campo para CSV (separador `;`, padrão aceito pelo Excel pt-BR). */
function csvField(value: string): string {
  if (/[;"\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

/** Serializa as transações já carregadas em CSV e dispara o download — 100% client-side. */
function exportCsv(rows: Transacao[]) {
  const header = ["Data", "Hora", "Tipo", "Contraparte", "Status", "Valor bruto (R$)", "Taxa (R$)", "Valor líquido (R$)"];
  const lines = rows.map((t) =>
    [
      formatDate(t.data),
      formatTime(t.data),
      TIPO_LABEL[t.tipo],
      csvField(t.contraparte),
      STATUS_LABEL[t.status],
      (t.valorBruto ?? t.valor).toFixed(2).replace(".", ","),
      (t.taxa ?? 0).toFixed(2).replace(".", ","),
      (t.valorLiquido ?? t.valor).toFixed(2).replace(".", ","),
    ]
      .map(csvField)
      .join(";"),
  );
  const csv = [header.join(";"), ...lines].join("\r\n");
  const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `extrato-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function TxIcon({ tipo }: { tipo: Tipo }) {
  const Icon = tipo === "recebido" ? ArrowDownLeft : tipo === "enviado" ? ArrowUpRight : Minus;
  const tint =
    tipo === "recebido"
      ? "bg-emerald-500/15 text-emerald-400"
      : tipo === "enviado"
        ? "bg-[#ff6a00]/15 text-[#ff8a3d]"
        : "bg-white/[0.06] text-white/50";
  return (
    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${tint}`}>
      <Icon className="h-4 w-4" />
    </span>
  );
}

/* ---------------------------------- Receipt ---------------------------------- */

function ReceiptModal({
  tx, onClose, onReenviarWebhook,
}: {
  tx: Transacao;
  onClose: () => void;
  onReenviarWebhook: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const status = tx.status;
  const sign = tx.tipo === "recebido" ? "+" : "−";
  const Icon = tx.tipo === "recebido" ? ArrowDownLeft : tx.tipo === "enviado" ? ArrowUpRight : Minus;

  const temTaxa = tx.taxa != null && tx.taxa > 0;

  const rows: [string, string | undefined][] = [
    ["Data e hora", `${formatDate(tx.data)} às ${formatTime(tx.data)}`],
    ["Tipo", tx.tipo === "taxa" ? "Taxa" : `PIX ${TIPO_LABEL[tx.tipo].toLowerCase()}`],
    ["Contraparte", tx.banco ? `${tx.contraparte} · ${tx.banco}` : tx.contraparte],
    ["CPF/CNPJ", tx.documento],
    ["Descrição", tx.descricao],
    ...(temTaxa
      ? ([
          ["Valor bruto", formatBRL(tx.valorBruto ?? tx.valor)],
          ["Taxa", `− ${formatBRL(tx.taxa!)}`],
          ["Valor líquido", formatBRL(tx.valorLiquido ?? tx.valor)],
        ] as [string, string | undefined][])
      : []),
  ];

  function copiarId() {
    navigator.clipboard?.writeText(tx.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="relative w-full max-w-[380px]">
        {/* Paper receipt */}
        <div
          className="relative overflow-hidden bg-[#f6f1e7] text-[#1a1a1a] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.7)]"
          style={{
            maskImage:
              "radial-gradient(circle 7px at 16px 0, transparent 7px, black 7.5px), radial-gradient(circle 7px at calc(100% - 16px) 0, transparent 7px, black 7.5px), radial-gradient(circle 7px at 16px 100%, transparent 7px, black 7.5px), radial-gradient(circle 7px at calc(100% - 16px) 100%, transparent 7px, black 7.5px)",
            maskComposite: "intersect",
            WebkitMaskImage:
              "radial-gradient(circle 7px at 16px 0, transparent 7px, black 7.5px), radial-gradient(circle 7px at calc(100% - 16px) 0, transparent 7px, black 7.5px), radial-gradient(circle 7px at 16px 100%, transparent 7px, black 7.5px), radial-gradient(circle 7px at calc(100% - 16px) 100%, transparent 7px, black 7.5px)",
          }}
        >
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="absolute right-3 top-3 z-10 grid h-7 w-7 place-items-center rounded-full bg-black/[0.06] text-black/50 transition-colors hover:bg-black/[0.12] hover:text-black"
          >
            <X className="h-3.5 w-3.5" />
          </button>

          <div className="px-6 pb-4 pt-8 text-center font-mono">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-black/50">LaranjaPay</p>
            <p className="mt-0.5 text-[10px] uppercase tracking-[0.14em] text-black/35">Comprovante de transação</p>

            <span className="mx-auto mt-4 grid h-12 w-12 place-items-center rounded-full border border-black/10 bg-black/[0.04]">
              <Icon className="h-5 w-5" />
            </span>
            <p className="mt-2 text-[12px] text-black/50">{TIPO_LABEL[tx.tipo]}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{sign} {formatBRL(tx.valor)}</p>
            <span className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] uppercase tracking-wide ${
              status === "concluido" ? "bg-emerald-600/10 text-emerald-700" : status === "pendente" ? "bg-amber-600/10 text-amber-700" : "bg-red-600/10 text-red-700"
            }`}>
              {STATUS_LABEL[status]}
            </span>
          </div>

          <div className="mx-6 border-t border-dashed border-black/20" />

          <div className="px-6 py-3 font-mono">
            <p className="pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-black/40">Detalhes</p>
            <div className="divide-y divide-black/[0.08]">
              {rows.filter(([, v]) => v).map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 py-2.5">
                  <span className="text-[12px] text-black/45">{label}</span>
                  <span className="max-w-[60%] text-right text-[12.5px] font-medium">{value}</span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 py-2.5">
                <span className="text-[12px] text-black/45">ID da transação</span>
                <button onClick={copiarId} className="flex items-center gap-1.5 text-[12px] font-medium hover:text-black/70">
                  <span className="truncate">{tx.id}</span>
                  {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3 text-black/35" />}
                </button>
              </div>
            </div>
          </div>

          {status === "falhou" && (
            <div className="mx-6 mb-2 rounded-lg bg-red-600/[0.08] p-3 font-mono text-[11.5px] text-red-700">
              Motivo: saldo insuficiente no momento da transferência.
            </div>
          )}

          <div className="mx-6 border-t border-dashed border-black/20" />

          <div className="px-6 pb-6 pt-4 text-center font-mono">
            <p className="text-[10px] text-black/30">
              Emitido em {formatDate(new Date().toISOString())} · laranjapay.com
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          <button className="btn-brand flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white">
            <Share2 className="h-4 w-4" /> Compartilhar comprovante
          </button>
          {tx.geradaPorApi && status === "concluido" && (
            <button
              onClick={onReenviarWebhook}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-black/40 text-sm font-semibold text-white/80 backdrop-blur-xl transition-colors hover:border-white/25 hover:text-white"
            >
              <Webhook className="h-4 w-4" /> Reenviar webhook
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------- Page ---------------------------------- */

function Extrato() {
  const transacoes = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const [selected, setSelected] = useState<Transacao | null>(null);
  const [webhookDialog, setWebhookDialog] = useState<Transacao | null>(null);
  const [reenviando, setReenviando] = useState(false);

  // Buffer local pro input responder a cada tecla; a URL só é atualizada após debounce.
  const [buscaInput, setBuscaInput] = useState(search.q);

  useEffect(() => {
    setBuscaInput(search.q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.q]);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (buscaInput !== search.q) {
        navigate({ search: (prev) => ({ ...prev, q: buscaInput || undefined }), replace: true });
      }
    }, 300);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buscaInput]);

  const setTipo = (tipo: FilterKey) =>
    navigate({ search: (prev) => ({ ...prev, tipo: tipo === "todos" ? undefined : tipo }), replace: true });

  const clearFilters = () => {
    setBuscaInput("");
    navigate({ search: {}, replace: true });
  };

  const filtered = useMemo(
    () =>
      transacoes.filter((t) => {
        if (search.tipo !== "todos" && t.tipo !== search.tipo) return false;
        if (search.q && !t.contraparte.toLowerCase().includes(search.q.toLowerCase())) return false;
        return true;
      }),
    [transacoes, search.tipo, search.q],
  );

  const groups = useMemo(() => {
    const map = new Map<string, Transacao[]>();
    for (const t of filtered) {
      const k = groupLabel(t.data);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(t);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const hasFilters = search.tipo !== "todos" || search.q !== "";

  const reenviarWebhook = async (tx: Transacao) => {
    setReenviando(true);
    try {
      await reenviarWebhookFn({ data: { id: tx.id } });
      toast.success("Webhook reenviado.");
      setWebhookDialog(null);
    } catch {
      toast.error("Não foi possível reenviar o webhook.");
    } finally {
      setReenviando(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionLabel>Movimentações</SectionLabel>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">Extrato</h2>
          <p className="mt-1.5 text-sm text-white/55">Todas as suas movimentações, uma por uma.</p>
        </div>
        <button
          onClick={() => exportCsv(filtered)}
          disabled={filtered.length === 0}
          className="flex h-10 items-center gap-2 rounded-xl border border-white/[0.1] px-4 text-[13px] font-medium text-white/80 transition-colors hover:border-white/25 hover:text-white disabled:opacity-40"
        >
          <Download className="h-4 w-4" /> Exportar CSV
        </button>
      </div>

      <Banner src="/images/painel-elite.png" alt="Retratos de figuras icônicas do cinema">
        <SectionLabel className="text-[#ff8a3d]">Nada se perde</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Cada centavo, documentado</h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Toda movimentação vira um comprovante — clique numa transação pra ver o detalhe completo.
        </p>
      </Banner>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setTipo(f.key)}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                search.tipo === f.key ? "border-transparent bg-[#ff6a00] text-white" : "border-white/[0.1] text-white/60 hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <input
            value={buscaInput}
            onChange={(e) => setBuscaInput(e.target.value)}
            placeholder="Buscar por contraparte"
            className="h-10 w-full rounded-full border border-white/[0.08] bg-white/[0.03] pl-10 pr-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
          />
        </div>
      </div>

      {hasFilters && (
        <div className="flex flex-wrap items-center gap-2">
          {search.tipo !== "todos" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 text-xs font-medium text-white/70">
              {FILTERS.find((f) => f.key === search.tipo)?.label}
              <button onClick={() => setTipo("todos")} className="text-white/40 hover:text-white">
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {search.q !== "" && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-3 py-1 text-xs font-medium text-white/70">
              Busca: "{search.q}"
              <button onClick={() => setBuscaInput("")} className="text-white/40 hover:text-white">
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          <button onClick={clearFilters} className="text-xs font-medium text-[#ff8a3d] hover:underline">
            Limpar todos
          </button>
        </div>
      )}

      {groups.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-white/[0.12] bg-white/[0.02] py-16 text-center">
          <p className="text-sm font-medium text-white/60">
            {transacoes.length === 0 ? "Nenhuma transação ainda" : "Nenhuma transação encontrada"}
          </p>
          <p className="mt-1 text-[13px] text-white/35">
            {transacoes.length === 0
              ? "Suas transações aparecerão aqui assim que você receber ou enviar um pagamento."
              : "Tente ajustar os filtros ou o termo de busca."}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map(([label, items]) => (
            <div key={label}>
              <h3 className="mb-2 px-1 font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">{label}</h3>
              <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-black/40 backdrop-blur-xl">
                {items.map((t, i) => (
                  <button
                    key={t.id}
                    onClick={() => setSelected(t)}
                    className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.03] ${
                      i > 0 ? "border-t border-white/[0.05]" : ""
                    }`}
                  >
                    <TxIcon tipo={t.tipo} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-medium text-white/90">{t.contraparte}</p>
                      <p className="truncate text-[12px] text-white/40">
                        {TIPO_LABEL[t.tipo]}
                        {t.descricao ? ` · ${t.descricao}` : ""}
                      </p>
                    </div>
                    <span className="hidden shrink-0 text-[12.5px] text-white/40 sm:block">{formatTime(t.data)}</span>
                    <span className={`hidden shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide sm:inline-block ${STATUS_CLASS[t.status]}`}>
                      {STATUS_LABEL[t.status]}
                    </span>
                    <span className={`shrink-0 text-[14px] font-semibold tabular-nums ${t.tipo === "recebido" ? "text-emerald-400" : "text-white/85"}`}>
                      {t.tipo === "recebido" ? "+" : "−"} {formatBRL(t.valor)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <ReceiptModal
          tx={selected}
          onClose={() => setSelected(null)}
          onReenviarWebhook={() => {
            setWebhookDialog(selected);
            setSelected(null);
          }}
        />
      )}

      {webhookDialog && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => !reenviando && setWebhookDialog(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-white/[0.1] bg-[#0a0705] p-5">
            <div className="mb-3 flex items-center gap-2 text-red-400">
              <Webhook className="h-5 w-5 shrink-0" />
              <p className="text-sm font-semibold">Cuidado ao reenviar</p>
            </div>
            <p className="mb-4 text-sm text-white/60">
              Isso reenvia a notificação dessa cobrança pro seu sistema — se ele não checar duplicidade pelo ID da
              transação, pode creditar o valor de novo.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => reenviarWebhook(webhookDialog)}
                disabled={reenviando}
                className="flex-1 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-50"
              >
                {reenviando ? "Reenviando…" : "Reenviar mesmo assim"}
              </button>
              <button
                onClick={() => setWebhookDialog(null)}
                disabled={reenviando}
                className="flex-1 rounded-xl border border-white/[0.1] px-4 py-2.5 text-sm font-medium text-white/80 disabled:opacity-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ExtratoSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <SkeletonBlock variant="line" width={140} height="1.75rem" />
          <SkeletonBlock variant="line" width={220} height="0.875rem" />
        </div>
        <SkeletonBlock width={130} height={40} className="rounded-xl" />
      </div>
      <SkeletonBlock variant="rect" height={200} className="rounded-3xl" />
      <div className="flex flex-wrap gap-2">
        <SkeletonBlock width={70} height={32} className="rounded-full" />
        <SkeletonBlock width={90} height={32} className="rounded-full" />
        <SkeletonBlock width={90} height={32} className="rounded-full" />
      </div>
      <SkeletonTableRows rows={5} columns={4} />
    </div>
  );
}

function ExtratoError() {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-sm text-muted-foreground">Não foi possível carregar o extrato.</p>
      <button
        onClick={() => router.invalidate()}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-lp-orange px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-lp-orange-deep"
      >
        <RefreshCcw className="h-4 w-4" /> Tentar novamente
      </button>
    </div>
  );
}
