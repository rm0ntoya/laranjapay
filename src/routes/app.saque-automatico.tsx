import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Zap, Loader2, KeyRound, UserRound, Info, Check } from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { formatBRL } from "@/lib/mock-data";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Banner } from "@/components/ui-pro/glass/Banner";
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

/** Mensagem amigável de erro pro toast — nunca mostra o array bruto de issues do Zod
 *  (validação de schema) pro usuário final. */
function friendlyErrorMessage(err: unknown, fallback: string): string {
  const msg = (err as { message?: string })?.message;
  if (!msg || msg.trim().startsWith("[")) return fallback;
  return msg;
}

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
  const [justSaved, setJustSaved] = useState(false);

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
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2200);
      query.refetch();
    },
    onError: (err) => {
      toast.error(friendlyErrorMessage(err, "Não foi possível salvar a configuração."));
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (nextEnabled: boolean) =>
      saveAutoWithdrawalFn({
        data: {
          enabled: nextEnabled,
          thresholdReais: numericThreshold,
          pixKey: pixKey.trim(),
          pixKeyType,
          recipientName: recipientName.trim(),
          recipientDocument: recipientDocument.trim() || undefined,
        },
      }),
    onSuccess: (_data, nextEnabled) => {
      toast.success(nextEnabled ? "Saque automático ativado!" : "Saque automático desativado.");
      query.refetch();
    },
    onError: (err, nextEnabled) => {
      setEnabled(!nextEnabled); // reverte o switch — o save falhou, estado local não pode mentir
      toast.error(friendlyErrorMessage(err, "Não foi possível atualizar o saque automático."));
    },
  });

  // Validação compartilhada — o backend exige gatilho/chave/nome preenchidos mesmo pra
  // SALVAR desativado (enabled:false ainda manda o payload inteiro), então tanto o botão
  // "Salvar configuração" quanto o switch precisam checar isso ANTES de chamar o servidor.
  // Sem isso o switch mandava um payload vazio (threshold 0, chave "") direto pro Zod do
  // backend, que rejeitava com um array bruto de erros — aparecia pro usuário como aquele
  // toast de JSON cru, e o switch "não fazia nada" (revertia sem explicação clara).
  const validar = (): string | null => {
    if (numericThreshold < 0.01) return "Informe um valor gatilho válido.";
    if (!recipientName.trim()) return "Informe o nome do recebedor.";
    if (!pixKey.trim()) return "Informe a chave PIX.";
    if (docRequired && !recipientDocument.trim()) return "Informe o CPF/CNPJ do recebedor para este tipo de chave.";
    return null;
  };

  const handleToggle = () => {
    const next = !enabled;
    const validationError = validar();
    if (validationError) {
      setError(next ? `${validationError} (necessário para ativar o saque automático)` : validationError);
      return;
    }
    setError("");
    setEnabled(next); // feedback visual imediato; onError reverte se o save falhar
    toggleMutation.mutate(next);
  };

  const salvar = () => {
    const validationError = validar();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError("");
    mutation.mutate();
  };

  const inputCls =
    "h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50";
  const labelCls = "mb-1.5 block font-mono text-[11px] uppercase tracking-[0.1em] text-white/40";

  const lastRun = formatDate(lastRunAt);

  if (query.isLoading) {
    return (
      <div className="flex items-center gap-2 py-20 text-sm text-white/45">
        <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="mx-auto max-w-md space-y-3 py-20 text-center">
        <p className="text-sm text-red-400">Não foi possível carregar a configuração.</p>
        <button
          onClick={() => query.refetch()}
          className="h-10 rounded-xl border border-white/[0.08] px-4 text-sm font-semibold text-white hover:bg-white/[0.04]"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="mx-auto max-w-6xl space-y-6"
    >
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SectionLabel>Configuração</SectionLabel>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">
            Saque automático
          </h2>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
            enabled ? "bg-emerald-500/15 text-emerald-400" : "bg-white/[0.06] text-white/45"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${enabled ? "bg-emerald-400" : "bg-white/40"}`} />
          {enabled ? "Ativo" : "Inativo"}
        </span>
      </div>

      {/* Banner */}
      <Banner
        src="/images/saque-banner.png"
        alt="Pintura de um homem de óculos, olhar direto, em tons de laranja"
      >
        <SectionLabel className="text-[#ff8a3d]">Zero esforço</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">
          Não deixe dinheiro parado
        </h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Assim que o saldo bater o gatilho, a gente varre tudo pra sua chave PIX — sem você
          precisar lembrar.
        </p>
      </Banner>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        {/* Regra de saque */}
        <GlassCard>
          <div className="mb-5 flex items-center gap-2">
            <Zap className="h-4 w-4 text-[#ff8a3d]" />
            <h3 className="text-sm font-semibold text-white">Regra de saque</h3>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3.5">
            <span>
              <span className="block text-sm font-medium text-white/85">Saque por limite</span>
              <span className="block text-[12px] text-white/45">Quando saldo ≥ gatilho, dispara o saque</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              disabled={toggleMutation.isPending}
              onClick={handleToggle}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${
                enabled ? "bg-[#ff6a00]" : "bg-white/[0.12]"
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                  enabled ? "left-[calc(100%-1.375rem)]" : "left-0.5"
                }`}
              />
            </button>
          </label>

          <div className="mt-5">
            <label className={labelCls}>Valor gatilho</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-white/40">R$</span>
              <input
                inputMode="numeric"
                value={threshold}
                onChange={(e) => handleThresholdChange(e.target.value)}
                placeholder="0,00"
                className="h-14 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-12 pr-4 text-2xl font-semibold tabular-nums text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
            <p className="mt-1.5 text-xs text-white/45">Saca todo o saldo disponível ao atingir este valor.</p>
          </div>

          <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#ffb566]/25 bg-[#ffb566]/[0.08] p-3 text-xs leading-relaxed text-[#ffb566]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>O saque respeita o saldo disponível na conta; varre até o máximo possível, descontada a taxa.</span>
          </div>

          <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-[13px] text-white/45">
            {lastRun ? `Último saque automático: ${lastRun}` : "Nenhum saque automático executado ainda."}
          </div>
        </GlassCard>

        {/* Conta de destino */}
        <GlassCard>
          <div className="mb-5 flex items-center gap-2">
            <UserRound className="h-4 w-4 text-[#ff8a3d]" />
            <h3 className="text-sm font-semibold text-white">Conta de destino</h3>
          </div>

          <div className="space-y-4">
            <div>
              <label className={labelCls}>Nome do recebedor</label>
              <input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="Ex.: João Silva" className={inputCls} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Tipo de chave</label>
                <select value={pixKeyType} onChange={(e) => setPixKeyType(e.target.value as PixKeyType)} className={`${inputCls} appearance-none`}>
                  {PIX_KEY_TYPES.map((t) => (
                    <option key={t.value} value={t.value} className="bg-[#0a0705]">
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>CPF/CNPJ recebedor</label>
                <input
                  inputMode="numeric"
                  value={recipientDocument}
                  onChange={(e) => setRecipientDocument(e.target.value)}
                  placeholder="000.000.000-00"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>Chave PIX</label>
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
                <input
                  value={pixKey}
                  onChange={(e) => setPixKey(e.target.value)}
                  placeholder="Chave PIX do recebedor"
                  className={`${inputCls} pl-10`}
                />
              </div>
              <p className="mt-1.5 text-xs text-white/40">
                {docRequired ? "CPF/CNPJ obrigatório para e-mail, telefone ou aleatória." : "CPF/CNPJ opcional para chaves CPF/CNPJ."}
              </p>
            </div>
          </div>
        </GlassCard>
      </div>

      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

      {/* Rodapé de ação */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-black/30 px-6 py-4">
        <p className="text-xs text-white/45">
          {lastRun ? `Último saque automático: ${lastRun}` : "Nenhum saque automático executado ainda."}
        </p>
        <button
          onClick={salvar}
          disabled={mutation.isPending}
          className="btn-brand flex h-11 min-w-40 items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold text-white disabled:opacity-70"
        >
          {mutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : justSaved ? (
            <>
              <Check className="h-4 w-4" /> Salvo!
            </>
          ) : (
            "Salvar configuração"
          )}
        </button>
      </div>
    </motion.div>
  );
}
