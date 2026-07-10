import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, CheckCircle2, Loader2, QrCode, Zap, Gem, Landmark, Wallet as WalletIcon, RefreshCw } from "lucide-react";
import { generateQrWithLogoDataUrl } from "@/lib/qrcode-with-logo";
import { formatBRL } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { criarCobrancaFn, calcularTaxaFn } from "@/lib/api/cobranca.functions";
import { getActiveWalletsFn } from "@/lib/api/wallets.functions";
import type { WalletId } from "@/lib/payments/types";
import { PageHeader } from "@/components/ui-pro/PageHeader";
import { StatCard } from "@/components/ui-pro/StatCard";
import { SkeletonBlock } from "@/components/ui-pro/SkeletonBlock";
import { EmptyState } from "@/components/ui-pro/EmptyState";

export const Route = createFileRoute("/app/receber")({
  head: () => ({ meta: [{ title: "Receber via PIX — LaranjaPay" }] }),
  component: Receber,
});

type Wallet = WalletId;

/** Nomes de exibição — nunca expomos o provedor real ao usuário final. Fallback
 *  local usado onde a lista de carteiras ativas (`getActiveWalletsFn`) ainda não
 *  chegou; a seleção em si usa label/mínimo vindos da fn. */
const WALLET_LABEL: Record<Wallet, string> = {
  onlyup: 'PIX Principal',
  ggpix: 'PIX Plus',
  asaas: 'PIX Turbo',
};

const WALLET_MIN_REAIS: Record<Wallet, number> = {
  onlyup: 5.00,
  ggpix: 5.00,
  asaas: 5.00,
};

const WALLET_THEME: Record<Wallet, { Icon: typeof Zap; iconBg: string; iconColor: string; border: string; bg: string }> = {
  onlyup: { Icon: Zap, iconBg: "bg-lp-orange/15", iconColor: "text-lp-orange", border: "border-lp-orange", bg: "bg-lp-orange/5" },
  ggpix: { Icon: Gem, iconBg: "bg-sky-500/15", iconColor: "text-sky-500", border: "border-sky-500", bg: "bg-sky-500/5" },
  asaas: { Icon: Landmark, iconBg: "bg-emerald-500/15", iconColor: "text-emerald-500", border: "border-emerald-500", bg: "bg-emerald-500/5" },
};

function WalletCard({
  walletId,
  label,
  minReais,
  selected,
  onClick,
}: {
  walletId: Wallet;
  label: string;
  minReais: number;
  selected: boolean;
  onClick: () => void;
}) {
  const theme = WALLET_THEME[walletId];
  const Icon = theme.Icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-1 items-center gap-3 rounded-2xl border-2 p-4 text-left transition-all",
        selected
          ? `${theme.border} ${theme.bg}`
          : "border-border bg-card hover:border-muted-foreground/40",
      )}
    >
      <span
        className={cn(
          "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xl",
          theme.iconBg,
          theme.iconColor,
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <p className="text-sm font-semibold text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">
          mín. {formatBRL(minReais)}
        </p>
      </div>
    </button>
  );
}

interface FeePreview {
  payerPaysReais: number;
  feeReais: number;
  netCreditReais: number;
}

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
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, width: 220, height: 220 }}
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

/**
 * Painel lateral (desktop only) com prévia do que será gerado + contexto sobre as
 * carteiras. Puramente apresentacional/derivado do estado já existente no form —
 * não dispara nenhuma chamada própria nem duplica a validação de `gerar()`.
 */
function ResumoCobranca({
  wallet,
  numericValor,
  feeMode,
  feeLoading,
  feeError,
  feePreview,
  onRetryFee,
}: {
  wallet: Wallet;
  numericValor: number;
  feeMode: "absorb" | "pass";
  feeLoading: boolean;
  feeError: boolean;
  feePreview: FeePreview | null;
  onRetryFee: () => void;
}) {
  const minReais = WALLET_MIN_REAIS[wallet];
  const hasValor = numericValor >= minReais;

  return (
    <div className="hidden gap-4 lg:sticky lg:top-6 lg:flex lg:flex-col">
      {feeLoading ? (
        <div className="space-y-3 rounded-3xl border border-border bg-card p-5">
          <SkeletonBlock variant="line" width="45%" height="0.75rem" />
          <SkeletonBlock variant="line" width="75%" height="1.75rem" />
          <SkeletonBlock variant="line" width="60%" height="0.75rem" />
        </div>
      ) : feeError ? (
        <div className="rounded-3xl border border-border bg-card p-5 text-center">
          <p className="text-sm text-muted-foreground">Não foi possível calcular a prévia das taxas agora.</p>
          <button
            type="button"
            onClick={onRetryFee}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-lp-orange hover:underline"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Tentar novamente
          </button>
        </div>
      ) : hasValor && feePreview ? (
        <StatCard
          label="Você vai receber"
          value={formatBRL(feePreview.netCreditReais)}
          sub={feeMode === "pass" ? "Taxas repassadas ao pagador" : "Taxas descontadas do valor"}
          icon={WalletIcon}
        />
      ) : (
        <EmptyState
          title="Prévia da cobrança"
          description={`Digite um valor a partir de ${formatBRL(minReais)} para ver quanto você vai receber.`}
        />
      )}

      <div className="rounded-3xl border border-border bg-card p-5">
        <p className="mb-3 text-sm font-semibold text-foreground">Sobre as carteiras</p>
        <div className="space-y-3 text-xs text-muted-foreground">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-lp-orange/15 text-lp-orange">
              <Zap className="h-3.5 w-3.5" />
            </span>
            <p>
              <span className="font-semibold text-foreground">{WALLET_LABEL.onlyup}</span> — pagador pode ficar
              anônimo (nome e CPF/CNPJ opcionais).
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-sky-500/15 text-sky-500">
              <Gem className="h-3.5 w-3.5" />
            </span>
            <p>
              <span className="font-semibold text-foreground">{WALLET_LABEL.ggpix}</span> — exige identificação do
              pagador (nome e CPF/CNPJ).
            </p>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-emerald-500/15 text-emerald-500">
              <Landmark className="h-3.5 w-3.5" />
            </span>
            <p>
              <span className="font-semibold text-foreground">{WALLET_LABEL.asaas}</span> — carteira principal;
              identificação do pagador conforme Cliente Fixo configurado.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Receber() {
  const [step, setStep] = useState<"form" | "charge">("form");
  const [wallet, setWallet] = useState<Wallet>('asaas');
  const [feeMode, setFeeMode] = useState<'absorb' | 'pass'>('absorb');
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [payerNome, setPayerNome] = useState("");
  const [payerDoc, setPayerDoc] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerPhone, setPayerPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const [qrCode, setQrCode] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [feePreview, setFeePreview] = useState<FeePreview | null>(null);
  const [feeLoading, setFeeLoading] = useState(false);
  const [feeError, setFeeError] = useState(false);
  const [feeRetryNonce, setFeeRetryNonce] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: activeWalletsData, isLoading: walletsLoading } = useQuery({
    queryKey: ['active-wallets'],
    queryFn: () => getActiveWalletsFn(),
  });
  const activeWallets = activeWalletsData ?? [];
  const walletMeta = activeWallets.find((w) => w.id === wallet);
  // Asaas com Cliente Fixo desligado exige dados do pagador. Enquanto a lista de
  // carteiras ativas ainda não chegou (walletMeta undefined), tratamos como "não exige"
  // — os campos aparecem assim que a fn confirmar clienteFixo === false.
  const asaasRequiresPayer = wallet === 'asaas' && walletMeta?.clienteFixo === false;

  // Se a carteira selecionada sumiu da lista de ativas (admin desligou no meio do
  // fluxo), reseta pra primeira ativa.
  useEffect(() => {
    if (walletsLoading) return;
    if (activeWallets.length === 0) return;
    if (!activeWallets.some((w) => w.id === wallet)) {
      setWallet(activeWallets[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletsLoading, activeWallets, wallet]);

  const numericValor = Number(valor.replace(/\D/g, "")) / 100;

  const handleValorChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(
      digits
        ? formatBRL(Number(digits) / 100)
            .replace("R$", "")
            .trim()
        : "",
    );
  };

  // Fee preview with debounce
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!numericValor || numericValor < WALLET_MIN_REAIS[wallet]) {
      setFeePreview(null);
      setFeeError(false);
      return;
    }
    setFeeLoading(true);
    setFeeError(false);
    debounceRef.current = setTimeout(async () => {
      try {
        const result = await calcularTaxaFn({
          data: { valorReais: numericValor, wallet, feeMode },
        });
        setFeePreview(result);
        setFeeError(false);
      } catch {
        setFeePreview(null);
        setFeeError(true);
      } finally {
        setFeeLoading(false);
      }
    }, 500);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [numericValor, wallet, feeMode, feeRetryNonce]);

  const gerar = async () => {
    const minReais = WALLET_MIN_REAIS[wallet];
    if (numericValor < minReais) {
      setError(`Valor mínimo é ${formatBRL(minReais)}.`);
      return;
    }
    // OnlyUp aceita cobrança sem identificar o pagador; GGPix exige (repassa pro
    // provedor); Asaas exige só quando o Cliente Fixo está desligado. Nome/CPF
    // continuam opcionais pra quem quiser preencher mesmo na onlyup.
    const requerPagador = wallet === "ggpix" || asaasRequiresPayer;
    if (requerPagador && !payerNome.trim()) {
      setError("Informe o nome do pagador.");
      return;
    }
    const docDigits = payerDoc.replace(/\D/g, "");
    if (requerPagador && docDigits.length !== 11 && docDigits.length !== 14) {
      setError("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.");
      return;
    }
    if (docDigits && docDigits.length !== 11 && docDigits.length !== 14) {
      setError("CPF deve ter 11 dígitos ou CNPJ 14 dígitos.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const cobranca = await criarCobrancaFn({
        data: {
          valorReais: numericValor,
          descricao: descricao || undefined,
          payerName: payerNome.trim(),
          payerDocument: docDigits,
          wallet,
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
      setQrCode(cobranca.qrCode ?? "");
      setStep("charge");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível gerar a cobrança. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!qrCode) {
      setQrImage("");
      return;
    }
    let cancelled = false;
    generateQrWithLogoDataUrl(qrCode, { margin: 1, width: 220 })
      .then((url) => {
        if (!cancelled) setQrImage(url);
      })
      .catch(() => {
        if (!cancelled) setQrImage("");
      });
    return () => {
      cancelled = true;
    };
  }, [qrCode]);

  if (step === "charge") {
    return (
      <div className="mx-auto max-w-md space-y-5">
        <div className="rounded-3xl border border-border bg-card p-6 text-center">
          {paid ? (
            <div className="space-y-3 py-6">
              <CheckCircle2 className="mx-auto h-14 w-14 text-success" />
              <h2 className="text-xl font-bold text-foreground">Pagamento recebido!</h2>
              <p className="text-sm text-muted-foreground">
                Você recebeu{" "}
                <span className="font-semibold text-foreground">{formatBRL(numericValor)}</span>.
              </p>
              <Link
                to="/app"
                className="mt-2 inline-flex h-11 items-center justify-center rounded-xl bg-gradient-brand px-6 text-sm font-semibold text-primary-foreground"
              >
                Voltar ao início
              </Link>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Valor a receber</p>
              <p className="text-3xl font-bold tabular-nums text-foreground">
                {formatBRL(numericValor)}
              </p>
              {descricao && <p className="mt-1 text-sm text-muted-foreground">{descricao}</p>}
              <div className="mt-5 flex justify-center">
                {qrImage ? (
                  <div className="rounded-2xl border border-border bg-white p-4">
                    <img src={qrImage} alt="QR Code PIX" width={220} height={220} />
                  </div>
                ) : (
                  <PseudoQR seed={qrCode || "laranajapay"} />
                )}
              </div>
              <div className="mt-5 text-left">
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
              <div className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-warning/15 py-2.5 text-sm font-medium text-warning-foreground">
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Aguardando
                pagamento
              </div>
              <button
                onClick={() => setPaid(true)}
                className="mt-3 text-xs font-medium text-lp-orange hover:underline"
              >
                (Simular pagamento recebido)
              </button>
            </>
          )}
        </div>
        {!paid && (
          <button
            onClick={() => setStep("form")}
            className="mx-auto block text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Cancelar cobrança
          </button>
        )}
      </div>
    );
  }

  if (walletsLoading) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader
          title="Receber via PIX"
          subtitle="Gere uma cobrança e receba pagamentos instantaneamente."
        />
        <div className="mt-6 space-y-3 rounded-3xl border border-border bg-card p-6">
          <SkeletonBlock variant="line" width="40%" height="1rem" />
          <SkeletonBlock variant="line" width="100%" height="3.5rem" />
          <SkeletonBlock variant="line" width="70%" height="1rem" />
        </div>
      </div>
    );
  }

  if (activeWallets.length === 0) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader
          title="Receber via PIX"
          subtitle="Gere uma cobrança e receba pagamentos instantaneamente."
        />
        <div className="mt-6">
          <EmptyState
            title="Recebimentos temporariamente indisponíveis."
            description="Nenhuma carteira de recebimento está ativa no momento. Tente novamente em instantes."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Receber via PIX"
        subtitle="Gere uma cobrança e receba pagamentos instantaneamente."
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="mx-auto w-full max-w-md rounded-3xl border border-border bg-card p-6 lg:mx-0 lg:max-w-none">
          <div className="mb-5 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-success/15 text-success">
              <QrCode className="h-5 w-5" />
            </span>
            <h2 className="text-lg font-semibold text-foreground">Detalhes da cobrança</h2>
          </div>

          {/* Wallet selector */}
          <p className="mb-2 text-sm font-medium text-foreground">Carteira de recebimento</p>
          <div className="mb-5 flex flex-wrap gap-3">
            {activeWallets.map((w) => (
              <WalletCard
                key={w.id}
                walletId={w.id}
                label={w.label}
                minReais={w.minCents / 100}
                selected={wallet === w.id}
                onClick={() => setWallet(w.id)}
              />
            ))}
          </div>

          <label className="mb-1.5 block text-sm font-medium text-foreground">Valor</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">
              R$
            </span>
            <input
              inputMode="numeric"
              value={valor}
              onChange={(e) => handleValorChange(e.target.value)}
              placeholder="0,00"
              className="h-14 w-full rounded-xl border border-border bg-background pl-12 pr-4 text-2xl font-bold tabular-nums text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
            />
          </div>
          {!error && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              Valor mínimo: {formatBRL(WALLET_MIN_REAIS[wallet])}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-1.5 text-sm text-destructive">
              {error}
            </p>
          )}

          {/* Fee mode toggle */}
          <div className="mt-4 flex items-center justify-between rounded-xl border border-border bg-muted/30 px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">Repassar taxas ao pagador</p>
              <p className="text-xs text-muted-foreground">
                {feeMode === 'pass'
                  ? 'Você recebe o valor digitado; pagador paga as taxas.'
                  : 'Pagador paga o valor digitado; taxas descontadas do que você recebe.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={feeMode === 'pass'}
              onClick={() => setFeeMode(feeMode === 'pass' ? 'absorb' : 'pass')}
              className={cn(
                "relative ml-4 h-6 w-11 shrink-0 rounded-full transition-colors",
                feeMode === 'pass' ? 'bg-lp-orange' : 'bg-muted',
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all",
                  feeMode === 'pass' ? 'left-[calc(100%-1.375rem)]' : 'left-0.5',
                )}
              />
            </button>
          </div>

          {/* Fee preview */}
          {numericValor >= WALLET_MIN_REAIS[wallet] && (feePreview || feeLoading || feeError) && (
            <div className="mt-3 rounded-xl border border-border bg-muted/20 px-4 py-3 text-sm">
              {feeLoading ? (
                <div className="space-y-1.5">
                  <SkeletonBlock variant="line" width="55%" height="0.8rem" />
                  <SkeletonBlock variant="line" width="70%" height="0.8rem" />
                  <SkeletonBlock variant="line" width="45%" height="0.8rem" />
                </div>
              ) : feeError ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Não foi possível calcular as taxas.</span>
                  <button
                    type="button"
                    onClick={() => setFeeRetryNonce((n) => n + 1)}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-lp-orange hover:underline"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Tentar novamente
                  </button>
                </div>
              ) : feePreview ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Pagador paga</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatBRL(feePreview.payerPaysReais)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Taxa da plataforma</span>
                    <span className="tabular-nums text-muted-foreground">
                      − {formatBRL(feePreview.feeReais)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-border pt-1.5">
                    <span className="font-medium text-foreground">Você recebe</span>
                    <span className="font-bold tabular-nums text-success">
                      {formatBRL(feePreview.netCreditReais)}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Dados do pagador — ocultos apenas quando Asaas está com Cliente Fixo ligado
              (spec §7.5): nesse caso a cobrança usa o próprio usuário como cliente e não
              há nada a coletar aqui. */}
          {!(wallet === "asaas" && walletMeta?.clienteFixo === true) && (
            <>
              <label className="mb-1.5 mt-4 block text-sm font-medium text-foreground">
                Nome do pagador
                {wallet === "onlyup" && <span className="font-normal text-muted-foreground"> (opcional)</span>}
              </label>
              <input
                value={payerNome}
                onChange={(e) => setPayerNome(e.target.value)}
                placeholder="Ex.: João Silva"
                className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
              />

              <label className="mb-1.5 mt-4 block text-sm font-medium text-foreground">
                CPF/CNPJ do pagador
                {wallet === "onlyup" && <span className="font-normal text-muted-foreground"> (opcional)</span>}
              </label>
              <input
                inputMode="numeric"
                value={payerDoc}
                onChange={(e) => setPayerDoc(e.target.value)}
                placeholder="Ex.: 000.000.000-00"
                className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
              />

              {asaasRequiresPayer && (
                <>
                  <label className="mb-1.5 mt-4 block text-sm font-medium text-foreground">
                    Email do pagador
                    <span className="font-normal text-muted-foreground"> (opcional)</span>
                  </label>
                  <input
                    type="email"
                    value={payerEmail}
                    onChange={(e) => setPayerEmail(e.target.value)}
                    placeholder="Ex.: pagador@email.com"
                    className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                  />

                  <label className="mb-1.5 mt-4 block text-sm font-medium text-foreground">
                    Telefone do pagador
                    <span className="font-normal text-muted-foreground"> (opcional)</span>
                  </label>
                  <input
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    placeholder="Ex.: (11) 91234-5678"
                    className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
                  />
                </>
              )}
            </>
          )}

          <label className="mb-1.5 mt-4 block text-sm font-medium text-foreground">Descrição</label>
          <input
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Ex.: Pedido #123"
            className="h-11 w-full rounded-xl border border-border bg-background px-4 text-sm text-foreground outline-none focus:border-lp-orange-light focus:ring-2 focus:ring-lp-orange-light/40"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Opcional — ajuda você a identificar esse recebimento depois.
          </p>

          <button
            onClick={gerar}
            disabled={loading}
            className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:opacity-70"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Gerar cobrança"}
          </button>
        </div>

        <ResumoCobranca
          wallet={wallet}
          numericValor={numericValor}
          feeMode={feeMode}
          feeLoading={feeLoading}
          feeError={feeError}
          feePreview={feePreview}
          onRetryFee={() => setFeeRetryNonce((n) => n + 1)}
        />
      </div>
    </div>
  );
}
