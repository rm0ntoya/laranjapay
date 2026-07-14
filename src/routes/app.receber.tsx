import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Zap, Gem, Copy, Check, Percent, QrCode, Loader2, X, RefreshCw } from "lucide-react";
import { generateQrWithLogoDataUrl } from "@/lib/qrcode-with-logo";
import { formatBRL } from "@/lib/mock-data";
import { cn } from "@/lib/utils";
import { criarCobrancaFn, calcularTaxaFn, getCobrancaStatusFn } from "@/lib/api/cobranca.functions";
import { GlassCard } from "@/components/ui-pro/glass/GlassCard";
import { SectionLabel } from "@/components/ui-pro/glass/SectionLabel";
import { Banner } from "@/components/ui-pro/glass/Banner";

export const Route = createFileRoute("/app/receber")({
  head: () => ({ meta: [{ title: "Receber via PIX — LaranjaPay" }] }),
  component: Receber,
});

type Wallet = "onlyup" | "ggpix";

/** Nomes de exibição — nunca expomos o provedor real ao usuário. */
const WALLET_LABEL: Record<Wallet, string> = {
  onlyup: "PIX Principal",
  ggpix: "PIX Plus",
};

/** Espelho da validação server-side (o gate REAL é `criarCobrancaFn`). */
const WALLET_MIN_REAIS: Record<Wallet, number> = {
  onlyup: 5.0,
  ggpix: 5.0,
};

const CHIPS = [50, 100, 200, 500];

interface FeePreview {
  payerPaysReais: number;
  feeReais: number;
  netCreditReais: number;
}

/** Fallback puramente visual enquanto o QR real (com logo) não é rasterizado. */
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
    <div className="rounded-2xl bg-white p-3">
      <div
        className="grid gap-px"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, width: 176, height: 176 }}
      >
        {cells.map((on, i) => {
          const r = Math.floor(i / size);
          const c = i % size;
          const finder = isFinder(r, c);
          return (
            <div
              key={i}
              className={cn("h-full w-full", finder ? "bg-[#1a1a1a]" : on ? "bg-[#2b2b2b]" : "bg-transparent")}
            />
          );
        })}
      </div>
    </div>
  );
}

/** idle = montando a cobrança; pending = QR gerado, aguardando webhook real; paid = confirmado. */
type ChargeStatus = "idle" | "pending" | "paid";

function Receber() {
  const [wallet, setWallet] = useState<Wallet>("onlyup");
  const [feeMode, setFeeMode] = useState<"absorb" | "pass">("absorb");
  const [valor, setValor] = useState("");
  const [descricao, setDescricao] = useState("");
  const [payerNome, setPayerNome] = useState("");
  const [payerDoc, setPayerDoc] = useState("");

  const [status, setStatus] = useState<ChargeStatus>("idle");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const [cobrancaId, setCobrancaId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [qrImage, setQrImage] = useState("");

  const [feePreview, setFeePreview] = useState<FeePreview | null>(null);
  const [feeLoading, setFeeLoading] = useState(false);
  const [feeError, setFeeError] = useState(false);
  const [feeRetryNonce, setFeeRetryNonce] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const numericValor = Number(valor.replace(/\D/g, "")) / 100;
  const minReais = WALLET_MIN_REAIS[wallet];
  const hasValor = numericValor >= minReais;

  /** Volta ao builder e descarta qualquer cobrança/polling em andamento. */
  const invalidar = () => {
    setStatus("idle");
    setModalOpen(false);
    setCobrancaId("");
    setQrCode("");
    setQrImage("");
    setError("");
  };

  const handleValorChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 9);
    setValor(digits ? formatBRL(Number(digits) / 100).replace("R$", "").trim() : "");
    if (status !== "idle") invalidar();
  };

  // Prévia de taxa REAL (calcularTaxaFn) com debounce — nunca calculada no cliente.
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
        const result = await calcularTaxaFn({ data: { valorReais: numericValor, wallet, feeMode } });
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
    if (numericValor < minReais) {
      setError(`Valor mínimo é ${formatBRL(minReais)}.`);
      return;
    }
    // OnlyUp aceita cobrança sem identificar o pagador; GGPix exige (repassa ao provedor).
    const requerPagador = wallet === "ggpix";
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
          feeMode,
        },
      });
      setCobrancaId(cobranca.id);
      setQrCode(cobranca.qrCode ?? "");
      setStatus("pending");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível gerar a cobrança. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  // Rasteriza o QR real (copia-e-cola do provedor) com a logo.
  useEffect(() => {
    if (!qrCode) {
      setQrImage("");
      return;
    }
    let cancelled = false;
    generateQrWithLogoDataUrl(qrCode, { margin: 1, width: 200 })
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

  // POLLING de status REAL — a confirmação NUNCA é assumida no cliente. Só quando
  // getCobrancaStatusFn devolve 'paid' (crédito já processado no ledger via webhook)
  // é que mostramos "aprovado".
  useEffect(() => {
    if (status !== "pending" || !cobrancaId) return;
    let cancelled = false;
    const check = async () => {
      try {
        const res = await getCobrancaStatusFn({ data: { id: cobrancaId } });
        if (!cancelled && res.status === "paid") {
          setStatus("paid");
          setModalOpen(true);
        }
      } catch {
        /* rede instável: mantém aguardando e tenta de novo no próximo tick */
      }
    };
    check();
    const timer = setInterval(check, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [status, cobrancaId]);

  const handleCopy = () => {
    if (!qrCode) return;
    navigator.clipboard?.writeText(qrCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const requerPagador = wallet === "ggpix";
  const podeGerar = hasValor && !loading;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <SectionLabel>Receber via PIX</SectionLabel>
          <h2 className="mt-1.5 text-3xl font-medium tracking-tight text-balance text-white">Cobrar um cliente</h2>
        </div>
        <div className="rounded-xl border border-white/[0.08] bg-black/30 px-4 py-2.5">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-white/40">
            <Percent className="h-3 w-3" /> Sem letra miúda
          </p>
          <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-white">2% é 2%, sempre</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px] lg:items-start">
        {/* Builder */}
        <GlassCard className="space-y-5 sm:p-7">
          <div className="inline-flex rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
            {(["onlyup", "ggpix"] as Wallet[]).map((w) => (
              <button
                key={w}
                onClick={() => {
                  setWallet(w);
                  if (status !== "idle") invalidar();
                }}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-4 py-2 text-[13px] font-medium transition-colors",
                  wallet === w ? "bg-[#ff6a00] text-white" : "text-white/55 hover:text-white",
                )}
              >
                {w === "onlyup" ? <Zap className="h-3.5 w-3.5" /> : <Gem className="h-3.5 w-3.5" />}
                {WALLET_LABEL[w]}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-2 block font-mono text-[11px] uppercase tracking-[0.14em] text-white/40">
              Quanto você quer cobrar?
            </label>
            <div className="relative">
              <span className="absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-semibold text-white/30">R$</span>
              <input
                inputMode="numeric"
                value={valor}
                onChange={(e) => handleValorChange(e.target.value)}
                placeholder="0,00"
                className="h-20 w-full rounded-2xl border border-white/[0.08] bg-white/[0.03] pl-16 pr-5 text-5xl font-semibold tabular-nums tracking-tight text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {CHIPS.map((v) => (
                <button
                  key={v}
                  onClick={() => handleValorChange(String(v * 100))}
                  className="rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 font-mono text-[12px] tabular-nums text-white/60 transition-colors hover:border-white/20 hover:text-white"
                >
                  +{formatBRL(v)}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs tabular-nums text-white/40">Valor mínimo: {formatBRL(minReais)}</p>
            {error && (
              <p role="alert" className="mt-2 text-sm text-red-400">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
            <div className="pr-4">
              <p className="text-sm font-medium text-white/80">Repassar taxas ao pagador</p>
              <p className="mt-0.5 text-[12px] text-white/45">
                {feeMode === "pass" ? "Você recebe o valor cheio." : "Taxa descontada do que você recebe."}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={feeMode === "pass"}
              onClick={() => {
                setFeeMode(feeMode === "pass" ? "absorb" : "pass");
                if (status !== "idle") invalidar();
              }}
              className={cn(
                "relative h-6 w-11 shrink-0 rounded-full transition-colors",
                feeMode === "pass" ? "bg-[#ff6a00]" : "bg-white/[0.12]",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all",
                  feeMode === "pass" ? "left-[calc(100%-1.375rem)]" : "left-0.5",
                )}
              />
            </button>
          </div>

          {/* Dados do pagador — obrigatórios na PIX Plus (o servidor exige e revalida). */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-white/80">
                Nome do pagador
                {!requerPagador && <span className="font-normal text-white/40"> (opcional)</span>}
              </label>
              <input
                value={payerNome}
                onChange={(e) => setPayerNome(e.target.value)}
                placeholder="Ex.: João Silva"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-white/80">
                CPF/CNPJ do pagador
                {!requerPagador && <span className="font-normal text-white/40"> (opcional)</span>}
              </label>
              <input
                inputMode="numeric"
                value={payerDoc}
                onChange={(e) => setPayerDoc(e.target.value)}
                placeholder="Ex.: 000.000.000-00"
                className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-white/80">Descrição (opcional)</label>
            <input
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex.: Pedido #123"
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-sm text-white outline-none transition-colors focus:border-[#ff6a00]/50"
            />
          </div>
        </GlassCard>

        {/* Resumo / QR */}
        <div className="lg:sticky lg:top-6">
          <GlassCard className="text-center">
            {status === "paid" ? (
              <div className="space-y-2.5 py-8">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-400">
                  <Check className="h-7 w-7" />
                </span>
                <p className="text-lg font-semibold text-white">Pagamento recebido</p>
                <p className="text-sm tabular-nums text-white/55">
                  {formatBRL(numericValor)} caiu na {WALLET_LABEL[wallet]}
                </p>
              </div>
            ) : status === "pending" ? (
              <>
                <SectionLabel>Aguardando pagamento</SectionLabel>
                <p className="mt-1.5 text-3xl font-semibold tabular-nums text-white">{formatBRL(numericValor)}</p>
                {descricao && <p className="mt-1 truncate text-[13px] text-white/50">{descricao}</p>}

                <div className="mt-5 flex justify-center">
                  {qrImage ? (
                    <div className="rounded-2xl bg-white p-3">
                      <img src={qrImage} alt="QR Code PIX" width={176} height={176} />
                    </div>
                  ) : (
                    <PseudoQR seed={qrCode || "laranjapay"} />
                  )}
                </div>

                <div className="mt-4">
                  <button
                    onClick={handleCopy}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.03] text-[13px] font-medium text-white/80 transition-colors hover:border-white/20 hover:text-white"
                  >
                    {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Copiado!" : "Copiar código PIX"}
                  </button>
                </div>

                <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#ffb566]/[0.1] py-2.5 text-[13px] font-medium text-[#ffb566]">
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> Aguardando confirmação
                </div>

                <button
                  onClick={invalidar}
                  className="mt-3 block w-full text-xs font-medium text-white/40 hover:text-white/70"
                >
                  Cancelar cobrança
                </button>
              </>
            ) : (
              <>
                <SectionLabel>Prévia da cobrança</SectionLabel>
                <p className="mt-1.5 text-3xl font-semibold tabular-nums text-white">
                  {hasValor ? formatBRL(numericValor) : "—"}
                </p>
                {descricao && hasValor && <p className="mt-1 truncate text-[13px] text-white/50">{descricao}</p>}

                <div className="mt-5 grid h-[176px] place-items-center rounded-2xl border border-dashed border-white/[0.12] bg-white/[0.02]">
                  <div className="text-white/25">
                    <QrCode className="mx-auto h-9 w-9" />
                    <p className="mt-2 text-[12px]">O QR é gerado ao confirmar</p>
                  </div>
                </div>

                {hasValor && feeLoading && (
                  <div className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-left text-[13px] text-white/45">
                    Calculando taxas…
                  </div>
                )}
                {hasValor && feeError && !feeLoading && (
                  <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-left text-[13px]">
                    <span className="text-white/45">Não foi possível calcular as taxas.</span>
                    <button
                      type="button"
                      onClick={() => setFeeRetryNonce((n) => n + 1)}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#ff8a3d] hover:underline"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Tentar
                    </button>
                  </div>
                )}
                {hasValor && feePreview && !feeLoading && !feeError && (
                  <div className="mt-4 space-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-left text-[13px]">
                    <div className="flex items-center justify-between">
                      <span className="text-white/45">Pagador paga</span>
                      <span className="tabular-nums text-white/60">{formatBRL(feePreview.payerPaysReais)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-white/45">Taxa da plataforma</span>
                      <span className="tabular-nums text-white/60">− {formatBRL(feePreview.feeReais)}</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-white/[0.06] pt-1.5">
                      <span className="font-medium text-white/70">Você recebe</span>
                      <span className="font-semibold tabular-nums text-emerald-400">
                        {formatBRL(feePreview.netCreditReais)}
                      </span>
                    </div>
                  </div>
                )}

                <button
                  onClick={gerar}
                  disabled={!podeGerar}
                  className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground transition-transform hover:scale-[1.01] disabled:opacity-40 disabled:hover:scale-100"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Gerar cobrança"}
                </button>
              </>
            )}
          </GlassCard>
        </div>
      </div>

      {/* Banner */}
      <Banner
        src="/images/receber-banner.png"
        alt="Pintura de um rosto parcialmente coberto pelo braço, olhar atento, em tons de laranja"
      >
        <SectionLabel className="text-[#ff8a3d]">Sem letra miúda</SectionLabel>
        <h3 className="text-xl font-medium tracking-tight text-white sm:text-2xl">2% é 2%, sempre</h3>
        <p className="max-w-sm text-[13.5px] leading-relaxed text-white/60">
          Nada de taxa escalonada ou surpresa no extrato — a mesma porcentagem em qualquer valor que você cobrar.
        </p>
      </Banner>

      {/* Confirmação — disparada SOMENTE pelo polling real de getCobrancaStatusFn. */}
      <AnimatePresence>
        {modalOpen && status === "paid" && (
          <motion.div
            className="fixed inset-0 z-[70] grid place-items-center bg-black/70 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setModalOpen(false)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              className="relative mx-4 w-full max-w-sm overflow-hidden rounded-3xl border border-white/[0.1] bg-[#0a0705] p-8 text-center shadow-[0_40px_120px_-30px_rgba(0,0,0,0.8)]"
              initial={{ opacity: 0, scale: 0.85, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 10 }}
              transition={{ type: "spring", stiffness: 300, damping: 24 }}
            >
              <button
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>

              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-emerald-500/[0.08] via-transparent to-transparent" />

              <motion.span
                className="relative mx-auto grid h-20 w-20 place-items-center rounded-full bg-emerald-500/15 text-emerald-400"
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.1 }}
              >
                <motion.span
                  className="absolute inset-0 rounded-full border border-emerald-400/30"
                  initial={{ scale: 1, opacity: 0.6 }}
                  animate={{ scale: 1.6, opacity: 0 }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: "easeOut" }}
                />
                <Check className="h-10 w-10" strokeWidth={2.5} />
              </motion.span>

              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2, duration: 0.4 }}
                className="relative mt-5 font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-400/80"
              >
                Pagamento confirmado
              </motion.p>
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.28, duration: 0.4 }}
                className="relative mt-1.5 text-4xl font-semibold tabular-nums tracking-tight text-white"
              >
                {formatBRL(numericValor)}
              </motion.p>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.36, duration: 0.4 }}
                className="relative mt-1.5 text-sm text-white/50"
              >
                Creditado na {WALLET_LABEL[wallet]}
                {descricao && ` · ${descricao}`}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.44, duration: 0.4 }}
                className="relative mt-6 flex flex-col gap-2"
              >
                <Link
                  to="/app"
                  className="flex h-11 w-full items-center justify-center rounded-xl bg-gradient-brand text-sm font-semibold text-primary-foreground"
                >
                  Voltar ao início
                </Link>
                <button
                  onClick={() => {
                    setModalOpen(false);
                    invalidar();
                    setValor("");
                    setDescricao("");
                    setPayerNome("");
                    setPayerDoc("");
                  }}
                  className="h-11 w-full rounded-xl text-sm font-medium text-white/50 transition-colors hover:text-white"
                >
                  Nova cobrança
                </button>
              </motion.div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
