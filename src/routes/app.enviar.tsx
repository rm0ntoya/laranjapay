import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Check, CheckCircle2, Loader2, Zap, Gem, Landmark } from "lucide-react";
import { formatBRL, user, contatos, initials, avatarTint } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { criarEnvioFn } from "@/lib/api/envio.functions";
import { getSendableWalletsFn } from "@/lib/api/wallets.functions";
import type { WalletId } from "@/lib/payments/types";
import { SecurityKeypad } from "@/components/security/SecurityKeypad";
import { SkeletonBlock } from "@/components/ui-pro/SkeletonBlock";
import { EmptyState } from "@/components/ui-pro/EmptyState";

export const Route = createFileRoute("/app/enviar")({
  head: () => ({ meta: [{ title: "Enviar via PIX — LaranjaPay" }] }),
  component: Enviar,
});

/** Heurística simples de tipo de chave PIX a partir do valor digitado. */
function detectPixKeyType(chave: string): "cpf" | "cnpj" | "email" | "phone" | "random" {
  const trimmed = chave.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.includes("@")) return "email";
  if (/^\+?\d{10,11}$/.test(digits) && trimmed.match(/[\d().\-\s+]+/)?.[0] === trimmed) return "phone";
  if (digits.length === 11 && digits === trimmed.replace(/[.\-]/g, "")) return "cpf";
  if (digits.length === 14 && digits === trimmed.replace(/[.\-/]/g, "")) return "cnpj";
  return "random";
}

/** Rótulo pt-BR pro chip de tipo de chave detectado — só apresentação, mesma taxonomia da detecção acima. */
const PIX_KEY_TYPE_LABEL: Record<ReturnType<typeof detectPixKeyType>, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  phone: "Telefone",
  random: "Chave aleatória",
};

/** Taxa estimada de envio exibida antes da confirmação (mesma estimativa fixa já usada no
 *  modal "Enviar dinheiro" do dashboard — o valor final é o que o backend calcula e confirma. */
const TAXA_ESTIMADA = 1.99;

const STEPS = ["Chave", "Valor", "Revisão"] as const;

function Stepper({ step }: { step: number }) {
  return (
    <div className="mb-6 flex items-center">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const isActive = step === n;
        const isDone = step > n;
        return (
          <div key={label} className={cn("flex items-center", n < STEPS.length && "flex-1")}>
            <div className="flex flex-col items-center gap-1.5">
              <span
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors",
                  isActive || isDone
                    ? "bg-gradient-brand text-primary-foreground"
                    : "border border-border bg-card text-muted-foreground",
                )}
              >
                {isDone ? <Check className="h-4 w-4" /> : n}
              </span>
              <span
                className={cn(
                  "whitespace-nowrap text-[11px] font-medium",
                  isActive ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {label}
              </span>
            </div>
            {n < STEPS.length && (
              <div className={cn("mx-2 h-0.5 flex-1 rounded-full", isDone ? "bg-gradient-brand" : "bg-muted")} />
            )}
          </div>
        );
      })}
    </div>
  );
}

const WALLET_ICON: Record<WalletId, typeof Zap> = {
  onlyup: Zap,
  ggpix: Gem,
  asaas: Landmark,
};

/** Saldo da carteira usada neste envio, visível o tempo todo. O rótulo acompanha a
 *  carteira selecionada no seletor (step 1) — o saldo em si continua um valor único
 *  de demonstração (`user.saldo`), não segmentado por carteira. */
function CarteiraBalanceCard({ walletLabel }: { walletLabel: string }) {
  return (
    <div className="mb-5 flex items-center justify-between rounded-2xl border border-border bg-lp-orange/5 px-4 py-3">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-lp-orange/15 text-lp-orange">
          <Zap className="h-4 w-4" />
        </span>
        <div>
          <p className="text-xs text-muted-foreground">Enviando de</p>
          <p className="text-sm font-semibold text-foreground">{walletLabel}</p>
        </div>
      </div>
      <div className="text-right">
        <p className="text-xs text-muted-foreground">Saldo disponível</p>
        <p className="text-sm font-bold tabular-nums text-foreground">{formatBRL(user.saldo)}</p>
      </div>
    </div>
  );
}

/** Seletor de carteira de saque — só aparece no step 1 (antes de a chave PIX ser
 *  definida); nos steps seguintes a carteira já escolhida só é exibida (via
 *  `CarteiraBalanceCard`), sem opção de troca, pra não invalidar a prévia de taxa/valor. */
function WalletSelector({
  wallets,
  selected,
  onSelect,
}: {
  wallets: Array<{ id: WalletId; label: string; enabled?: boolean }>;
  selected: WalletId;
  onSelect: (id: WalletId) => void;
}) {
  return (
    <div className="mb-4">
      <p className="mb-2 text-sm font-medium text-foreground">Carteira de envio</p>
      <div className="flex flex-wrap gap-2">
        {wallets.map((w) => {
          const Icon = WALLET_ICON[w.id];
          const isSelected = selected === w.id;
          return (
            <button
              key={w.id}
              type="button"
              onClick={() => onSelect(w.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-sm font-medium transition-colors",
                isSelected
                  ? "border-lp-orange bg-lp-orange/5 text-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-muted-foreground/40",
              )}
            >
              <Icon className="h-4 w-4" />
              {w.label}
              {w.enabled === false && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Só saque
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Enviar() {
  const [step, setStep] = useState(1);
  const [wallet, setWallet] = useState<WalletId>('asaas');
  const [chave, setChave] = useState("");
  const [valor, setValor] = useState("");
  const [mensagem, setMensagem] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [done, setDone] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const { data: activeWalletsData, isLoading: walletsLoading } = useQuery({
    queryKey: ['sendable-wallets'],
    queryFn: () => getSendableWalletsFn(),
  });
  const activeWallets = activeWalletsData ?? [];
  const walletMeta = activeWallets.find((w) => w.id === wallet);

  // Se a carteira selecionada sumiu da lista (admin desligou e não tinha saldo, ou
  // saldo zerou), reseta pra primeira habilitada; se nenhuma habilitada (só
  // desativada-com-saldo sobrando), usa a primeira da lista mesmo assim.
  useEffect(() => {
    if (walletsLoading) return;
    if (activeWallets.length === 0) return;
    if (!activeWallets.some((w) => w.id === wallet)) {
      setWallet((activeWallets.find((w) => w.enabled) ?? activeWallets[0]).id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletsLoading, activeWallets, wallet]);

  const numericValor = Number(valor.replace(/\D/g, "")) / 100;
  const recipientName = chave ? "Carlos Mendes" : "";
  const tipoChave = detectPixKeyType(chave);

  const handleValor = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "");
  };

  // Disparado pelo SecurityKeypad ao completar os 6 dígitos — equivalente ao antigo
  // clique em "Confirmar envio", só que acionado automaticamente pelo teclado dedicado.
  const onPinComplete = (code: string) => {
    setPin(code);
    if (code.length !== 6) {
      setError("Esta é a senha de 6 dígitos definida nas configurações de segurança.");
      return;
    }
    // gera a idempotencyKey uma única vez por fluxo de confirmação,
    // para que uma nova tentativa do mesmo envio reutilize a mesma chave
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    setConfirmOpen(true);
  };

  const finalizar = async () => {
    setConfirmOpen(false);
    setLoading(true);
    setError("");
    try {
      await criarEnvioFn({
        data: {
          valorReais: numericValor,
          pixKey: chave,
          pixKeyType: detectPixKeyType(chave),
          recipientName,
          securityKey: pin,
          idempotencyKey: idempotencyKeyRef.current!,
          wallet,
        },
      });
      setLoading(false);
      setDone(true);
    } catch (err) {
      setLoading(false);
      setStep(3);
      // permite uma nova tentativa gerar uma nova idempotencyKey apenas se o
      // erro não for transitório — mantemos a mesma chave para retries seguros
      const code = (err as { code?: string })?.code;
      const message = (err as { message?: string })?.message;
      if (code === "SECURITY_KEY_INVALID") {
        setError("Chave de segurança incorreta.");
      } else if (code === "NOT_VERIFIED") {
        setError("Verificação de identidade pendente.");
      } else if (code === "PAYMENT_REJECTED" || code === "PAYMENT_PROVIDER_ERROR" || code === "PAYMENT_UNKNOWN_STATUS") {
        setError(message ?? "Não foi possível concluir o envio.");
        // pagamento falhou/foi revertido — uma nova tentativa deve gerar nova chave
        idempotencyKeyRef.current = null;
      } else if (code === "INSUFFICIENT_FUNDS") {
        setError("Saldo insuficiente para esta transferência.");
      } else if (code === "INVALID_AMOUNT" || code === "INVALID_RECIPIENT") {
        setError(message ?? "Dados do envio inválidos.");
        idempotencyKeyRef.current = null;
      } else {
        setError(message ?? "Não foi possível concluir o envio. Tente novamente.");
      }
    }
  };

  if (walletsLoading) {
    return (
      <div className="mx-auto max-w-md">
        <div className="space-y-3 rounded-3xl border border-border bg-card p-6">
          <SkeletonBlock variant="line" width="40%" height="1rem" />
          <SkeletonBlock variant="line" width="100%" height="3rem" />
          <SkeletonBlock variant="line" width="70%" height="1rem" />
        </div>
      </div>
    );
  }

  if (activeWallets.length === 0) {
    return (
      <div className="mx-auto max-w-md">
        <EmptyState
          title="Envios temporariamente indisponíveis."
          description="Nenhuma carteira de envio está ativa no momento. Tente novamente em instantes."
        />
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto max-w-md">
        <div className="rounded-3xl border border-border bg-card p-6 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-success" />
          <h2 className="mt-3 text-xl font-bold text-foreground">PIX enviado com sucesso!</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatBRL(numericValor)} para {recipientName}
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Link to="/app/extrato" className="flex h-11 items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground">
              Ver no extrato
            </Link>
            <Link to="/app" className="flex h-11 items-center justify-center rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">
              Voltar ao início
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="rounded-3xl border border-border bg-card p-6">
        <div className="mb-5 flex items-center gap-3">
          {step > 1 ? (
            <button onClick={() => { setStep(step - 1); setError(""); }} aria-label="Voltar" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-muted">
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : (
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-brand text-primary-foreground">
              <ArrowUpRight className="h-5 w-5" />
            </span>
          )}
          <div>
            <h2 className="text-lg font-semibold text-foreground">Enviar via PIX</h2>
            <p className="text-xs text-muted-foreground">Transferência instantânea</p>
          </div>
        </div>

        <Stepper step={step} />

        <CarteiraBalanceCard walletLabel={walletMeta?.label ?? activeWallets[0]?.label ?? 'PIX Principal'} />

        {step === 1 && (
          <div className="space-y-4">
            <WalletSelector wallets={activeWallets} selected={wallet} onSelect={setWallet} />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Chave PIX</label>
              <input
                value={chave}
                onChange={(e) => setChave(e.target.value)}
                placeholder="CPF, e-mail, telefone..."
                className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
              />
              {chave.trim() ? (
                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-lp-orange/10 px-3 py-1 text-xs font-semibold text-lp-orange">
                  {PIX_KEY_TYPE_LABEL[tipoChave]}
                </span>
              ) : (
                <p className="mt-1 text-xs text-muted-foreground">CPF, CNPJ, e-mail, telefone ou chave aleatória</p>
              )}
            </div>
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Favoritos</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {contatos.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setChave(c.chave)}
                    className="flex shrink-0 flex-col items-center gap-1.5"
                  >
                    <span className={cn("grid h-12 w-12 place-items-center rounded-full text-sm font-bold", avatarTint(c.nome))}>
                      {initials(c.nome)}
                    </span>
                    <span className="max-w-16 truncate text-[11px] text-foreground">{c.nome.split(" ")[0]}</span>
                  </button>
                ))}
              </div>
            </div>
            <button
              onClick={() => chave && setStep(2)}
              disabled={!chave}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Continuar
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span>
                  <span className="text-muted-foreground">Você está enviando para:</span>{" "}
                  <span className="font-semibold text-foreground">{recipientName}</span> — Nubank
                </span>
                <span className="shrink-0 rounded-full bg-lp-orange/10 px-2.5 py-0.5 text-[11px] font-semibold text-lp-orange">
                  {PIX_KEY_TYPE_LABEL[tipoChave]}
                </span>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Valor</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">R$</span>
                <input
                  inputMode="numeric"
                  value={valor}
                  onChange={(e) => handleValor(e.target.value)}
                  placeholder="0,00"
                  className="h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Saldo disponível: {formatBRL(user.saldo)}</p>
              {numericValor > user.saldo && (
                <p role="alert" className="mt-1 text-sm text-destructive">Saldo insuficiente para esta transferência.</p>
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">Mensagem</label>
              <input
                value={mensagem}
                onChange={(e) => setMensagem(e.target.value)}
                placeholder="Opcional"
                className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
              />
            </div>
            <button
              onClick={() => numericValor >= 0.01 && numericValor <= user.saldo && setStep(3)}
              disabled={numericValor < 0.01 || numericValor > user.saldo}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Continuar
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-muted/40 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Para</span>
                <span className="font-semibold text-foreground">{recipientName}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Chave PIX</span>
                <span className="flex items-center gap-1.5 truncate font-medium text-foreground">
                  <span className="truncate">{chave}</span>
                  <span className="shrink-0 rounded-full bg-lp-orange/10 px-2 py-0.5 text-[10px] font-semibold text-lp-orange">
                    {PIX_KEY_TYPE_LABEL[tipoChave]}
                  </span>
                </span>
              </div>
              {mensagem && (
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Mensagem</span>
                  <span className="text-foreground">{mensagem}</span>
                </div>
              )}
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Valor</span>
                <span className="text-xl font-bold tabular-nums text-foreground">{formatBRL(numericValor)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Taxa estimada</span>
                <span className="tabular-nums text-foreground">{formatBRL(TAXA_ESTIMADA)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                <span className="text-sm font-medium text-foreground">Total a debitar</span>
                <span className="text-lg font-bold tabular-nums text-foreground">{formatBRL(numericValor + TAXA_ESTIMADA)}</span>
              </div>
              <button onClick={() => setStep(2)} className="mt-3 text-xs font-medium text-lp-orange hover:underline">
                Revisar
              </button>
            </div>

            {loading ? (
              <div className="grid place-items-center gap-3 py-8 text-center">
                <Loader2 className="h-10 w-10 animate-spin text-lp-orange-light" />
                <p className="text-sm font-medium text-foreground">Processando envio…</p>
              </div>
            ) : (
              <div>
                <label className="mb-1.5 block text-center text-sm font-medium text-foreground">Chave de segurança</label>
                <p className="mb-3 text-center text-xs text-muted-foreground">
                  Senha de 6 dígitos definida nas configurações de segurança.
                </p>
                <SecurityKeypad onComplete={onPinComplete} error={error || null} />
              </div>
            )}
          </div>
        )}
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <div className="absolute inset-0 bg-foreground/40" onClick={() => setConfirmOpen(false)} />
          <div className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-elevated">
            <h3 className="text-lg font-semibold text-foreground">Confirmar envio?</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              Enviar <span className="font-semibold text-foreground">{formatBRL(numericValor)}</span> para {recipientName}? Esta ação não pode ser desfeita.
            </p>
            <div className="mt-5 flex gap-2">
              <button onClick={() => setConfirmOpen(false)} className="h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-foreground hover:bg-muted">
                Cancelar
              </button>
              <button onClick={finalizar} className="h-11 flex-1 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground">
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
