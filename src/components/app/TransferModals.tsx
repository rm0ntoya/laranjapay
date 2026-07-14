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
        className="absolute inset-0 bg-black/70 backdrop-blur-md animate-in fade-in"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md animate-in fade-in slide-in-from-bottom-4 sm:zoom-in-95">
        <div className="max-h-[90dvh] overflow-y-auto rounded-t-3xl border border-white/[0.08] bg-black/60 p-6 shadow-2xl shadow-black/60 backdrop-blur-xl sm:rounded-3xl">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 rounded-t-3xl bg-gradient-to-b from-[#ff6a00]/[0.07] to-transparent" />
          <div className="relative">{children}</div>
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
    <div className="mb-6 flex items-center gap-3">
      {onBack ? (
        <button
          onClick={onBack}
          aria-label="Voltar"
          className="relative grid h-9 w-9 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-white transition-colors after:absolute after:-inset-0.5 hover:bg-white/[0.06]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      ) : (
        <span className={cn("grid h-11 w-11 place-items-center rounded-2xl ring-1 ring-white/10", tint)}>{icon}</span>
      )}
      <div className="flex-1">
        <h2 className="text-lg font-semibold tracking-tight text-white">{title}</h2>
        {subtitle && <p className="font-mono text-[11px] uppercase tracking-wider text-white/50">{subtitle}</p>}
      </div>
      <button
        onClick={onClose}
        aria-label="Fechar"
        className="relative grid h-9 w-9 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-white/60 transition-colors after:absolute after:-inset-0.5 hover:bg-white/[0.06] hover:text-white"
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
        <span className="absolute inset-0 rounded-full bg-[#ff6a00]/20 animate-ping-slow" />
        <span className="absolute inset-2 rounded-full bg-[#ff6a00]/15" />
        <CheckCircle2 className="relative h-16 w-16 text-[#ff8a3d] animate-pop" />
      </div>
      <h2 className="mt-4 text-xl font-bold text-balance text-white">{title}</h2>
      <p className="mt-1 text-sm text-white/60">{description}</p>
      <button
        onClick={onClose}
        className="mt-6 h-12 w-full rounded-2xl bg-gradient-brand text-sm font-semibold text-primary-foreground shadow-lg shadow-[#ff6a00]/25 transition-transform active:scale-[0.96]"
      >
        Concluir
      </button>
    </div>
  );
}

function inputCls() {
  return "h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-[16px] text-white outline-none transition-colors placeholder:text-white/30 focus:border-[#ff6a00] focus:ring-2 focus:ring-[#ff6a00]/30 sm:text-sm";
}

/* ----------------------------- Send modal ----------------------------- */

type SendStep = "form" | "confirm" | "key" | "totp" | "loading" | "success";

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
  const [step, setStep] = useState<SendStep>("form");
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
  const [wallet, setWallet] = useState<"onlyup" | "ggpix">("onlyup");

  const tipoChave = chave.trim() ? detectPixKeyType(chave) : "random";

  const reset = useCallback(() => {
    setStep("form");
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
    setWallet("onlyup");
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
        setError(code === "TOTP_REQUIRED" ? "Digite o código do seu app autenticador." : "Código 2FA inválido.");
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
      {step === "form" && (
        <>
          <ModalHeader
            icon={<ArrowUpRight className="h-5 w-5 text-primary-foreground" />}
            title="Enviar dinheiro"
            subtitle="Transferência instantânea"
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div>
            <label className="mb-2 block font-mono text-xs uppercase tracking-wider text-white/50">Carteira de envio</label>
            <div className="grid grid-cols-2 gap-3">
              {(Object.keys(WALLET_META) as (keyof typeof WALLET_META)[]).map((w) => {
                const m = WALLET_META[w];
                const disabled = false; // Ambas as carteiras suportam saque agora.
                const active = wallet === w;
                return (
                  <button
                    key={w}
                    type="button"
                    disabled={disabled}
                    onClick={() => !disabled && setWallet(w)}
                    className={cn(
                      "relative flex flex-col gap-1.5 rounded-2xl border p-3 text-left transition-[border-color,background-color,transform] active:scale-[0.96]",
                      disabled
                        ? "cursor-not-allowed border-white/[0.06] bg-white/[0.02] opacity-40"
                        : active
                          ? "border-[#ff6a00]/60 bg-[#ff6a00]/[0.08] shadow-[0_0_0_1px_rgba(255,106,0,0.2)]"
                          : "border-white/[0.08] bg-white/[0.03] hover:border-white/20",
                    )}
                  >
                    {disabled && (
                      <span className="absolute right-2 top-2 rounded-full bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white/40">
                        Em breve
                      </span>
                    )}
                    <span className="text-lg">{m.emoji}</span>
                    <p className={cn("text-sm font-bold", active && !disabled ? "text-[#ff8a3d]" : "text-white")}>{m.label}</p>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="mt-5 space-y-5">
            <div>
              <label className="mb-2 block font-mono text-xs uppercase tracking-wider text-white/50">Valor</label>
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
                        ? "border-[#ff6a00]/60 bg-[#ff6a00]/[0.12] text-[#ff8a3d]"
                        : "border-white/[0.08] bg-white/[0.03] text-white hover:bg-white/[0.06]",
                    )}
                  >
                    {formatBRL(v)}
                  </button>
                ))}
                <div className="relative col-span-3">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-white/50">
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
                    className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-11 pr-4 text-[16px] font-semibold tabular-nums text-white outline-none transition-colors placeholder:text-white/30 focus:border-[#ff6a00] focus:ring-2 focus:ring-[#ff6a00]/30 sm:text-sm"
                  />
                </div>
              </div>
            </div>
            <div>
              <label className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/50">
                Chave PIX do destinatário
              </label>
              <input
                value={chave}
                onChange={(e) => setChave(e.target.value)}
                placeholder="CPF, e-mail, telefone ou chave aleatória"
                className={inputCls()}
              />
              {chave.trim() && (
                <p className="mt-1 text-xs text-white/50">
                  Tipo detectado: <span className="text-[#ff8a3d]">{pixKeyTypeLabel(tipoChave)}</span>
                </p>
              )}
            </div>
            <div>
              <label className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-white/50">
                Nome completo do destinatário
              </label>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Carlos Mendes Silva"
                className={inputCls()}
              />
            </div>
            <div className="space-y-1.5 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 text-sm">
              <div className="flex justify-between text-white/60">
                <span>Valor</span>
                <span className="tabular-nums text-white">{formatBRL(valor)}</span>
              </div>
              <div className="flex justify-between text-white/60">
                <span>Taxa</span>
                <span className="tabular-nums text-white">{formatBRL(FEE)}</span>
              </div>
              <div className="flex justify-between border-t border-white/[0.08] pt-2 font-semibold text-white">
                <span>Total</span>
                <span className="tabular-nums text-[#ff8a3d]">{formatBRL(total)}</span>
              </div>
            </div>
            <button
              onClick={() => podeContinuar && setStep("confirm")}
              disabled={!podeContinuar}
              className="h-12 w-full rounded-2xl bg-gradient-brand text-sm font-semibold text-primary-foreground shadow-lg shadow-[#ff6a00]/25 transition-transform active:scale-[0.96] disabled:opacity-40 disabled:shadow-none"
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
            onBack={() => setStep("form")}
            onClose={close}
            tint="bg-gradient-brand"
          />
          <div className="space-y-4">
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-white/50">Destinatário</span>
                <span className="font-semibold text-white">{nome}</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-3 text-sm">
                <span className="text-white/50">Chave PIX</span>
                <span className="truncate font-medium text-white">{chave}</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-sm">
                <span className="text-white/50">Valor</span>
                <span className="tabular-nums text-white">{formatBRL(valor)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-white/50">Taxa</span>
                <span className="tabular-nums text-white">{formatBRL(FEE)}</span>
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.08] pt-2.5">
                <span className="text-sm text-white/50">Total debitado</span>
                <span className="text-xl font-bold tabular-nums text-[#ff8a3d]">
                  {formatBRL(total)}
                </span>
              </div>
            </div>
            <button
              onClick={() => setStep("key")}
              className="h-12 w-full rounded-2xl bg-gradient-brand text-sm font-semibold text-primary-foreground shadow-lg shadow-[#ff6a00]/25 transition-transform active:scale-[0.96]"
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
            <p className="text-center text-xs text-white/50">
              Enviando <span className="font-semibold text-white">{formatBRL(total)}</span> para <span className="font-semibold text-white">{nome}</span>.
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
              className="h-14 w-full rounded-2xl border border-white/[0.08] bg-white/[0.03] text-center text-2xl tracking-[0.4em] tabular-nums text-white outline-none transition-colors placeholder:text-white/25 focus:border-[#ff6a00] focus:ring-2 focus:ring-[#ff6a00]/30"
            />
            {error && (
              <p role="alert" className="text-sm text-red-400">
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
              className="h-12 w-full rounded-2xl bg-gradient-brand text-sm font-semibold text-primary-foreground shadow-lg shadow-[#ff6a00]/25 transition-transform active:scale-[0.96]"
            >
              Confirmar transferência
            </button>
          </div>
        </>
      )}

      {step === "loading" && (
        <div className="grid place-items-center gap-4 py-12 text-center">
          <Loader2 className="h-12 w-12 animate-spin text-[#ff8a3d]" />
          <p className="text-sm font-medium text-white/70">Processando transferência…</p>
        </div>
      )}

      {step === "success" && resultado && (
        <div>
          {/* Comprovante */}
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]">
            <div className="relative flex flex-col items-center gap-2 border-b border-white/[0.08] px-6 pb-5 pt-6 text-center">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#ff6a00]/[0.08] to-transparent" />
              <img src={logoUrl} alt="LaranjaPay" className="relative h-7 w-auto" />
              <div className="relative mt-1 grid h-12 w-12 place-items-center rounded-full bg-[#ff6a00]/15 ring-1 ring-[#ff6a00]/25">
                <CheckCircle2 className="h-7 w-7 text-[#ff8a3d]" />
              </div>
              <h2 className="relative text-base font-bold text-white">
                Comprovante de transferência PIX
              </h2>
              <p className="relative text-3xl font-bold tabular-nums text-white">
                {formatBRL(resultado.valor)}
              </p>
              <p className="relative text-xs text-white/50">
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
                  <dt className="text-white/50">{k}</dt>
                  <dd className="max-w-[60%] break-all text-right font-medium text-white">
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
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.03] text-sm font-semibold text-white transition-colors hover:bg-white/[0.06] disabled:opacity-60"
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
              className="h-12 flex-1 rounded-2xl bg-gradient-brand text-sm font-semibold text-primary-foreground shadow-lg shadow-[#ff6a00]/25 transition-transform active:scale-[0.96]"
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
        setError(code === "TOTP_REQUIRED" ? "Digite o código do seu app autenticador." : "Código 2FA inválido.");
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
              <label className="mb-2 block font-mono text-xs uppercase tracking-wider text-white/50">Valor</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-white/50">
                  R$
                </span>
                <input
                  inputMode="numeric"
                  value={custom ? formatBRL(Number(custom) / 100).replace("R$", "").trim() : formatBRL(valor).replace("R$", "").trim()}
                  onChange={(e) => handleCustom(e.target.value)}
                  className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] pl-11 pr-4 text-sm font-semibold tabular-nums text-white outline-none transition-colors focus:border-[#ff6a00] focus:ring-2 focus:ring-[#ff6a00]/30"
                />
              </div>
            </div>
            <button
              onClick={() => valor > 0 && setStep("key")}
              disabled={!(valor > 0)}
              className="h-12 w-full rounded-2xl bg-gradient-brand text-sm font-semibold text-primary-foreground shadow-lg shadow-[#ff6a00]/25 transition-transform active:scale-[0.96] disabled:opacity-40 disabled:shadow-none"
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
            <p className="text-center text-xs text-white/50">
              Sacando <span className="font-semibold text-white">{formatBRL(valor)}</span> para <span className="font-semibold text-white">{autoWithdraw.recipientName}</span>.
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
              className="h-14 w-full rounded-2xl border border-white/[0.08] bg-white/[0.03] text-center text-2xl tracking-[0.4em] tabular-nums text-white outline-none transition-colors placeholder:text-white/25 focus:border-[#ff6a00] focus:ring-2 focus:ring-[#ff6a00]/30"
            />
            {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
            <button
              onClick={() => {
                if (totp.length < 6) { setError("Informe o código de 6 dígitos."); return; }
                void submit(pin, totp);
              }}
              className="h-12 w-full rounded-2xl bg-gradient-brand text-sm font-semibold text-primary-foreground shadow-lg shadow-[#ff6a00]/25 transition-transform active:scale-[0.96]"
            >
              Confirmar saque
            </button>
          </div>
        </>
      )}

      {step === "loading" && (
        <div className="grid place-items-center gap-4 py-12 text-center">
          <Loader2 className="h-12 w-12 animate-spin text-[#ff8a3d]" />
          <p className="text-sm font-medium text-white/70">Processando saque…</p>
        </div>
      )}

      {step === "success" && resultado && (
        <div>
          <div className="relative flex flex-col items-center gap-2 py-6 text-center">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#ff6a00]/[0.08] to-transparent" />
            <div className="relative grid h-12 w-12 place-items-center rounded-full bg-[#ff6a00]/15 ring-1 ring-[#ff6a00]/25">
              <CheckCircle2 className="h-7 w-7 text-[#ff8a3d]" />
            </div>
            <h2 className="relative text-base font-bold text-white">Saque enviado!</h2>
            <p className="relative text-3xl font-bold tabular-nums text-white">{formatBRL(resultado.valor)}</p>
            <p className="relative text-xs text-white/50">{resultado.status}</p>
          </div>
          <button
            onClick={close}
            className="h-12 w-full rounded-2xl bg-gradient-brand text-sm font-semibold text-primary-foreground shadow-lg shadow-[#ff6a00]/25 transition-transform active:scale-[0.96]"
          >
            Concluir
          </button>
        </div>
      )}
    </Modal>
  );
}

/* ----------------------------- Receive modal ----------------------------- */

type ReceiveStep = "form" | "charge" | "success";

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
    <div className="rounded-2xl border border-white/[0.08] bg-white p-4 shadow-lg shadow-black/40">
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
  onlyup: { label: "PIX Principal", emoji: "⚡", minReais: 5, badge: "Padrão", color: "border-lp-orange bg-lp-orange/8 text-lp-orange", gradient: "from-orange-500/10 to-amber-500/5" },
  ggpix:  { label: "PIX Plus",      emoji: "💎", minReais: 5, badge: "Premium", color: "border-sky-500 bg-sky-500/8 text-sky-500", gradient: "from-sky-500/10 to-cyan-500/5" },
} as const;
type ReceiveWallet = keyof typeof WALLET_META;

type FeePreview = { payerPaysReais: number; feeReais: number; netCreditReais: number };

function ReceiveModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<ReceiveStep>("form");
  const [wallet, setWallet] = useState<ReceiveWallet>("onlyup");
  const [feeMode, setFeeMode] = useState<"absorb" | "pass">("absorb");
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [payerNome, setPayerNome] = useState("");
  const [payerDoc, setPayerDoc] = useState("");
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
    setStep("form");
    setWallet("onlyup");
    setFeeMode("absorb");
    setValor("");
    setDescricao("");
    setPayerNome("");
    setPayerDoc("");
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
    if (!payerNome.trim()) {
      setError("Informe o nome do pagador.");
      return;
    }
    const docDigits = payerDoc.replace(/\D/g, "");
    if (docDigits.length !== 11 && docDigits.length !== 14) {
      setError("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.");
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
        },
      });
      setCobrancaId(cobranca.id);
      setQrCode(cobranca.qrCode ?? "");
      setStep("charge");
    } catch {
      setError(
        `Não foi possível gerar a cobrança. Verifique o valor mínimo (${formatBRL(WALLET_META[wallet].minReais)}) e tente novamente.`,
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
      {step === "form" && (
        <>
          {/* Header compacto */}
          <div className="flex items-start justify-between p-5 pb-0">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-2xl bg-[#ff6a00]/15 ring-1 ring-[#ff6a00]/25">
                <ArrowDownLeft className="h-5 w-5 text-[#ff8a3d]" />
              </div>
              <div>
                <h2 className="text-lg font-bold tracking-tight text-white">Receber via PIX</h2>
                <p className="font-mono text-[11px] uppercase tracking-wider text-white/50">Gere uma cobrança instantânea</p>
              </div>
            </div>
            <button onClick={close} className="grid h-8 w-8 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-white/60 transition-colors hover:bg-white/[0.06] hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-5 p-5">
            {/* Wallet selector */}
            <div className="grid grid-cols-2 gap-3">
              {(Object.keys(WALLET_META) as ReceiveWallet[]).map((w) => {
                const m = WALLET_META[w];
                const active = wallet === w;
                const feeStr = walletFees ? walletFees[w].percentStr + walletFees[w].fixedStr : null;
                return (
                  <button
                    key={w}
                    type="button"
                    onClick={() => { setWallet(w); setError(""); setFeePreview(null); }}
                    className={cn(
                      "relative flex flex-col gap-2 rounded-2xl border p-4 text-left transition-[border-color,background-color,transform] active:scale-[0.96]",
                      active
                        ? cn("border-current bg-gradient-to-br", m.color, m.gradient)
                        : "border-white/[0.08] bg-white/[0.03] hover:border-white/20",
                    )}
                  >
                    {active && (
                      <span className="absolute right-2 top-2 flex h-5 items-center rounded-full bg-current/15 px-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                        {m.badge}
                      </span>
                    )}
                    <span className="text-xl">{m.emoji}</span>
                    <div>
                      <p className={cn("text-sm font-bold", active ? "text-current" : "text-white")}>{m.label}</p>
                      <p className={cn("text-xs", active ? "text-current/70" : "text-white/50")}>
                        {feeStr ?? `mín. ${formatBRL(m.minReais)}`}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Valor + fee mode toggle em bloco integrado */}
            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-4">
              {/* Input valor */}
              <div>
                <label className="mb-2 block font-mono text-xs uppercase tracking-wider text-white/50">Valor a cobrar</label>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-white/50">R$</span>
                  <input
                    inputMode="numeric"
                    value={valor}
                    onChange={(e) => handleValor(e.target.value)}
                    placeholder="0,00"
                    className="flex-1 bg-transparent text-4xl font-black tabular-nums text-white outline-none placeholder:text-white/20"
                  />
                </div>
                {error && <p role="alert" className="mt-1 text-xs text-red-400">{error}</p>}
              </div>

              {/* Fee mode toggle */}
              <div className="flex items-center justify-between border-t border-white/[0.08] pt-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">Repassar taxa ao pagador</p>
                  <p className="text-xs text-white/50">
                    {feeMode === "pass" ? "Pagador paga a mais; você recebe o valor exato." : "Taxa sai do valor que você recebe."}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={feeMode === "pass"}
                  onClick={() => setFeeMode(feeMode === "pass" ? "absorb" : "pass")}
                  className={cn("relative ml-4 h-6 w-11 shrink-0 rounded-full transition-colors", feeMode === "pass" ? "bg-[#ff6a00]" : "bg-white/10")}
                >
                  <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", feeMode === "pass" ? "left-[calc(100%-1.375rem)]" : "left-0.5")} />
                </button>
              </div>

              {/* Fee preview */}
              {(feePreview || feeLoading) && numericValor >= WALLET_META[wallet].minReais && (
                <div className="rounded-xl border border-white/[0.08] bg-black/40 px-3 py-2.5">
                  {feeLoading ? (
                    <div className="flex items-center gap-2 text-xs text-white/50">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Calculando...</span>
                    </div>
                  ) : feePreview ? (
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between text-white/50">
                        <span>Pagador paga</span>
                        <span className="tabular-nums font-medium text-white">{formatBRL(feePreview.payerPaysReais)}</span>
                      </div>
                      <div className="flex justify-between text-white/50">
                        <span>Taxa plataforma</span>
                        <span className="tabular-nums">− {formatBRL(feePreview.feeReais)}</span>
                      </div>
                      <div className="flex justify-between border-t border-white/[0.08] pt-1 font-semibold">
                        <span className="text-white">Você recebe</span>
                        <span className="tabular-nums text-[#ff8a3d]">{formatBRL(feePreview.netCreditReais)}</span>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {/* Dados do pagador */}
            <div className="space-y-3">
              <p className="font-mono text-xs uppercase tracking-wider text-white/50">Dados do pagador</p>
              <input
                value={payerNome}
                onChange={(e) => setPayerNome(e.target.value)}
                placeholder="Nome completo"
                className={inputCls()}
              />
              <input
                inputMode="numeric"
                value={payerDoc}
                onChange={(e) => setPayerDoc(e.target.value)}
                placeholder="CPF ou CNPJ"
                className={inputCls()}
              />
              <input
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                placeholder="Descrição (opcional)"
                className={inputCls()}
              />
            </div>

            <button
              onClick={gerar}
              disabled={loading}
              className="flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-brand text-sm font-bold text-primary-foreground shadow-lg shadow-[#ff6a00]/25 transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-60"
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
            icon={<ArrowDownLeft className="h-5 w-5 text-[#ff8a3d]" />}
            title="Aguardando pagamento"
            subtitle={formatBRL(numericValor)}
            onClose={close}
            tint="bg-[#ff6a00]/15"
          />
          <div className="text-center">
            {descricao && <p className="mb-3 text-sm text-white/60">{descricao}</p>}
            <div className="flex justify-center">
              {qrImage ? (
                <div className="rounded-2xl border border-white/[0.08] bg-white p-4 shadow-lg shadow-black/40">
                  <img src={qrImage} alt="QR Code PIX" width={200} height={200} />
                </div>
              ) : (
                <PseudoQR seed={qrCode || "laranajapay"} />
              )}
            </div>
            <div className="mt-4 text-left">
              <p className="mb-1.5 font-mono text-xs uppercase tracking-wider text-white/50">Código copia e cola</p>
              <div className="flex items-stretch gap-2">
                <p className="min-w-0 flex-1 truncate rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-xs text-white/60">
                  {qrCode}
                </p>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(qrCode);
                    toast.success("Código copiado!");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-brand px-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-[#ff6a00]/25 transition-transform active:scale-[0.96]"
                >
                  <Copy className="h-4 w-4" /> Copiar
                </button>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-[#ff6a00]/25 bg-[#ff6a00]/[0.08] py-3 text-sm font-medium text-[#ff8a3d]">
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Aguardando
              pagamento…
            </div>
            {import.meta.env.DEV && (
              <button
                onClick={simular}
                disabled={simulando}
                className="mt-3 text-xs font-medium text-[#ff8a3d] hover:underline disabled:opacity-60"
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
