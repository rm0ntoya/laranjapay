import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownRight,
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Landmark,
  Zap,
  Gem,
  Plus,
  Trash2,
  Loader2,
  Wallet as WalletIcon,
} from "lucide-react";
import { toast } from "sonner";
import { formatBRL } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { SkeletonBlock } from "@/components/ui-pro/SkeletonBlock";
import { EmptyState } from "@/components/ui-pro/EmptyState";
import { SecurityKeypad } from "@/components/security/SecurityKeypad";
import {
  listWithdrawalKeysFn,
  addWithdrawalKeyFn,
  removeWithdrawalKeyFn,
  previewSaqueFn,
  executarSaqueFn,
} from "@/lib/api/withdraw.functions";
import type { WalletId } from "@/lib/payments/types";

export const Route = createFileRoute("/app/sacar")({
  head: () => ({ meta: [{ title: "Sacar — LaranjaPay" }] }),
  component: Sacar,
});

const WALLET_ICON: Record<WalletId, typeof Zap> = { onlyup: Zap, ggpix: Gem, asaas: Landmark, efi: WalletIcon };
const WALLET_LABEL: Record<WalletId, string> = { onlyup: "PIX Principal", ggpix: "PIX Plus", asaas: "PIX Turbo", efi: "PIX Temporário" };
const PIX_KEY_TYPES = [
  { value: "cpf", label: "CPF" },
  { value: "cnpj", label: "CNPJ" },
  { value: "email", label: "E-mail" },
  { value: "phone", label: "Telefone" },
  { value: "random", label: "Chave aleatória" },
] as const;

type Step = "keys" | "scope" | "amount" | "confirm" | "success";
type Scope = WalletId | "all";

function inputCls() {
  return "h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40";
}

function Sacar() {
  const qc = useQueryClient();
  const [step, setStep] = useState<Step>("keys");
  const [showAddKey, setShowAddKey] = useState(false);
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  const [scope, setScope] = useState<Scope>("all");
  const [modo, setModo] = useState<"tudo" | "valor">("tudo");
  const [valor, setValor] = useState("");
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [legResults, setLegResults] = useState<Array<{ wallet: WalletId; amountReais: number; feeReais: number; status: string; error?: string }>>([]);

  // form de nova chave
  const [newLabel, setNewLabel] = useState("");
  const [newPixKey, setNewPixKey] = useState("");
  const [newPixKeyType, setNewPixKeyType] = useState<(typeof PIX_KEY_TYPES)[number]["value"]>("random");
  const [newRecipientName, setNewRecipientName] = useState("");
  const [newRecipientDoc, setNewRecipientDoc] = useState("");
  const [addingKey, setAddingKey] = useState(false);
  const [addKeyError, setAddKeyError] = useState("");

  const { data: keysData, isLoading: keysLoading } = useQuery({
    queryKey: ["withdrawal-keys"],
    queryFn: () => listWithdrawalKeysFn(),
  });
  const keys = keysData ?? [];

  const { data: previewAll, isLoading: previewLoading } = useQuery({
    queryKey: ["saque-preview-all"],
    queryFn: () => previewSaqueFn({ data: { scope: "all" } }),
  });
  const walletsComSaldo = previewAll ?? [];

  useEffect(() => {
    if (!keysLoading && keys.length > 0 && !selectedKeyId) setSelectedKeyId(keys[0].id);
  }, [keysLoading, keys, selectedKeyId]);

  useEffect(() => {
    if (!showAddKey && !keysLoading && keys.length === 0) setShowAddKey(true);
  }, [keysLoading, keys, showAddKey]);

  const requireDoc = newPixKeyType === "email" || newPixKeyType === "phone" || newPixKeyType === "random";

  const salvarChave = async () => {
    setAddKeyError("");
    if (!newPixKey.trim() || !newRecipientName.trim()) {
      setAddKeyError("Preencha a chave PIX e o nome do titular.");
      return;
    }
    if (requireDoc && !newRecipientDoc.replace(/\D/g, "")) {
      setAddKeyError("CPF/CNPJ do titular é obrigatório pra esse tipo de chave.");
      return;
    }
    setAddingKey(true);
    try {
      const r = await addWithdrawalKeyFn({
        data: {
          label: newLabel.trim() || undefined,
          pixKey: newPixKey.trim(),
          pixKeyType: newPixKeyType,
          recipientName: newRecipientName.trim(),
          recipientDocument: newRecipientDoc.replace(/\D/g, "") || undefined,
        },
      });
      await qc.invalidateQueries({ queryKey: ["withdrawal-keys"] });
      setSelectedKeyId(r.id);
      setShowAddKey(false);
      setNewLabel(""); setNewPixKey(""); setNewRecipientName(""); setNewRecipientDoc(""); setNewPixKeyType("random");
      toast.success("Chave cadastrada.");
    } catch (err) {
      setAddKeyError(err instanceof Error ? err.message : "Não foi possível salvar a chave.");
    } finally {
      setAddingKey(false);
    }
  };

  const removerChave = async (id: string) => {
    try {
      await removeWithdrawalKeyFn({ data: { id } });
      await qc.invalidateQueries({ queryKey: ["withdrawal-keys"] });
      if (selectedKeyId === id) setSelectedKeyId(null);
      toast.success("Chave removida.");
    } catch {
      toast.error("Não foi possível remover a chave.");
    }
  };

  const scopeLine = walletsComSaldo.find((l) => l.wallet === scope);
  const totalTudoReais = walletsComSaldo.reduce((s, l) => s + l.maxSacavelReais, 0);
  const totalTudoFeeReais = walletsComSaldo.reduce((s, l) => s + l.feeReais, 0);

  const numericValor = Number(valor.replace(/\D/g, "")) / 100;
  const selectedKey = keys.find((k) => k.id === selectedKeyId);

  const podeConfirmarAmount = modo === "tudo"
    ? (scope === "all" ? walletsComSaldo.length > 0 : !!scopeLine)
    : scope !== "all" && numericValor > 0 && !!scopeLine && numericValor <= scopeLine.maxSacavelReais;

  const onPinComplete = async (code: string) => {
    setPin(code);
    if (code.length !== 6 || !selectedKeyId) return;
    setPinError(null);
    setSubmitting(true);
    try {
      const legs = await executarSaqueFn({
        data: {
          pixKeyId: selectedKeyId,
          securityKey: code,
          scope,
          modo,
          ...(modo === "valor" ? { valorReais: numericValor } : {}),
        },
      });
      setLegResults(legs);
      const anyOk = legs.some((l) => l.status !== "failed");
      if (!anyOk) {
        setPinError(legs[0]?.error ?? "Não foi possível concluir o saque.");
        setPin("");
        setSubmitting(false);
        return;
      }
      await qc.invalidateQueries({ queryKey: ["saque-preview-all"] });
      setStep("success");
      setSubmitting(false);
    } catch (err) {
      const code2 = (err as { code?: string })?.code;
      const msg =
        code2 === "SECURITY_KEY_INVALID" ? "Chave de segurança incorreta." :
        code2 === "SECURITY_KEY_LOCKED" ? "Chave bloqueada por tentativas. Tente novamente mais tarde." :
        (err as { message?: string })?.message ?? "Não foi possível concluir o saque.";
      setPinError(msg);
      setPin("");
      setSubmitting(false);
    }
  };

  if (keysLoading || previewLoading) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader title="Sacar" subtitle="Transfira seu saldo pra uma chave PIX." />
        <div className="mt-6 space-y-3 rounded-3xl border border-border bg-card p-6">
          <SkeletonBlock variant="line" width="40%" height="1rem" />
          <SkeletonBlock variant="line" width="100%" height="3rem" />
          <SkeletonBlock variant="line" width="70%" height="1rem" />
        </div>
      </div>
    );
  }

  if (walletsComSaldo.length === 0) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader title="Sacar" subtitle="Transfira seu saldo pra uma chave PIX." />
        <div className="mt-6">
          <EmptyState
            title="Nenhum saldo disponível pra saque."
            description="Assim que você tiver saldo disponível numa carteira, ele aparece aqui."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Sacar" subtitle="Transfira seu saldo pra uma chave PIX." />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="mx-auto w-full max-w-md rounded-3xl border border-border bg-card p-6 lg:mx-0 lg:max-w-none">
        <div className="mb-5 flex items-center gap-3">
          {step !== "keys" && step !== "success" ? (
            <button
              onClick={() => {
                setPinError(null);
                if (step === "scope") setStep("keys");
                else if (step === "amount") setStep(walletsComSaldo.length > 1 ? "scope" : "keys");
                else if (step === "confirm") setStep("amount");
              }}
              aria-label="Voltar"
              className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-brand text-primary-foreground">
              <ArrowDownRight className="h-5 w-5" />
            </span>
          )}
          <div>
            <h2 className="text-lg font-semibold text-foreground">Sacar saldo</h2>
            <p className="text-xs text-muted-foreground">
              {step === "keys" && "Escolha a chave PIX de destino"}
              {step === "scope" && "De qual carteira?"}
              {step === "amount" && "Quanto quer sacar?"}
              {step === "confirm" && "Revise e confirme"}
              {step === "success" && "Saque solicitado"}
            </p>
          </div>
        </div>

        {step === "keys" && (
          <div className="space-y-4">
            {keys.length > 0 && !showAddKey && (
              <div className="space-y-2">
                {keys.map((k) => {
                  const active = selectedKeyId === k.id;
                  return (
                    <div
                      key={k.id}
                      onClick={() => setSelectedKeyId(k.id)}
                      className={cn(
                        "flex cursor-pointer items-center justify-between gap-3 rounded-2xl border-2 p-4 transition-colors",
                        active ? "border-lp-orange bg-lp-orange/5" : "border-border bg-background hover:border-muted-foreground/30",
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {k.label || k.recipientName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{k.pixKey} · {k.recipientName}</p>
                      </div>
                      <button
                        onClick={(e) => { e.stopPropagation(); removerChave(k.id); }}
                        aria-label="Remover chave"
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
                <button
                  onClick={() => setShowAddKey(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border p-3 text-sm font-medium text-muted-foreground hover:border-lp-orange-light hover:text-foreground"
                >
                  <Plus className="h-4 w-4" /> Nova chave PIX
                </button>
              </div>
            )}

            {showAddKey && (
              <div className="space-y-3 rounded-2xl border border-border bg-muted/20 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-foreground">Nova chave PIX</p>
                  {keys.length > 0 && (
                    <button onClick={() => setShowAddKey(false)} className="text-xs font-medium text-muted-foreground hover:text-foreground">
                      Cancelar
                    </button>
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Apelido (opcional)</label>
                  <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Ex.: Minha conta Nubank" className={inputCls()} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Tipo de chave</label>
                    <select
                      value={newPixKeyType}
                      onChange={(e) => setNewPixKeyType(e.target.value as typeof newPixKeyType)}
                      className={inputCls()}
                    >
                      {PIX_KEY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Chave PIX</label>
                    <input value={newPixKey} onChange={(e) => setNewPixKey(e.target.value)} placeholder="CPF, e-mail, telefone..." className={inputCls()} />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Nome completo do titular</label>
                  <input value={newRecipientName} onChange={(e) => setNewRecipientName(e.target.value)} placeholder="Ex.: João Silva" className={inputCls()} />
                </div>
                {requireDoc && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">CPF/CNPJ do titular</label>
                    <input inputMode="numeric" value={newRecipientDoc} onChange={(e) => setNewRecipientDoc(e.target.value)} placeholder="000.000.000-00" className={inputCls()} />
                  </div>
                )}
                {addKeyError && <p role="alert" className="text-xs text-destructive">{addKeyError}</p>}
                <button
                  onClick={salvarChave}
                  disabled={addingKey}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-60"
                >
                  {addingKey ? <><Loader2 className="h-4 w-4 animate-spin" /> Salvando...</> : "Salvar chave"}
                </button>
              </div>
            )}

            {!showAddKey && (
              <button
                onClick={() => {
                  if (!selectedKeyId) return;
                  setStep(walletsComSaldo.length > 1 ? "scope" : "amount");
                }}
                disabled={!selectedKeyId}
                className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                Continuar
              </button>
            )}
          </div>
        )}

        {step === "scope" && (
          <div className="space-y-3">
            <button
              onClick={() => { setScope("all"); setModo("tudo"); setStep("amount"); }}
              className={cn(
                "flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left transition-colors",
                scope === "all" ? "border-lp-orange bg-lp-orange/5" : "border-border bg-background hover:border-muted-foreground/30",
              )}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange">
                <WalletIcon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-foreground">Todas as carteiras <span className="font-normal text-muted-foreground">(recomendado)</span></p>
                <p className="text-xs text-muted-foreground">Saca o total disponível de cada carteira de uma vez</p>
              </div>
              <span className="shrink-0 text-sm font-bold tabular-nums text-foreground">{formatBRL(totalTudoReais)}</span>
            </button>

            {walletsComSaldo.map((l) => {
              const Icon = WALLET_ICON[l.wallet];
              const active = scope === l.wallet;
              return (
                <button
                  key={l.wallet}
                  onClick={() => { setScope(l.wallet); setModo("tudo"); setStep("amount"); }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left transition-colors",
                    active ? "border-lp-orange bg-lp-orange/5" : "border-border bg-background hover:border-muted-foreground/30",
                  )}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-foreground">{WALLET_LABEL[l.wallet]}</p>
                    <p className="text-xs text-muted-foreground">Saldo: {formatBRL(l.saldoReais)}</p>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-foreground">{formatBRL(l.maxSacavelReais)}</span>
                </button>
              );
            })}
          </div>
        )}

        {step === "amount" && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setModo("tudo")}
                className={cn(
                  "rounded-xl border-2 p-3 text-sm font-semibold transition-colors",
                  modo === "tudo" ? "border-lp-orange bg-lp-orange/5 text-foreground" : "border-border text-muted-foreground hover:border-muted-foreground/30",
                )}
              >
                Sacar tudo
              </button>
              <button
                onClick={() => scope !== "all" && setModo("valor")}
                disabled={scope === "all"}
                title={scope === "all" ? "Escolha uma carteira específica pra sacar um valor exato" : undefined}
                className={cn(
                  "rounded-xl border-2 p-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                  modo === "valor" ? "border-lp-orange bg-lp-orange/5 text-foreground" : "border-border text-muted-foreground hover:border-muted-foreground/30",
                )}
              >
                Valor específico
              </button>
            </div>

            {modo === "tudo" ? (
              <div className="rounded-2xl border border-border bg-muted/20 p-4">
                {scope === "all" ? (
                  <div className="space-y-2">
                    {walletsComSaldo.map((l) => (
                      <div key={l.wallet} className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{WALLET_LABEL[l.wallet]}</span>
                        <span className="tabular-nums text-foreground">{formatBRL(l.maxSacavelReais)} <span className="text-xs text-muted-foreground">(taxa {formatBRL(l.feeReais)})</span></span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-border pt-2 font-semibold">
                      <span className="text-foreground">Você recebe</span>
                      <span className="tabular-nums text-success">{formatBRL(totalTudoReais)}</span>
                    </div>
                  </div>
                ) : scopeLine ? (
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Saldo</span>
                      <span className="tabular-nums text-foreground">{formatBRL(scopeLine.saldoReais)}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Taxa</span>
                      <span className="tabular-nums">− {formatBRL(scopeLine.feeReais)}</span>
                    </div>
                    <div className="flex justify-between border-t border-border pt-1 font-semibold">
                      <span className="text-foreground">Você recebe</span>
                      <span className="tabular-nums text-success">{formatBRL(scopeLine.maxSacavelReais)}</span>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              scopeLine && (
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Valor a sacar</label>
                  <div className="flex min-w-0 items-baseline gap-2 rounded-2xl border border-border bg-muted/20 p-4">
                    <span className="shrink-0 text-2xl font-bold text-muted-foreground">R$</span>
                    <input
                      inputMode="numeric"
                      value={valor}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "").slice(0, 9);
                        setValor(digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "");
                      }}
                      placeholder="0,00"
                      className="min-w-0 flex-1 bg-transparent text-3xl font-black tabular-nums text-foreground outline-none placeholder:text-muted-foreground/30"
                    />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Máximo sacável de {WALLET_LABEL[scopeLine.wallet]}: {formatBRL(scopeLine.maxSacavelReais)} (saldo {formatBRL(scopeLine.saldoReais)}, já descontada a taxa)
                  </p>
                </div>
              )
            )}

            <button
              onClick={() => podeConfirmarAmount && setStep("confirm")}
              disabled={!podeConfirmarAmount}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Continuar
            </button>
          </div>
        )}

        {step === "confirm" && selectedKey && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-muted/40 p-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Destino</span>
                <span className="font-semibold text-foreground">{selectedKey.recipientName}</span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-muted-foreground">Chave PIX</span>
                <span className="truncate font-medium text-foreground">{selectedKey.pixKey}</span>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-muted-foreground">De</span>
                <span className="font-medium text-foreground">
                  {scope === "all" ? "Todas as carteiras" : WALLET_LABEL[scope]}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                <span className="font-medium text-foreground">Você recebe</span>
                <span className="text-lg font-bold tabular-nums text-success">
                  {formatBRL(modo === "tudo" ? (scope === "all" ? totalTudoReais : scopeLine?.maxSacavelReais ?? 0) : numericValor)}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              <p className="text-xs text-destructive">
                Depois de confirmado, o saque é enviado na hora e <strong>não pode ser desfeito</strong>.
                Confira o titular e a chave PIX antes de continuar.
              </p>
            </div>

            {submitting ? (
              <div className="grid place-items-center gap-3 py-8 text-center">
                <Loader2 className="h-10 w-10 animate-spin text-lp-orange-light" />
                <p className="text-sm font-medium text-foreground">Processando saque…</p>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-center text-sm font-medium text-foreground">Chave de segurança</label>
                <p className="mb-3 text-center text-xs text-muted-foreground">
                  Senha de 6 dígitos definida nas configurações de segurança.
                </p>
                <SecurityKeypad onComplete={onPinComplete} error={pinError} />
              </div>
            )}
          </div>
        )}

        {step === "success" && (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-14 w-14 text-success" />
            <h2 className="text-xl font-bold text-foreground">Saque solicitado!</h2>
            <div className="space-y-2 text-left">
              {legResults.map((l) => (
                <div key={l.wallet} className="flex items-center justify-between rounded-xl border border-border bg-muted/20 p-3 text-sm">
                  <span className="font-medium text-foreground">{WALLET_LABEL[l.wallet]}</span>
                  {l.status === "failed" ? (
                    <span className="text-xs font-semibold text-destructive">Falhou: {l.error}</span>
                  ) : (
                    <span className="tabular-nums text-success">{formatBRL(l.amountReais)}</span>
                  )}
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2 pt-2">
              <Link to="/app/extrato" className="flex h-11 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground">
                Ver no extrato
              </Link>
              <Link to="/app" className="flex h-11 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">
                Voltar ao início
              </Link>
            </div>
          </div>
        )}
      </div>

      <ResumoSaqueSidebar
        walletsComSaldo={walletsComSaldo}
        totalTudoReais={totalTudoReais}
        selectedKey={selectedKey}
        scope={scope}
      />
      </div>
    </div>
  );
}

function ResumoSaqueSidebar({
  walletsComSaldo,
  totalTudoReais,
  selectedKey,
  scope,
}: {
  walletsComSaldo: Array<{ wallet: WalletId; saldoReais: number; maxSacavelReais: number; feeReais: number }>;
  totalTudoReais: number;
  selectedKey: { label: string | null; recipientName: string; pixKey: string } | undefined;
  scope: Scope;
}) {
  return (
    <div className="hidden lg:block">
      <div className="sticky top-6 rounded-3xl border border-border bg-card p-6">
        <p className="mb-4 text-sm font-semibold text-foreground">Disponível pra saque</p>
        <div className="space-y-2.5 text-sm">
          {walletsComSaldo.map((l) => (
            <div key={l.wallet} className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{WALLET_LABEL[l.wallet]}</span>
              <span className="tabular-nums font-medium text-foreground">{formatBRL(l.maxSacavelReais)}</span>
            </div>
          ))}
          <div className="flex items-center justify-between border-t border-border pt-2.5">
            <span className="font-medium text-foreground">Total</span>
            <span className="text-lg font-bold tabular-nums text-foreground">{formatBRL(totalTudoReais)}</span>
          </div>
        </div>

        <div className="mt-5 space-y-2.5 border-t border-border pt-5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Carteira</span>
            <span className="font-medium text-foreground">{scope === "all" ? "Todas" : WALLET_LABEL[scope]}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Chave de destino</span>
            {selectedKey ? (
              <span className="truncate font-medium text-foreground">{selectedKey.label || selectedKey.recipientName}</span>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
