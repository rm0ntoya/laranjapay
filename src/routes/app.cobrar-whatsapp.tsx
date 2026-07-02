import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MessageCircle, Loader2, CheckCircle2, AlertTriangle, Clock, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBRL } from "@/lib/mock-data";
import { criarCobrancaWhatsappFn, listarCobrancasWhatsappFn } from "@/lib/api/cobranca-whatsapp.functions";

export const Route = createFileRoute("/app/cobrar-whatsapp")({
  head: () => ({ meta: [{ title: "Cobrar por WhatsApp — LaranjaPay" }] }),
  component: CobrarWhatsappPage,
});

const DEFAULT_PRIMARY = "#E25A12";
const DEFAULT_ACCENT = "#C24A0E";

function StatusBadge({ status }: { status: "pending" | "paid" | "expired" }) {
  if (status === "paid") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-success/15 px-2.5 py-1 text-xs font-semibold text-success">
        <CheckCircle2 className="h-3.5 w-3.5" /> Pago
      </span>
    );
  }
  if (status === "expired") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/15 px-2.5 py-1 text-xs font-semibold text-destructive">
        <XCircle className="h-3.5 w-3.5" /> Expirado
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-600">
      <Clock className="h-3.5 w-3.5" /> Pendente
    </span>
  );
}

function CobrarWhatsappPage() {
  const queryClient = useQueryClient();
  const [valor, setValor] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [descricao, setDescricao] = useState("");
  const [primaryColor, setPrimaryColor] = useState(DEFAULT_PRIMARY);
  const [accentColor, setAccentColor] = useState(DEFAULT_ACCENT);
  const [wallet, setWallet] = useState<"onlyup" | "ggpix">("onlyup");
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [result, setResult] = useState<{ valor: number; recipientPhone: string | null; whatsappSent: boolean } | null>(null);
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
          primaryColor,
          accentColor,
          wallet,
          remindersEnabled,
        },
      }),
    onSuccess: (r) => {
      setResult({ valor: r.valor, recipientPhone: r.recipientPhone, whatsappSent: r.whatsappSent });
      setValor("");
      setDescricao("");
      setRecipientPhone("");
      queryClient.invalidateQueries({ queryKey: ["cobrancas-whatsapp"] });
      if (!r.whatsappSent) {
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
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
          <MessageCircle className="h-6 w-6 text-lp-orange" /> Cobrar por WhatsApp
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Envie uma cobrança PIX diretamente para o WhatsApp de quem vai pagar — com QR code e código copia-e-cola prontos.
        </p>
      </div>

      <div className="rounded-3xl border border-border bg-card p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Valor</label>
            <input
              value={valor}
              onChange={(e) => handleValorChange(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-base font-medium text-foreground outline-none focus:border-lp-orange"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Telefone do destinatário</label>
            <input
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              inputMode="tel"
              placeholder="(11) 95202-9464"
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-base font-medium text-foreground outline-none focus:border-lp-orange"
            />
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Carteira de recebimento</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setWallet("onlyup")}
              className={cn(
                "rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors",
                wallet === "onlyup"
                  ? "border-lp-orange bg-lp-orange/10 text-lp-orange"
                  : "border-border bg-background text-muted-foreground",
              )}
            >
              PIX Principal
            </button>
            <button
              type="button"
              onClick={() => setWallet("ggpix")}
              className={cn(
                "rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors",
                wallet === "ggpix"
                  ? "border-lp-orange bg-lp-orange/10 text-lp-orange"
                  : "border-border bg-background text-muted-foreground",
              )}
            >
              PIX Plus
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Descrição <span className="normal-case tracking-normal text-muted-foreground/70">(opcional)</span>
          </label>
          <input
            value={descricao}
            onChange={(e) => setDescricao(e.target.value.slice(0, 140))}
            placeholder="Ex.: Pedido #123"
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-base font-medium text-foreground outline-none focus:border-lp-orange"
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Cor principal</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="h-11 w-14 cursor-pointer rounded-lg border border-border bg-background"
              />
              <span className="text-sm text-muted-foreground">{primaryColor}</span>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Cor de destaque</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-11 w-14 cursor-pointer rounded-lg border border-border bg-background"
              />
              <span className="text-sm text-muted-foreground">{accentColor}</span>
            </div>
          </div>
        </div>

        <label className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={remindersEnabled}
            onChange={(e) => setRemindersEnabled(e.target.checked)}
          />
          Enviar lembretes automáticos
        </label>

        {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

        <button
          onClick={submit}
          disabled={criar.isPending || !canSubmit}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand py-3.5 text-sm font-semibold text-primary-foreground disabled:opacity-50 sm:w-auto sm:px-8"
        >
          {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
          {criar.isPending ? "Enviando…" : "Enviar cobrança por WhatsApp"}
        </button>

        {result && (
          <div
            className={cn(
              "mt-4 flex items-start gap-3 rounded-xl border p-4",
              result.whatsappSent ? "border-success/30 bg-success/10" : "border-amber-500/30 bg-amber-500/10",
            )}
          >
            {result.whatsappSent ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            )}
            <p className="text-sm text-foreground">
              Cobrança de <span className="font-semibold">{formatBRL(result.valor)}</span> criada para{" "}
              <span className="font-semibold">{result.recipientPhone}</span>.{" "}
              {result.whatsappSent ? "Mensagem enviada com sucesso." : "O envio da mensagem falhou — tente novamente."}
            </p>
          </div>
        )}
      </div>

      <div className="rounded-3xl border border-border bg-card p-6">
        <h2 className="mb-4 text-lg font-semibold text-foreground">Cobranças enviadas</h2>
        {listLoading ? (
          <div className="grid place-items-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : cobrancas.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Nenhuma cobrança por WhatsApp enviada ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="pb-2 pr-4 font-medium">Destinatário</th>
                  <th className="pb-2 pr-4 font-medium">Valor</th>
                  <th className="pb-2 pr-4 font-medium">Descrição</th>
                  <th className="pb-2 pr-4 font-medium">Status</th>
                  <th className="pb-2 font-medium">Enviado em</th>
                </tr>
              </thead>
              <tbody>
                {cobrancas.map((c) => (
                  <tr key={c.id} className="border-b border-border/60 last:border-0">
                    <td className="py-3 pr-4 font-medium text-foreground">{c.recipientPhone}</td>
                    <td className="py-3 pr-4 text-foreground">{formatBRL(c.valorReais)}</td>
                    <td className="py-3 pr-4 text-muted-foreground">{c.descricao ?? "—"}</td>
                    <td className="py-3 pr-4">
                      <StatusBadge status={c.status as "pending" | "paid" | "expired"} />
                    </td>
                    <td className="py-3 text-muted-foreground">
                      {c.whatsappSentAt ? new Date(c.whatsappSentAt).toLocaleString("pt-BR") : "Não enviado"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
