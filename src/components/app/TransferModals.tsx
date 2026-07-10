import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  X,
  ArrowUpRight,
  ArrowDownLeft,
  Loader2,
  CheckCircle2,
  Copy,
  ShieldCheck,
  ChevronLeft,
  Download,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { generateQrWithLogoDataUrl } from "@/lib/qrcode-with-logo";
import { formatBRL } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import {
  criarCobrancaFn,
  getCobrancaStatusFn,
  simularPagamentoFn,
  calcularTaxaFn,
  getWalletFeesFn,
} from "@/lib/api/cobranca.functions";
import { getActiveWalletsFn, getSendableWalletsFn } from "@/lib/api/wallets.functions";
import { criarEnvioFn } from "@/lib/api/envio.functions";
import { status2faFn } from "@/lib/api/two-factor.functions";
import { SecurityKeypad } from "@/components/security/SecurityKeypad";
import { detectPixKeyType, pixKeyTypeLabel } from "@/domain/pix";
import { useQuery } from "@tanstack/react-query";
import { gerarComprovantePdf } from "@/lib/comprovante-pdf";
import logoUrl from "@/assets/laranajapay-logo.png";
import type { AutoWithdrawView } from "@/adapters/auto-withdraw";

/* ----------------------------- Context ----------------------------- */

interface TransferContextValue {
  openSend: () => void;
  openReceive: () => void;
}

const TransferContext = createContext<TransferContextValue | null>(null);

export function useTransfer() {
  const ctx = useContext(TransferContext);
  if (!ctx) throw new Error("useTransfer must be used within TransferProvider");
  return ctx;
}

const FEE = 1.99;
const PRESETS = [20, 50, 100, 200, 500];

/** Status do 2FA cacheado por sessão da página (uma chamada só). */
let twoFAStatusCache: Promise<boolean> | null = null;
function get2FAEnabled(): Promise<boolean> {
  if (!twoFAStatusCache) {
    twoFAStatusCache = status2faFn()
      .then((s) => s.enabled)
      .catch(() => {
        // não bloqueia o fluxo se a checagem falhar; o backend ainda exige se ativo
        twoFAStatusCache = null;
        return false;
      });
  }
  return twoFAStatusCache;
}

/* ----------------------------- Shared UI ----------------------------- */

function Modal({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-foreground/50 backdrop-blur-sm animate-in fade-in"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95">
        <div className="max-h-[90dvh] overflow-y-auto rounded-t-3xl border border-border bg-card p-6 shadow-elevated sm:rounded-3xl">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ModalHeader({
  icon,
  title,
  subtitle,
  onBack,
  onClose,
  tint,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onClose: () => void;
  tint: string;
}) {
  return (
    <div className="mb-5 flex items-center gap-3">
      {onBack ? (
        <button
          onClick={onBack}
          aria-label="Voltar"
          className="relative grid h-9 w-9 place-items-center rounded-lg text-foreground after:absolute after:-inset-0.5 hover:bg-muted"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      ) : (
        <span className={cn("grid h-11 w-11 place-items-center rounded-xl", tint)}>{icon}</span>
      )}
      <div className="flex-1">
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
        {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      <button
        onClick={onClose}
        aria-label="Fechar"
        className="relative grid h-9 w-9 place-items-center rounded-lg text-muted-foreground after:absolute after:-inset-0.5 hover:bg-muted hover:text-foreground"
      >
        <X className="h-5 w-5" />
      </button>
    </div>
  );
}

function SuccessAnim({
  title,
  description,
  onClose,
}: {
  title: string;
  description: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="py-4 text-center">
      <div className="relative mx-auto grid h-24 w-24 place-items-center">
        <span className="absolute inset-0 rounded-full bg-success/20 animate-ping-slow" />
        <span className="absolute inset-2 rounded-full bg-success/15" />
        <CheckCircle2 className="relative h-16 w-16 text-success animate-pop" />
      </div>
      <h2 className="mt-4 text-xl font-bold text-balance text-foreground">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      <button
        onClick={onClose}
        className="mt-6 h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96]"
      >
        Concluir
      </button>
    </div>
  );
}

function inputCls() {
  return "h-11 w-full rounded-xl border border-border bg-background px-4 text-[16px] text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40 sm:text-sm";
}

/* ----------------------------- Send modal ----------------------------- */

type SendStep = "wallet" | "details" | "confirm" | "key" | "totp" | "loading" | "success";

interface EnvioResultado {
  transacaoId: string;
  valor: number;
  taxa: number;
  status: string; // rótulo pt-BR
}

const STATUS_ENVIO: Record<string, string> = {
  completed: "Concluído",
  processing: "Em processamento",
  pending: "Pendente",
};

/** Monta o payload de `criarEnvioFn` a partir da config de saque automático + valor digitado pelo usuário. */
export function buildSacarAgoraPayload(
  autoWithdraw: AutoWithdrawView,
  valorReais: number,
  securityKey: string,
  totpToken: string | undefined,
  idempotencyKey: string,
) {
  return {
    valorReais,
    pixKey: autoWithdraw.pixKey,
    pixKeyType: autoWithdraw.pixKeyType as "cpf" | "cnpj" | "email" | "phone" | "random",
    recipientName: autoWithdraw.recipientName,
    ...(autoWithdraw.recipientDocument ? { recipientDocument: autoWithdraw.recipientDocument } : {}),
    securityKey,
    ...(totpToken ? { totpToken } : {}),
    idempotencyKey,
  };
}

function SendModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<SendStep>("wallet");
  const [valor, setValor] = useState(100);
  const [custom, setCustom] = useState("");
  const [nome, setNome] = useState("");
  const [chave, setChave] = useState("");
  const [pin, setPin] = useState("");
  const [totp, setTotp] = useState("");
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState<EnvioResultado | null>(null);
  const [baixando, setBaixando] = useState(false);
  const idempRef = useRef<string | null>(null);
  const [wallet, setWallet] = useState<ReceiveWallet>("asaas");

  const { data: activeWalletsData, isLoading: walletsLoading } = useQuery({
    queryKey: ["sendable-wallets"],
    queryFn: () => getSendableWalletsFn(),
  });
  const activeWallets = activeWalletsData ?? [];

  useEffect(() => {
    if (walletsLoading || activeWallets.length === 0) return;
    if (!activeWallets.some((w) => w.id === wallet)) {
      setWallet((activeWallets.find((w) => w.enabled) ?? activeWallets[0]).id as ReceiveWallet);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletsLoading, activeWallets, wallet]);

  // Só 1 carteira disponível pra enviar: nem mostra a etapa de escolha, pula
  // direto pro formulário de valor/destinatário.
  useEffect(() => {
    if (step !== "wallet" || walletsLoading || activeWallets.length !== 1) return;
    setWallet(activeWallets[0].id as ReceiveWallet);
    setStep("details");
  }, [step, walletsLoading, activeWallets]);

  const tipoChave = chave.trim() ? detectPixKeyType(chave) : "random";

  const reset = useCallback(() => {
    setStep("wallet");
    setValor(100);
    setCustom("");
    setNome("");
    setChave("");
    setPin("");
    setTotp("");
    setError("");
    setResultado(null);
    setBaixando(false);
    idempRef.current = null;
    setWallet("asaas");
  }, []);

  const close = useCallback(() => {
    onClose();
    setTimeout(reset, 200);
  }, [onClose, reset]);

  const total = valor + FEE;

  const handleCustom = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setCustom(digits);
    if (digits) setValor(Number(digits) / 100);
  };

  // Disparado pelo keypad ao completar 6 dígitos. Se 2FA ativo, vai pra etapa do código; senão envia.
  const onPinComplete = async (code: string) => {
    setPin(code);
    setError("");
    const enabled = await get2FAEnabled();
    if (enabled) {
      setTotp("");
      setStep("totp");
    } else {
      void submit(code, undefined);
    }
  };

  const submit = async (pinCode: string, totpCode: string | undefined) => {
    // idempotencyKey gerada uma vez por envio: um retry transitório reusa a mesma.
    if (!idempRef.current) idempRef.current = crypto.randomUUID();
    setError("");
    setStep("loading");
    try {
      const r = await criarEnvioFn({
        data: {
          valorReais: valor,
          pixKey: chave.trim(),
          pixKeyType: tipoChave,
          recipientName: nome.trim(),
          securityKey: pinCode,
          ...(totpCode ? { totpToken: totpCode } : {}),
          idempotencyKey: idempRef.current,
          wallet,
        },
      });
      setResultado({
        transacaoId: r.transacaoId,
        valor: r.valor,
        taxa: r.taxa,
        status: STATUS_ENVIO[r.status] ?? r.status,
      });
      setStep("success");
    } catch (err) {
      const code = (err as { code?: string })?.code;
      // Erros de 2FA: volta pra etapa do código.
      if (code === "TOTP_REQUIRED" || code === "TOTP_INVALID") {
        setError("Código 2FA inválido.");
        setTotp("");
        setStep("totp");
        return;
      }
      const msg =
        code === "SECURITY_KEY_INVALID"
          ? "Chave de segurança incorreta."
          : code === "SECURITY_KEY_LOCKED"
            ? "Chave bloqueada por tentativas. Tente novamente mais tarde."
            : code === "NOT_VERIFIED"
              ? "Verificação de identidade pendente. Conclua o onboarding."
              : code === "INSUFFICIENT_FUNDS"
                ? "Saldo insuficiente para esta transferência."
                : ((err as { message?: string })?.message ?? "Não foi possível concluir o envio.");
      setError(msg);
      setPin("");
      setStep("key");
      // Em falhas não relacionadas ao PIN, a transação foi revertida — nova tentativa usa nova chave.
      if (code !== "SECURITY_KEY_INVALID" && code !== "SECURITY_KEY_LOCKED")
        idempRef.current = null;
    }
  };

  const baixarPdf = async () => {
    if (!resultado) return;
    setBaixando(true);
    try {
      await gerarComprovantePdf({
        transacaoId: resultado.transacaoId,
        valor: resultado.valor,
        taxa: resultado.taxa,
        destinatario: nome.trim(),
        chave: chave.trim(),
        tipoChave: pixKeyTypeLabel(tipoChave),
        data: new Date(),
        status: resultado.status,
      });
    } catch {
      toast.error("Não foi possível gerar o PDF.");
    } finally {
      setBaixando(false);
    }
  };

  const podeContinuar = nome.trim().length >= 3 && valor > 0 && chave.trim().length >= 3;

  return (
    <Modal open={open} onClose={close}>
      {step === "wallet" && (
        <>
          <ModalHeader
            icon={<ArrowUpRight className="h-5 w-5 text-primary-foreground" />}
            title="Enviar dinheiro"
            subtitle="De qual carteira?"
            onClose={close}
            tint="bg-gradient-brand"
          />
          {walletsLoading ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="h-[3.75rem] animate-pulse rounded-2xl bg-muted/40" />
              <div className="h-[3.75rem] animate-pulse rounded-2xl bg-muted/40" />
            </div>
          ) : activeWallets.length === 0 ? (
            <p className="rounded-2xl border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
              Nenhuma carteira de envio está ativa no momento.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {activeWallets.map((aw) => {
                const w = aw.id as ReceiveWallet;
                const m = WALLET_META[w];
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => { setWallet(w); setStep("details"); }}
                    className="relative flex flex-col gap-1.5 rounded-2xl border-2 border-border bg-card p-3 text-left transition-[border-color,background-color,transform] hover:border-muted-foreground/30 active:scale-[0.96]"
                  >
                    <span className="text-lg">{m.emoji}</span>
                    <p className="text-sm font-bold text-foreground">{m.label}</p>
                    {aw.enabled === false && (
                      <span className="absolute right-2 top-2 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                        Só saque
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}

      {step === "details" && (
        <>
          <ModalHeader
            icon={<ArrowUpRight className="h-5 w-5 text-primary-foreground" />}
            title="Enviar dinheiro"
            subtitle={WALLET_META[wallet].label}
            {...(activeWallets.length > 1 ? { onBack: () => setStep("wallet") } : {})}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Valor</label>
              <div className="grid grid-cols-3 gap-2">
                {PRESETS.map((v) => (
                  <button
                    key={v}
                    onClick={() => {
                      setValor(v);
                      setCustom("");
                    }}
                    className={cn(
                      "h-11 rounded-xl border text-sm font-semibold tabular-nums transition-colors",
                      valor === v && !custom
                        ? "border-transparent bg-gradient-brand text-primary-foreground"
                        : "border-border bg-background text-foreground hover:bg-muted",
                    )}
                  >
                    {formatBRL(v)}
                  </button>
                ))}
                <div className="relative col-span-3">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                    R$
                  </span>
                  <input
                    inputMode="numeric"
                    value={
                      custom
                        ? formatBRL(Number(custom) / 100)
                            .replace("R$", "")
                            .trim()
                        : ""
                    }
                    onChange={(e) => handleCustom(e.target.value)}
                    placeholder="Outro valor"
                    className="h-11 w-full rounded-xl border border-border bg-background pl-11 pr-4 text-[16px] font-semibold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40 sm:text-sm"
                  />
                </div>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Chave PIX do destinatário
              </label>
              <input
                value={chave}
                onChange={(e) => setChave(e.target.value)}
                placeholder="CPF, e-mail, telefone ou chave aleatória"
                className={inputCls()}
              />
              {chave.trim() && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Tipo detectado: {pixKeyTypeLabel(tipoChave)}
                </p>
              )}
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-foreground">
                Nome completo do destinatário
              </label>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Carlos Mendes Silva"
                className={inputCls()}
              />
            </div>
            <div className="space-y-1.5 rounded-xl bg-muted/50 p-3 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Valor</span>
                <span className="tabular-nums text-foreground">{formatBRL(valor)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Taxa</span>
                <span className="tabular-nums text-foreground">{formatBRL(FEE)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-1.5 font-semibold text-foreground">
                <span>Total</span>
                <span className="tabular-nums">{formatBRL(total)}</span>
              </div>
            </div>
            <button
              onClick={() => podeContinuar && setStep("confirm")}
              disabled={!podeContinuar}
              className="h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Continuar
            </button>
          </div>
        </>
      )}

      {step === "confirm" && (
        <>
          <ModalHeader
            icon={null}
            title="Confirmar transferência"
            subtitle="Revise os dados"
            onBack={() => setStep("details")}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-muted/40 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Destinatário</span>
                <span className="font-semibold text-foreground">{nome}</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-3 text-sm">
                <span className="text-muted-foreground">Chave PIX</span>
                <span className="truncate font-medium text-foreground">{chave}</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Valor</span>
                <span className="tabular-nums text-foreground">{formatBRL(valor)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Taxa</span>
                <span className="tabular-nums text-foreground">{formatBRL(FEE)}</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2.5">
                <span className="text-sm text-muted-foreground">Total debitado</span>
                <span className="text-xl font-bold tabular-nums text-foreground">
                  {formatBRL(total)}
                </span>
              </div>
            </div>
            <button
              onClick={() => setStep("key")}
              className="h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96]"
            >
              Confirmar
            </button>
          </div>
        </>
      )}

      {step === "key" && (
        <>
          <ModalHeader
            icon={<ShieldCheck className="h-5 w-5 text-primary-foreground" />}
            title="Chave de segurança"
            subtitle="Digite sua chave de 6 dígitos"
            onBack={() => setStep("confirm")}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <p className="text-center text-xs text-muted-foreground">
              Enviando {formatBRL(total)} para {nome}.
            </p>
            <SecurityKeypad onComplete={onPinComplete} error={error || null} />
          </div>
        </>
      )}

      {step === "totp" && (
        <>
          <ModalHeader
            icon={<ShieldCheck className="h-5 w-5 text-primary-foreground" />}
            title="Autenticação em duas etapas"
            subtitle="Código do seu aplicativo autenticador"
            onBack={() => {
              setStep("key");
              setError("");
            }}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <input
              autoFocus
              inputMode="numeric"
              value={totp}
              maxLength={6}
              onChange={(e) => {
                setTotp(e.target.value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              placeholder="000000"
              className="h-14 w-full rounded-xl border border-border bg-background text-center text-2xl tracking-[0.4em] tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <button
              onClick={() => {
                if (totp.length < 6) {
                  setError("Informe o código de 6 dígitos.");
                  return;
                }
                void submit(pin, totp);
              }}
              className="h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96]"
            >
              Confirmar transferência
            </button>
          </div>
        </>
      )}

      {step === "loading" && (
        <div className="grid place-items-center gap-4 py-12 text-center">
          <Loader2 className="h-12 w-12 animate-spin text-lp-orange-light" />
          <p className="text-sm font-medium text-foreground">Processando transferência…</p>
        </div>
      )}

      {step === "success" && resultado && (
        <div>
          {/* Comprovante */}
          <div className="rounded-2xl border border-border bg-card">
            <div className="flex flex-col items-center gap-2 border-b border-border px-6 pb-5 pt-6 text-center">
              <img src={logoUrl} alt="LaranjaPay" className="h-7 w-auto" />
              <div className="mt-1 grid h-12 w-12 place-items-center rounded-full bg-success/15">
                <CheckCircle2 className="h-7 w-7 text-success" />
              </div>
              <h2 className="text-base font-bold text-foreground">
                Comprovante de transferência PIX
              </h2>
              <p className="text-3xl font-bold tabular-nums text-foreground">
                {formatBRL(resultado.valor)}
              </p>
              <p className="text-xs text-muted-foreground">
                {new Intl.DateTimeFormat("pt-BR", {
                  dateStyle: "short",
                  timeStyle: "short",
                }).format(new Date())}
              </p>
            </div>
            <dl className="space-y-2.5 px-6 py-5 text-sm">
              {[
                ["Destinatário", nome.trim()],
                ["Chave PIX", chave.trim()],
                ["Tipo de chave", pixKeyTypeLabel(tipoChave)],
                ["Taxa", formatBRL(resultado.taxa)],
                ["Total debitado", formatBRL(resultado.valor + resultado.taxa)],
                ["Status", resultado.status],
                ["ID da transação", resultado.transacaoId],
              ].map(([k, v]) => (
                <div key={k} className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="max-w-[60%] break-all text-right font-medium text-foreground">
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              onClick={baixarPdf}
              disabled={baixando}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-background text-sm font-semibold text-foreground hover:bg-muted disabled:opacity-60"
            >
              {baixando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Exportar PDF
            </button>
            <button
              onClick={close}
              className="h-12 flex-1 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
            >
              Concluir
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ----------------------------- Sacar agora modal ----------------------------- */

type SacarAgoraStep = "form" | "key" | "totp" | "loading" | "success";

export function SacarAgoraModal({
  open,
  onClose,
  autoWithdraw,
}: {
  open: boolean;
  onClose: () => void;
  autoWithdraw: AutoWithdrawView;
}) {
  const [step, setStep] = useState<SacarAgoraStep>("form");
  const [valor, setValor] = useState(autoWithdraw.thresholdReais);
  const [custom, setCustom] = useState("");
  const [pin, setPin] = useState("");
  const [totp, setTotp] = useState("");
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState<EnvioResultado | null>(null);
  const idempRef = useRef<string | null>(null);

  const reset = useCallback(() => {
    setStep("form");
    setValor(autoWithdraw.thresholdReais);
    setCustom("");
    setPin("");
    setTotp("");
    setError("");
    setResultado(null);
    idempRef.current = null;
  }, [autoWithdraw.thresholdReais]);

  const close = useCallback(() => {
    onClose();
    setTimeout(reset, 200);
  }, [onClose, reset]);

  const handleCustom = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setCustom(digits);
    if (digits) setValor(Number(digits) / 100);
  };

  const onPinComplete = async (code: string) => {
    setPin(code);
    setError("");
    const enabled = await get2FAEnabled();
    if (enabled) {
      setTotp("");
      setStep("totp");
    } else {
      void submit(code, undefined);
    }
  };

  const submit = async (pinCode: string, totpCode: string | undefined) => {
    if (!idempRef.current) idempRef.current = crypto.randomUUID();
    setError("");
    setStep("loading");
    try {
      const payload = buildSacarAgoraPayload(autoWithdraw, valor, pinCode, totpCode, idempRef.current);
      const r = await criarEnvioFn({ data: payload });
      setResultado({
        transacaoId: r.transacaoId,
        valor: r.valor,
        taxa: r.taxa,
        status: STATUS_ENVIO[r.status] ?? r.status,
      });
      setStep("success");
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "TOTP_REQUIRED" || code === "TOTP_INVALID") {
        setError("Código 2FA inválido.");
        setTotp("");
        setStep("totp");
        return;
      }
      const msg =
        code === "SECURITY_KEY_INVALID"
          ? "Chave de segurança incorreta."
          : code === "SECURITY_KEY_LOCKED"
            ? "Chave bloqueada por tentativas. Tente novamente mais tarde."
            : code === "INSUFFICIENT_FUNDS"
              ? "Saldo insuficiente para esta transferência."
              : ((err as { message?: string })?.message ?? "Não foi possível concluir o saque.");
      setError(msg);
      setPin("");
      setStep("key");
      if (code !== "SECURITY_KEY_INVALID" && code !== "SECURITY_KEY_LOCKED") idempRef.current = null;
    }
  };

  return (
    <Modal open={open} onClose={close}>
      {step === "form" && (
        <>
          <ModalHeader
            icon={<ArrowUpRight className="h-5 w-5 text-primary-foreground" />}
            title="Sacar agora"
            subtitle={`Para ${autoWithdraw.recipientName}`}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium text-foreground">Valor</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
                  R$
                </span>
                <input
                  inputMode="numeric"
                  value={custom ? formatBRL(Number(custom) / 100).replace("R$", "").trim() : formatBRL(valor).replace("R$", "").trim()}
                  onChange={(e) => handleCustom(e.target.value)}
                  className="h-11 w-full rounded-xl border border-border bg-background pl-11 pr-4 text-sm font-semibold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                />
              </div>
            </div>
            <button
              onClick={() => valor > 0 && setStep("key")}
              disabled={!(valor > 0)}
              className="h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              Continuar
            </button>
          </div>
        </>
      )}

      {step === "key" && (
        <>
          <ModalHeader
            icon={<ShieldCheck className="h-5 w-5 text-primary-foreground" />}
            title="Chave de segurança"
            subtitle="Digite sua chave de 6 dígitos"
            onBack={() => setStep("form")}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <p className="text-center text-xs text-muted-foreground">
              Sacando {formatBRL(valor)} para {autoWithdraw.recipientName}.
            </p>
            <SecurityKeypad onComplete={onPinComplete} error={error || null} />
          </div>
        </>
      )}

      {step === "totp" && (
        <>
          <ModalHeader
            icon={<ShieldCheck className="h-5 w-5 text-primary-foreground" />}
            title="Autenticação em duas etapas"
            subtitle="Código do seu aplicativo autenticador"
            onBack={() => { setStep("key"); setError(""); }}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <input
              autoFocus
              inputMode="numeric"
              value={totp}
              maxLength={6}
              onChange={(e) => { setTotp(e.target.value.replace(/\D/g, "").slice(0, 6)); setError(""); }}
              placeholder="000000"
              className="h-14 w-full rounded-xl border border-border bg-background text-center text-2xl tracking-[0.4em] tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
            />
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <button
              onClick={() => {
                if (totp.length < 6) { setError("Informe o código de 6 dígitos."); return; }
                void submit(pin, totp);
              }}
              className="h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96]"
            >
              Confirmar saque
            </button>
          </div>
        </>
      )}

      {step === "loading" && (
        <div className="grid place-items-center gap-4 py-12 text-center">
          <Loader2 className="h-12 w-12 animate-spin text-lp-orange-light" />
          <p className="text-sm font-medium text-foreground">Processando saque…</p>
        </div>
      )}

      {step === "success" && resultado && (
        <div>
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <div className="grid h-12 w-12 place-items-center rounded-full bg-success/15">
              <CheckCircle2 className="h-7 w-7 text-success" />
            </div>
            <h2 className="text-base font-bold text-foreground">Saque enviado!</h2>
            <p className="text-3xl font-bold tabular-nums text-foreground">{formatBRL(resultado.valor)}</p>
            <p className="text-xs text-muted-foreground">{resultado.status}</p>
          </div>
          <button
            onClick={close}
            className="h-12 w-full rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform active:scale-[0.96]"
          >
            Concluir
          </button>
        </div>
      )}
    </Modal>
  );
}

/* ----------------------------- Receive modal ----------------------------- */

type ReceiveStep = "wallet" | "amount" | "payer" | "charge" | "success";

function PseudoQR({ seed }: { seed: string }) {
  const size = 21;
  const cells: boolean[] = [];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  for (let i = 0; i < size * size; i++) {
    h = (h * 1103515245 + 12345) & 0x7fffffff;
    cells.push((h >> 8) % 2 === 0);
  }
  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
  return (
    <div className="rounded-2xl border border-border bg-white p-4">
      <div
        className="grid gap-px"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, width: 200, height: 200 }}
      >
        {cells.map((on, i) => {
          const r = Math.floor(i / size);
          const c = i % size;
          const finder = isFinder(r, c);
          return (
            <div
              key={i}
              className={cn(
                "h-full w-full",
                finder ? "bg-[#0f2a23]" : on ? "bg-[#0f3b30]" : "bg-transparent",
              )}
            />
          );
        })}
      </div>
    </div>
  );
}

const WALLET_META = {
  asaas:  { label: "PIX Turbo",     emoji: "🚀", minReais: 5, badge: "Principal", color: "border-emerald-500 bg-emerald-500/8 text-emerald-500", gradient: "from-emerald-500/10 to-teal-500/5" },
  onlyup: { label: "PIX Principal", emoji: "⚡", minReais: 5, badge: "Padrão", color: "border-lp-orange bg-lp-orange/8 text-lp-orange", gradient: "from-orange-500/10 to-amber-500/5" },
  ggpix:  { label: "PIX Plus",      emoji: "💎", minReais: 5, badge: "Premium", color: "border-sky-500 bg-sky-500/8 text-sky-500", gradient: "from-sky-500/10 to-cyan-500/5" },
} as const;
type ReceiveWallet = keyof typeof WALLET_META;

type FeePreview = { payerPaysReais: number; feeReais: number; netCreditReais: number };

function ReceiveModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<ReceiveStep>("wallet");
  const [wallet, setWallet] = useState<ReceiveWallet>("asaas");
  const [feeMode, setFeeMode] = useState<"absorb" | "pass">("absorb");
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [payerNome, setPayerNome] = useState("");
  const [payerDoc, setPayerDoc] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerPhone, setPayerPhone] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [cobrancaId, setCobrancaId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [simulando, setSimulando] = useState(false);
  const [feePreview, setFeePreview] = useState<FeePreview | null>(null);
  const [feeLoading, setFeeLoading] = useState(false);
  const feeDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  const { data: walletFees } = useQuery({
    queryKey: ["wallet-fees"],
    queryFn: () => getWalletFeesFn(),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const { data: activeWalletsData, isLoading: walletsLoading } = useQuery({
    queryKey: ["active-wallets"],
    queryFn: () => getActiveWalletsFn(),
  });
  const activeWallets = activeWalletsData ?? [];

  // Se a carteira selecionada não está mais ativa (ou ainda não chegou a lista
  // real), troca pra primeira ativa assim que a fn responder.
  useEffect(() => {
    if (walletsLoading || activeWallets.length === 0) return;
    if (!activeWallets.some((w) => w.id === wallet)) {
      setWallet(activeWallets[0].id as ReceiveWallet);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletsLoading, activeWallets, wallet]);

  // Só 1 carteira ativa pra receber: nem mostra a etapa de escolha, pula
  // direto pro valor.
  useEffect(() => {
    if (step !== "wallet" || walletsLoading || activeWallets.length !== 1) return;
    setWallet(activeWallets[0].id as ReceiveWallet);
    setStep("amount");
  }, [step, walletsLoading, activeWallets]);

  const walletMeta = activeWallets.find((w) => w.id === wallet);
  // Asaas com Cliente Fixo ligado usa o próprio usuário como cliente — nada a
  // coletar. Desligado, exige nome+CPF/CNPJ igual GGPix. OnlyUp nunca exige.
  const asaasRequiresPayer = wallet === "asaas" && walletMeta?.clienteFixo === false;
  const asaasHidesPayer = wallet === "asaas" && walletMeta?.clienteFixo === true;
  const requerPagador = wallet === "ggpix" || asaasRequiresPayer;

  const numericValor = Number(valor.replace(/\D/g, "")) / 100;

  // Fee preview debounced
  useEffect(() => {
    if (feeDebounce.current) clearTimeout(feeDebounce.current);
    const minReais = WALLET_META[wallet].minReais;
    if (!numericValor || numericValor < minReais) { setFeePreview(null); return; }
    setFeeLoading(true);
    feeDebounce.current = setTimeout(async () => {
      try {
        const r = await calcularTaxaFn({ data: { valorReais: numericValor, wallet, feeMode } });
        setFeePreview(r);
      } catch { setFeePreview(null); }
      finally { setFeeLoading(false); }
    }, 500);
    return () => { if (feeDebounce.current) clearTimeout(feeDebounce.current); };
  }, [numericValor, wallet, feeMode]);

  const stopPoll = useCallback(() => {
    if (poll.current) {
      clearInterval(poll.current);
      poll.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    setStep("wallet");
    setWallet("asaas");
    setFeeMode("absorb");
    setValor("");
    setDescricao("");
    setPayerNome("");
    setPayerDoc("");
    setPayerEmail("");
    setPayerPhone("");
    setError("");
    setCobrancaId("");
    setQrCode("");
    setQrImage("");
    setSimulando(false);
    setFeePreview(null);
  }, []);

  const close = useCallback(() => {
    stopPoll();
    onClose();
    setTimeout(reset, 200);
  }, [onClose, reset, stopPoll]);

  // Gera a imagem do QR a partir do código copia-e-cola real.
  useEffect(() => {
    if (!qrCode) {
      setQrImage("");
      return;
    }
    let cancelled = false;
    generateQrWithLogoDataUrl(qrCode, { margin: 1, width: 200 })
      .then((url) => !cancelled && setQrImage(url))
      .catch(() => !cancelled && setQrImage(""));
    return () => {
      cancelled = true;
    };
  }, [qrCode]);

  // Confirmação REAL: faz polling do status da cobrança; quando 'paid', mostra sucesso.
  useEffect(() => {
    if (step !== "charge" || !cobrancaId) return;
    stopPoll();
    poll.current = setInterval(async () => {
      try {
        const { status } = await getCobrancaStatusFn({ data: { id: cobrancaId } });
        if (status === "paid") {
          stopPoll();
          setStep("success");
        }
      } catch {
        /* ignora erros transitórios de polling */
      }
    }, 3000);
    return stopPoll;
  }, [step, cobrancaId, stopPoll]);

  useEffect(() => stopPoll, [stopPoll]);

  const handleValor = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(
      digits
        ? formatBRL(Number(digits) / 100)
            .replace("R$", "")
            .trim()
        : "",
    );
  };

  const gerar = async () => {
    const minReais = WALLET_META[wallet].minReais;
    if (numericValor < minReais) {
      setError(`Valor mínimo é ${formatBRL(minReais)}.`);
      return;
    }
    const docDigits = payerDoc.replace(/\D/g, "");
    if (requerPagador) {
      if (!payerNome.trim()) {
        setError("Informe o nome do pagador.");
        return;
      }
      if (docDigits.length !== 11 && docDigits.length !== 14) {
        setError("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.");
        return;
      }
    } else if (docDigits && docDigits.length !== 11 && docDigits.length !== 14) {
      setError("CPF deve ter 11 dígitos ou CNPJ 14 dígitos.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const cobranca = await criarCobrancaFn({
        data: {
          valorReais: numericValor,
          wallet,
          feeMode,
          descricao: descricao || undefined,
          payerName: payerNome.trim(),
          payerDocument: docDigits,
          ...(asaasRequiresPayer
            ? {
                asaasPayer: {
                  name: payerNome.trim(),
                  cpfCnpj: docDigits,
                  email: payerEmail.trim() || undefined,
                  phone: payerPhone.trim() || undefined,
                },
              }
            : {}),
        },
      });
      setCobrancaId(cobranca.id);
      setQrCode(cobranca.qrCode ?? "");
      setStep("charge");
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : `Não foi possível gerar a cobrança. Verifique o valor mínimo (${formatBRL(WALLET_META[wallet].minReais)}) e tente novamente.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const simular = async () => {
    if (!cobrancaId) return;
    setSimulando(true);
    try {
      await simularPagamentoFn({ data: { id: cobrancaId } });
      // o polling detecta 'paid' e avança para o sucesso
    } catch {
      toast.error("Não foi possível simular o pagamento.");
      setSimulando(false);
    }
  };

  return (
    <Modal open={open} onClose={close}>
      {step === "wallet" && (
        <>
          <div className="flex items-start justify-between p-5 pb-0">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-success/15">
                <ArrowDownLeft className="h-5 w-5 text-success" />
              </div>
              <div>
                <h2 className="text-lg font-bold tracking-tight text-foreground">Receber via PIX</h2>
                <p className="text-xs text-muted-foreground">De qual carteira?</p>
              </div>
            </div>
            <button onClick={close} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="p-5">
            {walletsLoading ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="h-[4.75rem] animate-pulse rounded-2xl bg-muted/40" />
                <div className="h-[4.75rem] animate-pulse rounded-2xl bg-muted/40" />
              </div>
            ) : activeWallets.length === 0 ? (
              <p className="rounded-2xl border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                Nenhuma carteira de recebimento está ativa no momento.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {activeWallets.map((aw) => {
                  const w = aw.id as ReceiveWallet;
                  const m = WALLET_META[w];
                  const feeStr = walletFees ? walletFees[w].percentStr + walletFees[w].fixedStr : null;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => { setWallet(w); setError(""); setFeePreview(null); setStep("amount"); }}
                      className="relative flex flex-col gap-2 rounded-2xl border-2 border-border bg-card p-4 text-left transition-[border-color,background-color,transform] hover:border-muted-foreground/30 active:scale-[0.96]"
                    >
                      <span className="text-xl">{m.emoji}</span>
                      <div>
                        <p className="text-sm font-bold text-foreground">{m.label}</p>
                        <p className="text-xs text-muted-foreground">{feeStr ?? `mín. ${formatBRL(m.minReais)}`}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {step === "amount" && (
        <>
          <div className="flex items-start justify-between p-5 pb-0">
            <div className="flex items-center gap-3">
              {activeWallets.length > 1 ? (
                <button
                  onClick={() => setStep("wallet")}
                  aria-label="Voltar"
                  className="relative grid h-10 w-10 place-items-center rounded-xl text-foreground hover:bg-muted"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              ) : (
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-success/15">
                  <ArrowDownLeft className="h-5 w-5 text-success" />
                </div>
              )}
              <div>
                <h2 className="text-lg font-bold tracking-tight text-foreground">Receber via PIX</h2>
                <p className="text-xs text-muted-foreground">{WALLET_META[wallet].label}</p>
              </div>
            </div>
            <button onClick={close} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-5 p-5">
            <div className="rounded-2xl border border-border bg-muted/20 p-4 space-y-4">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Valor a cobrar</label>
                <div className="flex min-w-0 items-baseline gap-2">
                  <span className="shrink-0 text-2xl font-bold text-muted-foreground">R$</span>
                  <input
                    inputMode="numeric"
                    value={valor}
                    onChange={(e) => handleValor(e.target.value)}
                    placeholder="0,00"
                    className="min-w-0 flex-1 bg-transparent text-4xl font-black tabular-nums text-foreground outline-none placeholder:text-muted-foreground/30"
                  />
                </div>
                {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-border/50 pt-4">
                {PRESETS.map((v) => {
                  const active = numericValor === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setValor(formatBRL(v).replace("R$", "").trim())}
                      className={cn(
                        "h-9 rounded-xl border text-xs font-semibold tabular-nums transition-colors",
                        active
                          ? "border-transparent bg-gradient-brand text-primary-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted",
                      )}
                    >
                      {formatBRL(v)}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between border-t border-border/50 pt-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">Repassar taxa ao pagador</p>
                  <p className="text-xs text-muted-foreground">
                    {feeMode === "pass" ? "Pagador paga a mais; você recebe o valor exato." : "Taxa sai do valor que você recebe."}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={feeMode === "pass"}
                  onClick={() => setFeeMode(feeMode === "pass" ? "absorb" : "pass")}
                  className={cn("relative ml-4 h-6 w-11 shrink-0 rounded-full transition-colors", feeMode === "pass" ? "bg-lp-orange" : "bg-muted")}
                >
                  <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", feeMode === "pass" ? "left-[calc(100%-1.375rem)]" : "left-0.5")} />
                </button>
              </div>

              {(feePreview || feeLoading) && numericValor >= WALLET_META[wallet].minReais && (
                <div className="rounded-xl bg-background border border-border/60 px-3 py-2.5">
                  {feeLoading ? (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Calculando...</span>
                    </div>
                  ) : feePreview ? (
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between text-muted-foreground">
                        <span>Pagador paga</span>
                        <span className="tabular-nums font-medium text-foreground">{formatBRL(feePreview.payerPaysReais)}</span>
                      </div>
                      <div className="flex justify-between text-muted-foreground">
                        <span>Taxa plataforma</span>
                        <span className="tabular-nums">− {formatBRL(feePreview.feeReais)}</span>
                      </div>
                      <div className="flex justify-between border-t border-border pt-1 font-semibold">
                        <span className="text-foreground">Você recebe</span>
                        <span className="tabular-nums text-success">{formatBRL(feePreview.netCreditReais)}</span>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            <button
              onClick={() => {
                if (numericValor < WALLET_META[wallet].minReais) {
                  setError(`Valor mínimo é ${formatBRL(WALLET_META[wallet].minReais)}.`);
                  return;
                }
                setError("");
                setStep("payer");
              }}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-brand text-sm font-bold text-primary-foreground shadow-glow-mint transition-all hover:opacity-90"
              style={{ height: "3.25rem" }}
            >
              Continuar
            </button>
          </div>
        </>
      )}

      {step === "payer" && (
        <>
          <div className="flex items-start justify-between p-5 pb-0">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setStep("amount")}
                aria-label="Voltar"
                className="relative grid h-10 w-10 place-items-center rounded-xl text-foreground hover:bg-muted"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div>
                <h2 className="text-lg font-bold tracking-tight text-foreground">Receber via PIX</h2>
                <p className="text-xs text-muted-foreground">{formatBRL(numericValor)}</p>
              </div>
            </div>
            <button onClick={close} className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-5 p-5">
            {/* Dados do pagador — ocultos quando Asaas está com Cliente Fixo ligado: a
                cobrança usa o próprio usuário como cliente, não há nada a coletar. */}
            {asaasHidesPayer ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-border bg-muted/20 p-4">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">
                  Cliente Fixo está ativo pra essa carteira — a cobrança usa seus próprios dados
                  como cliente, sem precisar identificar o pagador.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Dados do pagador
                  {!requerPagador && <span className="normal-case font-normal"> (opcional)</span>}
                </p>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Nome completo</label>
                  <input
                    value={payerNome}
                    onChange={(e) => setPayerNome(e.target.value)}
                    placeholder="Ex.: João Silva"
                    className={inputCls()}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">CPF ou CNPJ</label>
                  <input
                    inputMode="numeric"
                    value={payerDoc}
                    onChange={(e) => setPayerDoc(e.target.value)}
                    placeholder="Ex.: 000.000.000-00"
                    className={inputCls()}
                  />
                </div>
                {asaasRequiresPayer && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-muted-foreground">
                        Email <span className="font-normal">(opcional)</span>
                      </label>
                      <input
                        type="email"
                        value={payerEmail}
                        onChange={(e) => setPayerEmail(e.target.value)}
                        placeholder="pagador@email.com"
                        className={inputCls()}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-muted-foreground">
                        Telefone <span className="font-normal">(opcional)</span>
                      </label>
                      <input
                        value={payerPhone}
                        onChange={(e) => setPayerPhone(e.target.value)}
                        placeholder="(00) 00000-0000"
                        className={inputCls()}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Descrição <span className="font-normal">(opcional)</span>
              </label>
              <input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Ex.: Pedido #123"
                className={inputCls()}
              />
            </div>

            {error && <p role="alert" className="text-xs text-destructive">{error}</p>}

            <button
              onClick={gerar}
              disabled={loading}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-brand text-sm font-bold text-primary-foreground shadow-glow-mint transition-all hover:opacity-90 disabled:opacity-60"
              style={{ height: "3.25rem" }}
            >
              {loading ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Gerando...</>
              ) : (
                <><ArrowDownLeft className="h-4 w-4" /> Gerar cobrança PIX</>
              )}
            </button>
          </div>
        </>
      )}

      {step === "charge" && (
        <>
          <ModalHeader
            icon={<ArrowDownLeft className="h-5 w-5 text-success" />}
            title="Aguardando pagamento"
            subtitle={formatBRL(numericValor)}
            onClose={close}
            tint="bg-success/15"
          />
          <div className="text-center">
            {descricao && <p className="mb-3 text-sm text-muted-foreground">{descricao}</p>}
            <div className="flex justify-center">
              {qrImage ? (
                <div className="rounded-2xl border border-border bg-white p-4">
                  <img src={qrImage} alt="QR Code PIX" width={200} height={200} />
                </div>
              ) : (
                <PseudoQR seed={qrCode || "laranajapay"} />
              )}
            </div>
            <div className="mt-4 text-left">
              <p className="mb-1.5 text-sm font-medium text-foreground">Código copia e cola</p>
              <div className="flex items-stretch gap-2">
                <p className="min-w-0 flex-1 truncate rounded-xl border border-border bg-muted/50 px-3 py-2.5 text-xs text-muted-foreground">
                  {qrCode}
                </p>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(qrCode);
                    toast.success("Código copiado!");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground"
                >
                  <Copy className="h-4 w-4" /> Copiar
                </button>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-warning/15 py-3 text-sm font-medium text-warning-foreground">
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Aguardando
              pagamento…
            </div>
            {import.meta.env.DEV && (
              <button
                onClick={simular}
                disabled={simulando}
                className="mt-3 text-xs font-medium text-lp-orange hover:underline disabled:opacity-60"
              >
                {simulando ? "Confirmando…" : "(DEV) Simular pagamento recebido"}
              </button>
            )}
          </div>
        </>
      )}

      {step === "success" && (
        <SuccessAnim
          title="Pagamento recebido!"
          description={
            <>
              Você recebeu{" "}
              <span className="font-semibold text-foreground">{formatBRL(numericValor)}</span>
            </>
          }
          onClose={close}
        />
      )}
    </Modal>
  );
}

/* ----------------------------- Provider ----------------------------- */

export function TransferProvider({ children }: { children: ReactNode }) {
  const [sendOpen, setSendOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);

  const openSend = useCallback(() => setSendOpen(true), []);
  const openReceive = useCallback(() => setReceiveOpen(true), []);

  return (
    <TransferContext.Provider value={{ openSend, openReceive }}>
      {children}
      <SendModal open={sendOpen} onClose={() => setSendOpen(false)} />
      <ReceiveModal open={receiveOpen} onClose={() => setReceiveOpen(false)} />
    </TransferContext.Provider>
  );
}
