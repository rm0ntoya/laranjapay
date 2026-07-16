import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  MessageCircle, Send, CheckCircle2, Clock, XCircle, Zap, Gem, BellRing, QrCode, Check, CheckCheck,
  Loader2, AlertTriangle,
} from "lucide-react";
import { formatBRL } from "@/lib/mock-data";
import { Banner } from "@/components/ui-pro/glass/Banner";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { criarCobrancaWhatsappFn, listarCobrancasWhatsappFn } from "@/lib/api/cobranca-whatsapp.functions";

export const Route = createFileRoute("/app/cobrar-whatsapp")({
  head: () => ({ meta: [{ title: "Cobrar por WhatsApp — LaranjaPay" }] }),
  component: CobrarWhatsappPage,
});

const DEFAULT_PRIMARY = "#E25A12";
const DEFAULT_ACCENT = "#C24A0E";

function StatusBadge({ status }: { status: "pending" | "paid" | "expired" }) {
  const map = {
    paid: { icon: CheckCircle2, cls: "bg-emerald-500/15 text-emerald-400", label: "Pago" },
    pending: { icon: Clock, cls: "bg-[#ffb566]/15 text-[#ffb566]", label: "Pendente" },
    expired: { icon: XCircle, cls: "bg-red-500/15 text-red-400", label: "Expirado" },
  } as const;
  const { icon: Icon, cls, label } = map[status] ?? map.pending;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide ${cls}`}>
      <Icon className="h-3 w-3" /> {label}
    </span>
  );
}

function formatPhone(raw: string) {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

function CobrarWhatsappPage() {
  const queryClient = useQueryClient();
  const [valor, setValor] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [descricao, setDescricao] = useState("");
  const [wallet, setWallet] = useState<"onlyup" | "ggpix">("onlyup");
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [result, setResult] = useState<{ valor: number; recipientPhone: string | null; whatsappSent: boolean; whatsappRestricted: boolean } | null>(null);
  const [error, setError] = useState("");

  const numericValor = Number(valor.replace(/\D/g, "")) / 100;

  const handleValorChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "");
  };

  const { data: cobrancas = [], isLoading: listLoading } = useQuery({
    queryKey: ["cobrancas-whatsapp"],
    queryFn: () => listarCobrancasWhatsappFn(),
  });

  const criar = useMutation({
    mutationFn: () =>
      criarCobrancaWhatsappFn({
        data: {
          valorReais: numericValor,
          recipientPhone: recipientPhone.replace(/\D/g, ""),
          descricao: descricao || undefined,
          primaryColor: DEFAULT_PRIMARY,
          accentColor: DEFAULT_ACCENT,
          wallet,
          remindersEnabled,
        },
      }),
    onSuccess: (r) => {
      setResult({ valor: r.valor, recipientPhone: r.recipientPhone, whatsappSent: r.whatsappSent, whatsappRestricted: r.whatsappRestricted });
      setValor("");
      setDescricao("");
      setRecipientPhone("");
      queryClient.invalidateQueries({ queryKey: ["cobrancas-whatsapp"] });
      if (r.whatsappRestricted) {
        toast.warning("Cobrança criada, mas esse número está com restrição no WhatsApp e não recebeu a mensagem. Compartilhe o link manualmente.");
      } else if (!r.whatsappSent) {
        toast.warning("Cobrança criada, mas a mensagem de WhatsApp não pôde ser enviada. Tente reenviar ou compartilhe o link manualmente.");
      } else {
        toast.success("Cobrança enviada por WhatsApp!");
      }
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Não foi possível criar a cobrança.");
    },
  });

  const phoneDigits = recipientPhone.replace(/\D/g, "");
  const canSubmit = numericValor > 0 && phoneDigits.length >= 10 && phoneDigits.length <= 13;

  const submit = () => {
    setError("");
    setResult(null);
    if (!numericValor) {
      setError("Informe o valor da cobrança.");
      return;
    }
    if (phoneDigits.length < 10 || phoneDigits.length > 13) {
      setError("Informe um telefone válido do destinatário (com DDD).");
      return;
    }
    criar.mutate();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <SectionLabel>Vendas</SectionLabel>
        <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">Cobrar por WhatsApp</h2>
        <p className="mt-1.5 text-sm text-white/55">
          Envia uma cobrança PIX direto pro WhatsApp de quem vai pagar, com QR code e código copia-e-cola prontos.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <GlassCard className="p-6 sm:p-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <SectionLabel className="mb-1.5 block tracking-[0.1em]">Valor</SectionLabel>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-white/40">R$</span>
                <input
                  value={valor}
                  onChange={(e) => handleValorChange(e.target.value)}
                  inputMode="decimal"
                  placeholder="0,00"
                  className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-11 pr-4 text-base font-semibold tabular-nums text-white outline-none transition-colors focus:border-[#ff6a00]/50"
                />
              </div>
            </div>
            <div>
              <SectionLabel className="mb-1.5 block tracking-[0.1em]">Telefone do destinatário</SectionLabel>
              <input
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(formatPhone(e.target.value))}
                inputMode="tel"
                placeholder="(11) 95202-9464"
                className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
          </div>

          <div className="mt-4">
            <SectionLabel className="mb-1.5 block tracking-[0.1em]">Carteira de recebimento</SectionLabel>
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
              {([
                { value: "onlyup" as const, label: "PIX Principal", Icon: Zap },
                { value: "ggpix" as const, label: "PIX Plus", Icon: Gem },
              ]).map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setWallet(value)}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${
                    wallet === value ? "bg-[#ff6a00] text-white" : "text-white/55 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <SectionLabel className="mb-1.5 block tracking-[0.1em]">
              Descrição <span className="normal-case tracking-normal text-white/30">(opcional)</span>
            </SectionLabel>
            <input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value.slice(0, 140))}
              placeholder="Ex.: Encomenda #123"
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
            />
          </div>

          <label className="mt-4 flex items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-sm">
            <input
              type="checkbox"
              checked={remindersEnabled}
              onChange={(e) => setRemindersEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#ff6a00]"
            />
            <span className="flex items-center gap-1.5 text-white/70">
              <BellRing className="h-3.5 w-3.5 text-white/40" />
              <span className="font-medium text-white/90">Enviar lembretes automáticos</span> se o cliente não pagar em 24h.
            </span>
          </label>

          {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

          <button
            onClick={submit}
            disabled={criar.isPending || !canSubmit}
            className="mt-5 flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-brand px-8 text-sm font-semibold text-white disabled:opacity-40"
          >
            {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {criar.isPending ? "Enviando…" : "Enviar cobrança por WhatsApp"}
          </button>

          {result && (
            <div
              className={`mt-4 flex items-start gap-3 rounded-xl border p-4 ${
                result.whatsappSent
                  ? "border-emerald-500/25 bg-emerald-500/[0.08]"
                  : "border-amber-500/25 bg-amber-500/[0.08]"
              }`}
            >
              {result.whatsappSent ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              )}
              <p className="text-sm text-white/80">
                Cobrança de <span className="font-semibold text-white">{formatBRL(result.valor)}</span> criada para{" "}
                <span className="font-semibold text-white">{result.recipientPhone}</span>.{" "}
                {result.whatsappRestricted
                  ? "Esse número está com restrição no WhatsApp (conta nova, sem conversa anterior) e não recebeu a mensagem."
                  : result.whatsappSent
                    ? "Mensagem enviada com sucesso."
                    : "O envio da mensagem falhou — tente novamente."}
              </p>
            </div>
          )}
        </GlassCard>

        {/* Preview do WhatsApp */}
        <div className="lg:sticky lg:top-6">
          <GlassCard className="p-5">
            <SectionLabel className="mb-3 flex items-center gap-1.5">
              <MessageCircle className="h-3.5 w-3.5" /> Prévia da mensagem
            </SectionLabel>
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0d0906]">
              <div className="flex items-center gap-2.5 border-b border-white/[0.06] px-4 py-3">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[#ff6a00]/15 text-[#ff8a3d]">
                  <MessageCircle className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[13px] font-medium text-white/85">LaranjaPay</p>
                  <p className="text-[11px] text-white/35">{recipientPhone || "(11) 95202-9464"}</p>
                </div>
              </div>
              <div className="space-y-2 p-4">
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-[#ff6a00]/[0.14] px-3.5 py-2.5">
                  <p className="text-[13px] leading-relaxed text-white/85">
                    Você recebeu uma cobrança{descricao ? ` — ${descricao}` : ""}.
                  </p>
                  <p className="mt-1.5 text-lg font-semibold tabular-nums text-white">
                    {numericValor > 0 ? formatBRL(numericValor) : "R$ 0,00"}
                  </p>
                  <div className="mt-2 grid h-20 w-20 place-items-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-white/25">
                    <QrCode className="h-7 w-7" />
                  </div>
                  <p className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-white/35">
                    agora <CheckCheck className="h-3 w-3 text-[#ff8a3d]" />
                  </p>
                </div>
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-[#ff6a00]/[0.14] px-3.5 py-2 text-right">
                  <p className="text-[12.5px] text-white/70">Pagar com PIX →</p>
                  <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/35">
                    agora <Check className="h-3 w-3" />
                  </p>
                </div>
              </div>
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Histórico */}
      <GlassCard className="p-6">
        <h3 className="mb-4 text-sm font-semibold text-white">Cobranças enviadas</h3>
        {listLoading ? (
          <div className="grid place-items-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-white/40" />
          </div>
        ) : cobrancas.length === 0 ? (
          <p className="py-8 text-center text-sm text-white/40">Nenhuma cobrança por WhatsApp enviada ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] font-mono text-[10px] uppercase tracking-wide text-white/35">
                  <th className="pb-2.5 pr-4 font-medium">Destinatário</th>
                  <th className="pb-2.5 pr-4 font-medium">Valor</th>
                  <th className="pb-2.5 pr-4 font-medium">Descrição</th>
                  <th className="pb-2.5 pr-4 font-medium">Status</th>
                  <th className="pb-2.5 font-medium">Enviado em</th>
                </tr>
              </thead>
              <tbody>
                {cobrancas.map((c) => (
                  <tr key={c.id} className="border-b border-white/[0.04] last:border-0">
                    <td className="py-3 pr-4 font-medium tabular-nums text-white/85">{c.recipientPhone}</td>
                    <td className="py-3 pr-4 tabular-nums text-white/70">{formatBRL(c.valorReais)}</td>
                    <td className="py-3 pr-4 text-white/45">{c.descricao ?? "—"}</td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={c.status as "pending" | "paid" | "expired"} />
                    </td>
                    <td className="py-3 text-white/40">
                      {c.whatsappSentAt ? new Date(c.whatsappSentAt).toLocaleString("pt-BR") : "Não enviado"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      {/* Banner */}
      <Banner
        src="/images/whatsapp-banner.png"
        alt="Pintura de uma freira com olhar sério, em tons de laranja"
      >
        <SectionLabel className="text-[#ff8a3d]">Onde o cliente já está</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Cobrança que chega e converte</h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Sem app novo, sem cadastro — o cliente paga direto do WhatsApp que já usa todo dia.
        </p>
      </Banner>
    </div>
  );
}
