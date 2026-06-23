import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Zap, Loader2 } from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { formatBRL } from "@/lib/mock-data";
import {
  getAutoWithdrawalFn,
  saveAutoWithdrawalFn,
} from "@/lib/api/auto-withdrawal.functions";

export const Route = createFileRoute("/app/saque-automatico")({
  head: () => ({ meta: [{ title: "Saque Automático — LaranjaPay" }] }),
  component: SaqueAutomatico,
});

type PixKeyType = "cpf" | "cnpj" | "email" | "phone" | "random";

const PIX_KEY_TYPES: { value: PixKeyType; label: string }[] = [
  { value: "cpf", label: "CPF" },
  { value: "cnpj", label: "CNPJ" },
  { value: "email", label: "E-mail" },
  { value: "phone", label: "Telefone" },
  { value: "random", label: "Aleatória" },
];

const DOC_REQUIRED_TYPES: PixKeyType[] = ["email", "phone", "random"];

function formatDate(value: unknown): string | null {
  if (!value) return null;
  const d = new Date(value as string);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SaqueAutomatico() {
  const [enabled, setEnabled] = useState(false);
  const [threshold, setThreshold] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [pixKeyType, setPixKeyType] = useState<PixKeyType>("cpf");
  const [pixKey, setPixKey] = useState("");
  const [recipientDocument, setRecipientDocument] = useState("");
  const [lastRunAt, setLastRunAt] = useState<unknown>(null);
  const [error, setError] = useState("");

  const query = useQuery({
    queryKey: ["auto-withdrawal"],
    queryFn: () => getAutoWithdrawalFn(),
  });

  useEffect(() => {
    const cfg = query.data?.config;
    if (!cfg) return;
    setEnabled(cfg.enabled);
    setThreshold(
      cfg.thresholdReais
        ? formatBRL(cfg.thresholdReais).replace("R$", "").trim()
        : "",
    );
    setRecipientName(cfg.recipientName ?? "");
    setPixKeyType(cfg.pixKeyType as PixKeyType);
    setPixKey(cfg.pixKey ?? "");
    setRecipientDocument(cfg.recipientDocument ?? "");
    setLastRunAt(cfg.lastRunAt ?? null);
  }, [query.data]);

  const numericThreshold = Number(threshold.replace(/\D/g, "")) / 100;

  const handleThresholdChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setThreshold(
      digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "",
    );
  };

  const docRequired = DOC_REQUIRED_TYPES.includes(pixKeyType);

  const mutation = useMutation({
    mutationFn: () =>
      saveAutoWithdrawalFn({
        data: {
          enabled,
          thresholdReais: numericThreshold,
          pixKey: pixKey.trim(),
          pixKeyType,
          recipientName: recipientName.trim(),
          recipientDocument: recipientDocument.trim() || undefined,
        },
      }),
    onSuccess: () => {
      toast.success("Configuração salva!");
      query.refetch();
    },
    onError: (err) => {
      const msg =
        (err as { message?: string })?.message ??
        "Não foi possível salvar a configuração.";
      toast.error(msg);
    },
  });

  const salvar = () => {
    if (numericThreshold < 0.01) {
      setError("Informe um valor gatilho válido.");
      return;
    }
    if (!recipientName.trim()) {
      setError("Informe o nome do recebedor.");
      return;
    }
    if (!pixKey.trim()) {
      setError("Informe a chave PIX.");
      return;
    }
    if (docRequired && !recipientDocument.trim()) {
      setError("Informe o CPF/CNPJ do recebedor para este tipo de chave.");
      return;
    }
    setError("");
    mutation.mutate();
  };

  const inputCls =
    "h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40";

  const lastRun = formatDate(lastRunAt);

  return (
    <div className="mx-auto max-w-md space-y-5">
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="mb-2 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange-deep">
            <Zap className="h-5 w-5" />
          </span>
          <div className="flex-1">
            <h2 className="text-base font-semibold text-foreground">
              Saque Automático
            </h2>
            <p className="text-xs text-muted-foreground">
              Quando seu saldo atingir o valor definido, enviamos
              automaticamente para a chave PIX cadastrada.
            </p>
          </div>
        </div>

        {query.isLoading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </div>
        ) : query.isError ? (
          <div className="space-y-3 py-4">
            <p className="text-sm text-destructive">
              Não foi possível carregar a configuração.
            </p>
            <button
              onClick={() => query.refetch()}
              className="h-10 rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted"
            >
              Tentar novamente
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* Toggle */}
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3">
              <span className="text-sm font-medium text-foreground">
                Ativar saque automático
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => setEnabled((v) => !v)}
                className={
                  "relative h-6 w-11 shrink-0 rounded-full transition-colors " +
                  (enabled ? "bg-gradient-brand" : "bg-muted-foreground/30")
                }
              >
                <span
                  className={
                    "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-soft transition-transform " +
                    (enabled ? "translate-x-[1.375rem]" : "translate-x-0.5")
                  }
                />
              </button>
            </label>

            {/* Valor gatilho */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Valor gatilho
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-muted-foreground">
                  R$
                </span>
                <input
                  inputMode="numeric"
                  value={threshold}
                  onChange={(e) => handleThresholdChange(e.target.value)}
                  placeholder="0,00"
                  className="h-12 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-lg font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Quando o saldo atingir este valor, o saque é disparado.
              </p>
            </div>

            {/* Nome do recebedor */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Nome do recebedor
              </label>
              <input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="Ex.: João Silva"
                className={inputCls}
              />
            </div>

            {/* Tipo de chave PIX */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Tipo de chave PIX
              </label>
              <select
                value={pixKeyType}
                onChange={(e) => setPixKeyType(e.target.value as PixKeyType)}
                className={inputCls + " appearance-none"}
              >
                {PIX_KEY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Chave PIX */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Chave PIX
              </label>
              <input
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                placeholder="Chave PIX do recebedor"
                className={inputCls}
              />
            </div>

            {/* CPF/CNPJ do recebedor */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                CPF/CNPJ do recebedor
              </label>
              <input
                inputMode="numeric"
                value={recipientDocument}
                onChange={(e) => setRecipientDocument(e.target.value)}
                placeholder="Ex.: 000.000.000-00"
                className={inputCls}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {docRequired
                  ? "Obrigatório para chaves de e-mail, telefone ou aleatória."
                  : "Opcional para chaves CPF/CNPJ."}
              </p>
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            {/* Aviso */}
            <div className="rounded-xl bg-warning/15 p-3 text-xs text-warning-foreground">
              O saque automático respeita o saldo disponível na conta GGPix;
              varre o saldo até o máximo possível descontada a taxa.
            </div>

            {lastRun && (
              <p className="text-xs text-muted-foreground">
                Último saque automático: {lastRun}
              </p>
            )}

            <button
              onClick={salvar}
              disabled={mutation.isPending}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:opacity-70"
            >
              {mutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Salvar"
              )}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
