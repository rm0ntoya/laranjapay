import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Mail, Send, Loader2, CheckCircle2, Clock, XCircle, Zap, Gem, BellRing, QrCode,
} from "lucide-react";
import { formatBRL } from "@/lib/mock-data";
import { Banner } from "@/components/ui-pro/glass";
import { criarCobrancaEmailFn, listarCobrancasEmailFn } from "@/lib/api/cobranca-email.functions";

export const Route = createFileRoute("/app/cobrar-email")({
  head: () => ({ meta: [{ title: "Cobrar por Email — LaranjaPay" }] }),
  component: CobrarEmailPage,
});

const DEFAULT_PRIMARY = "#E25A12";
const DEFAULT_ACCENT = "#C24A0E";

type ServerStatus = "pending" | "paid" | "expired";

function StatusBadge({ status }: { status: ServerStatus }) {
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

function CobrarEmailPage() {
  const queryClient = useQueryClient();
  const [valor, setValor] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [descricao, setDescricao] = useState("");
  const [wallet, setWallet] = useState<"onlyup" | "ggpix">("onlyup");
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [result, setResult] = useState<{ valor: number; recipientEmail: string; emailSent: boolean } | null>(null);
  const [error, setError] = useState("");

  const numericValor = Number(valor.replace(/\D/g, "")) / 100;

  const handleValorChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "");
  };

  const { data: cobrancas = [], isLoading: listLoading } = useQuery({
    queryKey: ["cobrancas-email"],
    queryFn: () => listarCobrancasEmailFn(),
  });

  const criar = useMutation({
    mutationFn: () =>
      criarCobrancaEmailFn({
        data: {
          valorReais: numericValor,
          recipientEmail: recipientEmail.trim(),
          descricao: descricao || undefined,
          primaryColor: DEFAULT_PRIMARY,
          accentColor: DEFAULT_ACCENT,
          wallet,
          remindersEnabled,
        },
      }),
    onSuccess: (r) => {
      setResult({ valor: r.valor, recipientEmail: r.recipientEmail, emailSent: r.emailSent });
      setValor("");
      setDescricao("");
      setRecipientEmail("");
      queryClient.invalidateQueries({ queryKey: ["cobrancas-email"] });
      if (!r.emailSent) {
        toast.warning("Cobrança criada, mas o email não pôde ser enviado. Tente reenviar ou compartilhe o link manualmente.");
      } else {
        toast.success("Cobrança enviada por email!");
      }
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Não foi possível criar a cobrança.");
    },
  });

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const emailValido = EMAIL_RE.test(recipientEmail.trim());
  const canSubmit = numericValor > 0 && emailValido;

  const submit = () => {
    setError("");
    setResult(null);
    if (!numericValor) {
      setError("Informe o valor da cobrança.");
      return;
    }
    if (!emailValido) {
      setError("Informe um email válido do destinatário.");
      return;
    }
    criar.mutate();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">Vendas</p>
        <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">Cobrar por e-mail</h2>
        <p className="mt-1.5 text-sm text-white/55">
          Envia uma cobrança PIX direto pro e-mail de quem vai pagar, com QR code e código copia-e-cola prontos.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl sm:p-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Valor</label>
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
              <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
                E-mail do destinatário
              </label>
              <input
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                type="email"
                placeholder="cliente@email.com"
                className="h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">Carteira de recebimento</label>
            <div className="inline-flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
              {([
                { key: "onlyup" as const, label: "PIX Principal", Icon: Zap },
                { key: "ggpix" as const, label: "PIX Plus", Icon: Gem },
              ]).map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setWallet(key)}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${
                    wallet === key ? "bg-[#ff6a00] text-white" : "text-white/55 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4">
            <label className="mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40">
              Descrição <span className="normal-case tracking-normal text-white/30">(opcional)</span>
            </label>
            <input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value.slice(0, 140))}
              placeholder="Ex.: Fatura #123"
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
            className="mt-5 flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-brand px-8 text-sm font-semibold text-primary-foreground disabled:opacity-40"
          >
            {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {criar.isPending ? "Enviando…" : "Enviar cobrança por e-mail"}
          </button>

          {result && (
            <div
              className={`mt-4 flex items-start gap-3 rounded-xl border p-4 ${
                result.emailSent
                  ? "border-emerald-500/25 bg-emerald-500/[0.08]"
                  : "border-amber-500/30 bg-amber-500/10"
              }`}
            >
              <CheckCircle2 className={`mt-0.5 h-5 w-5 shrink-0 ${result.emailSent ? "text-emerald-400" : "text-amber-500"}`} />
              <p className="text-sm text-white/80">
                Cobrança de <span className="font-semibold text-white">{formatBRL(result.valor)}</span> criada pra{" "}
                <span className="font-semibold text-white">{result.recipientEmail}</span>.{" "}
                {result.emailSent ? "Email enviado com sucesso." : "O envio do email falhou — tente novamente."}
              </p>
            </div>
          )}
        </div>

        {/* Preview do email */}
        <div className="lg:sticky lg:top-6">
          <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-5 backdrop-blur-xl">
            <p className="mb-3 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
              <Mail className="h-3.5 w-3.5" /> Prévia do e-mail
            </p>
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0d0906]">
              <div className="space-y-1 border-b border-white/[0.06] px-4 py-3 text-[12px]">
                <p className="text-white/40">
                  De: <span className="text-white/70">LaranjaPay &lt;cobrancas@laranjapay.com&gt;</span>
                </p>
                <p className="text-white/40">
                  Para: <span className="text-white/70">{recipientEmail || "cliente@email.com"}</span>
                </p>
                <p className="text-white/40">
                  Assunto: <span className="text-white/70">Você recebeu uma cobrança{descricao ? ` — ${descricao}` : ""}</span>
                </p>
              </div>
              <div className="p-5 text-center">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-white/35">Valor a pagar</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums text-white">
                  {numericValor > 0 ? formatBRL(numericValor) : "R$ 0,00"}
                </p>
                <div className="mx-auto mt-4 grid h-24 w-24 place-items-center rounded-xl border border-white/[0.1] bg-white/[0.03] text-white/25">
                  <QrCode className="h-9 w-9" />
                </div>
                <div className="btn-brand mt-4 flex h-10 w-full items-center justify-center rounded-lg bg-gradient-brand text-[13px] font-semibold text-primary-foreground">
                  Pagar com PIX
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Histórico */}
      <div className="rounded-3xl border border-white/[0.08] bg-black/40 p-6 backdrop-blur-xl">
        <h3 className="mb-4 text-sm font-semibold text-white">Cobranças enviadas</h3>
        {listLoading ? (
          <div className="grid place-items-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-white/40" />
          </div>
        ) : cobrancas.length === 0 ? (
          <p className="py-8 text-center text-sm text-white/40">Nenhuma cobrança por e-mail enviada ainda.</p>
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
                  <motion.tr
                    key={c.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="border-b border-white/[0.04] last:border-0"
                  >
                    <td className="py-3 pr-4 font-medium text-white/85">{c.recipientEmail}</td>
                    <td className="py-3 pr-4 tabular-nums text-white/70">{formatBRL(c.valorReais)}</td>
                    <td className="py-3 pr-4 text-white/45">{c.descricao ?? "—"}</td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={c.status as ServerStatus} />
                    </td>
                    <td className="py-3 text-white/40">
                      {c.emailSentAt ? new Date(c.emailSentAt).toLocaleString("pt-BR") : "Não enviado"}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Banner */}
      <Banner
        src="/images/email-banner.png"
        alt="Pintura de uma máscara com bigode e capuz vermelho, em tons de laranja"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#ff8a3d]">Direto na caixa de entrada</p>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">Cobrança que ninguém ignora</h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          QR code, código copia-e-cola e lembrete automático — tudo isso já dentro do e-mail que o cliente recebe.
        </p>
      </Banner>
    </div>
  );
}
