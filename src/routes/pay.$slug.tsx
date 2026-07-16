import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { generateQrWithLogoDataUrl } from "@/lib/qrcode-with-logo";
import { Loader2, Copy, Check, CheckCircle2, ShieldCheck, QrCode, Store, Lock, Unlock, Eye, CreditCard, ChevronDown, Construction, FileText, Zap, Wallet, ShoppingCart, Star } from "lucide-react";
import { getCheckoutFn, criarCheckoutCobrancaFn, getCheckoutStatusFn, criarCheckoutCartaoFn, previewCardInstallmentsFn } from "@/lib/api/payment-link.functions";
import { subscribeLinkFn } from "@/lib/api/link-subscriber.functions";
import { isValidCPF } from "@/domain/cpf";
import { luhnOk, formatCardNumber, formatExpiry, isExpiryValid } from "@/domain/card";
import type { CheckoutView } from "@/services/payment-link";

export const Route = createFileRoute("/pay/$slug")({
  head: () => ({ meta: [{ title: "Pagamento — LaranjaPay" }] }),
  component: CheckoutPage,
});

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);
const ACCENT = "#FF6B35";
const FONT = "'Plus Jakarta Sans', sans-serif";

function LaranjaPayLogo({ size = 22, textSize = 13 }: { size?: number; textSize?: number }) {
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
        <rect width="28" height="28" rx="7" fill={ACCENT} />
        <path d="M16 3L8 15h6L10 25l12-12h-6z" fill="white" />
      </svg>
      <span style={{ fontWeight: 700, fontSize: textSize, fontFamily: FONT }}>
        Laranja<span style={{ color: ACCENT }}>Pay</span>
      </span>
    </div>
  );
}

function LockIcon() {
  return (
    <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor">
      <rect x="1.5" y="5" width="7" height="7" rx="1.5" />
      <path d="M3.5 5V3.5a1.5 1.5 0 013 0V5" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** Selo de confiança perto do botão de pagar — mesmo texto nos 5 templates. */
function SecuritySeal({ color }: { color: string }) {
  return (
    <p style={{
      display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
      fontSize: 12, color, opacity: 0.7, marginTop: 10, fontFamily: FONT,
    }}>
      <Lock style={{ width: 12, height: 12 }} /> Pagamento 100% seguro
    </p>
  );
}

/**
 * Seletor de plano compartilhado pelos templates default/Formal/Completo/Simples.
 * Some quando há só 1 plano (link de preço único) — nesse caso o `selectedPlanId`
 * já foi inicializado com o único id e a mutation manda o `planId` de qualquer forma.
 */
function PlanSelector({ planos, selectedId, onSelect, accent, variant = "dark" }: {
  planos: CheckoutView["planos"];
  selectedId: string | null;
  onSelect: (id: string) => void;
  accent: string;
  /** `CheckoutPage` (default template) usa fundo claro (#FAFAF8) — precisa de cartões
   *  claros com borda em vez do escuro `#141414`/texto branco usado pelos outros
   *  4 templates (Formal/Simples/Completo/Creator são todos dark-themed). */
  variant?: "dark" | "light";
}) {
  if (planos.length <= 1) return null;
  const isLight = variant === "light";
  return (
    <div style={{ display: "grid", gap: 10, marginBottom: 18 }}>
      <style>{`
        .plan-opt { transition-property: box-shadow, border-color, transform; transition-duration: 150ms; transition-timing-function: ease-out; }
        .plan-opt:hover { box-shadow: 0 4px 14px -6px rgba(0,0,0,0.18); }
        .plan-opt:active { transform: scale(0.98); }
      `}</style>
      {planos.map((p) => (
        <button
          key={p.id}
          type="button"
          className="plan-opt"
          onClick={() => onSelect(p.id)}
          style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            padding: "13px 16px", borderRadius: 10, textAlign: "left", cursor: "pointer",
            border: `1.5px solid ${selectedId === p.id ? accent : isLight ? "rgba(13,13,13,0.1)" : "rgba(255,255,255,.08)"}`,
            background: selectedId === p.id ? `${accent}12` : isLight ? "#fff" : "#141414",
            boxShadow: selectedId === p.id
              ? `0 0 0 1px ${accent}33`
              : isLight
                ? "0px 0px 0px 1px rgba(0,0,0,0.05), 0px 1px 2px -1px rgba(0,0,0,0.06), 0px 2px 4px 0px rgba(0,0,0,0.04)"
                : "0 0 0 1px rgba(255,255,255,0.05)",
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: isLight ? "#0D0D0D" : "#fff" }}>{p.name ?? "Padrão"}</span>
          <span style={{ fontSize: 14, fontWeight: 700, color: accent, fontVariantNumeric: "tabular-nums" }}>
            {p.priceMode === "fixed" && p.amountCents
              ? new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(p.amountCents / 100)
              : "Você escolhe"}
          </span>
        </button>
      ))}
    </div>
  );
}

function EmBreveBtn() {
  return (
    <button disabled style={{ width: "100%", padding: "13px 0", background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.4)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: "not-allowed", fontFamily: FONT, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
      <Construction style={{ width: 16, height: 16 }} /> Em breve
    </button>
  );
}

/**
 * Form de checkout com cartão de crédito — compartilhado pelos 5 templates de /pay/$slug.
 * Cartão exige nome/e-mail/CPF do titular SEMPRE (independente do fieldMode do link — o
 * backend força isso em `criarCardCheckout`, holderInfo da Asaas exige), então este form
 * não reaproveita os campos nome/email/cpf dos outros métodos.
 *
 * Sucesso/recusa são tratados aqui dentro (não delega pro estado `paid`/`result` do
 * template pai) — resposta do cartão é síncrona, sem QR/polling.
 *
 * PCI: número e CVV nunca saem do estado local pro console/log; CVV é limpo em qualquer
 * falha (retry não deve reusar o CVV de uma tentativa anterior).
 */
function CardCheckoutForm({
  slug,
  planId,
  maxInstallments,
  amountCents,
  couponCode,
  inputStyle,
  labelStyle,
  accent = ACCENT,
}: {
  slug: string;
  /** Plano explícito escolhido pelo comprador (Task 10) — o servidor resolve o preço
   *  a partir dele (`resolveCheckoutPricing`), nunca de um valor solto do cliente. */
  planId: string;
  maxInstallments: number;
  /** Valor livre do comprador em centavos — só tem efeito se `planId` resolver pra um
   *  plano priceMode='open' (buyerAmountCents no servidor); planos 'fixed' o ignoram. */
  amountCents?: number;
  couponCode?: string;
  inputStyle: React.CSSProperties;
  labelStyle?: React.CSSProperties;
  accent?: string;
}) {
  const [number, setNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [holderName, setHolderName] = useState("");
  const [payerName, setPayerName] = useState("");
  const [payerCpf, setPayerCpf] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [cep, setCep] = useState("");
  const [addressNumber, setAddressNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [installments, setInstallments] = useState(1);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<{ status: "confirmed" | "pending"; installmentCount: number } | null>(null);

  const lbl: React.CSSProperties = labelStyle ?? { display: "block", fontSize: 11, fontWeight: 500, color: "rgba(255,255,255,.4)", marginBottom: 5 };
  const maxInst = Math.max(1, maxInstallments);
  const numberDigits = number.replace(/\D/g, "");

  const { data: parcelas } = useQuery({
    queryKey: ["card-installments", slug, planId, amountCents, couponCode],
    queryFn: () => previewCardInstallmentsFn({ data: { slug, planId, buyerAmountCents: amountCents, couponCode: couponCode || undefined } }),
    enabled: maxInst > 1,
  });

  const mutation = useMutation({
    mutationFn: () => criarCheckoutCartaoFn({ data: {
      slug,
      payerName: payerName.trim(),
      payerEmail: payerEmail.trim(),
      payerCpf: payerCpf.replace(/\D/g, ""),
      postalCode: cep.replace(/\D/g, ""),
      addressNumber: addressNumber.trim(),
      phone: phone.replace(/\D/g, ""),
      installmentCount: installments,
      planId,
      buyerAmountCents: amountCents,
      couponCode: couponCode || undefined,
      card: {
        holderName: holderName.trim(),
        number: numberDigits,
        expiryMonth: expiry.split("/")[0] ?? "",
        expiryYear: `20${expiry.split("/")[1] ?? ""}`,
        ccv: cvv,
      },
    } }),
    onSuccess: (r) => {
      if (r.ok) { setSuccess({ status: r.status, installmentCount: r.installmentCount }); return; }
      setError(`Pagamento recusado: ${r.refusedReason}`);
      setCvv("");
    },
    onError: (err) => {
      setError((err as { message?: string })?.message ?? "Não foi possível processar o pagamento.");
      setCvv("");
    },
  });

  if (success) {
    return (
      <div style={{ textAlign: "center", padding: "20px 0" }}>
        <CheckCircle2 style={{ width: 48, height: 48, color: "#22c55e", margin: "0 auto 12px" }} />
        <p style={{ fontSize: 17, fontWeight: 700, marginBottom: 4 }}>Pagamento aprovado! 🎉</p>
        <p style={{ fontSize: 13, color: "rgba(255,255,255,.4)" }}>
          {success.installmentCount > 1 ? `${success.installmentCount}× no cartão` : "À vista no cartão"}
          {success.status === "pending" ? " · confirmação em processamento" : ""}
        </p>
      </div>
    );
  }

  const expiryValid = isExpiryValid(expiry);
  const cvvValid = /^\d{3,4}$/.test(cvv);
  const numberValid = numberDigits.length >= 13 && luhnOk(numberDigits);
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail);
  const canSubmit =
    !!planId && numberValid && expiryValid && cvvValid && holderName.trim().length >= 2 &&
    payerName.trim().length >= 3 && emailValid && isValidCPF(payerCpf) &&
    cep.replace(/\D/g, "").length >= 8 && addressNumber.trim().length > 0 &&
    phone.replace(/\D/g, "").length >= 10;

  return (
    <div>
      <div style={{ marginBottom: 10 }}>
        <label style={lbl}>Número do Cartão</label>
        <input
          inputMode="numeric" autoComplete="cc-number"
          value={formatCardNumber(number)}
          onChange={(e) => setNumber(e.target.value.replace(/\D/g, "").slice(0, 19))}
          placeholder="0000 0000 0000 0000" style={inputStyle}
        />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
        <div>
          <label style={lbl}>Validade</label>
          <input autoComplete="cc-exp" value={expiry} onChange={(e) => setExpiry(formatExpiry(e.target.value))} placeholder="MM/AA" style={inputStyle} />
        </div>
        <div>
          <label style={lbl}>CVV</label>
          <input inputMode="numeric" autoComplete="cc-csc" value={cvv} onChange={(e) => setCvv(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="•••" style={inputStyle} />
        </div>
        <div>
          <label style={lbl}>Nome no cartão</label>
          <input autoComplete="cc-name" value={holderName} onChange={(e) => setHolderName(e.target.value)} placeholder="Como impresso" style={inputStyle} />
        </div>
      </div>
      {maxInst > 1 && parcelas && parcelas.length > 0 && (
        <div style={{ marginBottom: 10 }}>
          <label style={lbl}>Parcelamento</label>
          <select value={installments} onChange={(e) => setInstallments(Number(e.target.value))} style={{ ...inputStyle, appearance: "none" }}>
            {parcelas.map((p) => (
              <option key={p.installments} value={p.installments}>
                {p.installments}× de {brl(p.perInstallmentCents / 100)} {p.noInterest ? "sem juros" : `(total ${brl(p.buyerTotalCents / 100)})`}
              </option>
            ))}
          </select>
        </div>
      )}
      <div style={{ marginBottom: 10 }}>
        <label style={lbl}>Nome completo do titular</label>
        <input value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="Nome completo" style={inputStyle} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
        <div>
          <label style={lbl}>E-mail</label>
          <input type="email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} placeholder="seu@email.com" style={inputStyle} />
        </div>
        <div>
          <label style={lbl}>CPF do titular</label>
          <input value={payerCpf} onChange={(e) => setPayerCpf(e.target.value)} placeholder="000.000.000-00" style={inputStyle} />
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginBottom: 10 }}>
        <div>
          <label style={lbl}>CEP</label>
          <input inputMode="numeric" value={cep} onChange={(e) => setCep(e.target.value)} placeholder="00000-000" style={inputStyle} />
        </div>
        <div>
          <label style={lbl}>Número</label>
          <input value={addressNumber} onChange={(e) => setAddressNumber(e.target.value)} placeholder="123" style={inputStyle} />
        </div>
        <div>
          <label style={lbl}>Telefone</label>
          <input inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(11) 99999-9999" style={inputStyle} />
        </div>
      </div>
      {error && <p style={{ fontSize: 13, color: "#f87171", marginBottom: 8 }}>{error}</p>}
      <button
        onClick={() => { setError(""); mutation.mutate(); }}
        disabled={!canSubmit || mutation.isPending}
        style={{ width: "100%", background: accent, color: "#fff", borderRadius: 10, padding: "13px 0", fontSize: 14, fontWeight: 700, border: "none", cursor: "pointer", opacity: (!canSubmit || mutation.isPending) ? 0.6 : 1, fontFamily: FONT }}
      >
        {mutation.isPending ? "Processando…" : `Pagar${installments > 1 ? ` ${installments}×` : ""} com cartão`}
      </button>
      <div style={{ textAlign: "center", marginTop: 8, fontSize: 11, color: "rgba(255,255,255,.22)" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Lock style={{ width: 11, height: 11 }} /> Pagamento seguro · PCI DSS · SSL 256-bit</span>
      </div>
    </div>
  );
}

function CheckoutPage() {
  const { slug } = Route.useParams();
  const { data: view, isLoading } = useQuery({ queryKey: ["checkout", slug], queryFn: () => getCheckoutFn({ data: { slug } }) });

  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerCpf, setPayerCpf] = useState("");
  const [amount, setAmount] = useState("");
  const [coupon, setCoupon] = useState("");
  const [result, setResult] = useState<{ cobrancaId: string; qrCode: string; valor: number } | null>(null);
  const [qrImage, setQrImage] = useState("");
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [metodo, setMetodo] = useState<"pix" | "boleto" | "card">("pix");
  const [boletoResult, setBoletoResult] = useState<{ boletoId: string; bankSlipUrl: string | null; invoiceUrl: string | null } | null>(null);

  // Task 10: plano explícito escolhido pelo comprador — inicializa com o plano
  // default (name === null, ver `buildPlanoRows`) ou o primeiro da lista.
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  useEffect(() => {
    if (view && !selectedPlanId) setSelectedPlanId(view.planos.find((p) => p.name === null)?.id ?? view.planos[0]?.id ?? null);
  }, [view, selectedPlanId]);
  const selectedPlano = view?.planos.find((p) => p.id === selectedPlanId);

  useEffect(() => {
    if (!result?.qrCode) { setQrImage(""); return; }
    let active = true;
    generateQrWithLogoDataUrl(result.qrCode, { margin: 1, width: 220 })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(""); });
    return () => { active = false; };
  }, [result?.qrCode]);

  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      planId: selectedPlanId!,
      method: metodo === "boleto" ? "boleto" as const : "pix" as const,
      payerName: payerName || undefined,
      payerEmail: payerEmail || undefined,
      payerCpf: payerCpf || undefined,
      buyerAmountCents: selectedPlano?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined,
      couponCode: coupon || undefined,
    } }),
    onSuccess: (r) => {
      if (r.method === "boleto") { setBoletoResult({ boletoId: r.boletoId, bankSlipUrl: r.bankSlipUrl, invoiceUrl: r.invoiceUrl }); pollStatus(r.boletoId); return; }
      setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao });
      pollStatus(r.cobrancaId);
    },
  });

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found" || s.status === "canceled") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  // Task 10: Creator não usa mais "packs" com destaque (`featured` não existe em
  // `CheckoutViewPlano`) — o índice inicial é sempre o primeiro plano.
  const [selectedPackIndex, setSelectedPackIndex] = useState(0);
  const [creatorPayMethod, setCreatorPayMethod] = useState<"pix" | "card">("pix");

  if (isLoading) return <div className="grid min-h-dvh place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!view) return <Centered title="Link não encontrado" subtitle="Verifique o endereço e tente novamente." />;
  if (view.paused) return <Centered title="Pagamento indisponível" subtitle="Este link está pausado no momento." />;
  if (view.expired) return <Centered title="Link expirado" subtitle="Este link de pagamento não está mais ativo." />;
  if (view.exhausted) return <Centered title="Limite atingido" subtitle="Este link já atingiu o número máximo de pagamentos." />;

  if (view.checkoutTemplate === "formal") return <FormalCheckout view={view} />;
  if (view.checkoutTemplate === "simples") return <SimplesCheckout view={view} />;
  if (view.checkoutTemplate === "completo") return <CompletoCheckout view={view} />;

  if (view.checkoutTemplate === "creator") {
    return (
      <CreatorCheckout
        view={view}
        slug={slug}
        selectedPackIndex={selectedPackIndex}
        setSelectedPackIndex={setSelectedPackIndex}
        creatorPayMethod={creatorPayMethod}
        setCreatorPayMethod={setCreatorPayMethod}
      />
    );
  }

  // Default layout
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const nameOk = metodo === "boleto" ? !!payerName.trim() : (view.fields.name !== "required" || !!payerName.trim());
  const emailOk = view.fields.email !== "required" ? (!payerEmail || EMAIL_RE.test(payerEmail)) : (!!payerEmail && EMAIL_RE.test(payerEmail));
  const cpfOk = metodo === "boleto" ? isValidCPF(payerCpf) : (view.fields.cpf !== "required" ? (!payerCpf || isValidCPF(payerCpf)) : (!!payerCpf && isValidCPF(payerCpf)));
  const amountOk = selectedPlano?.priceMode !== "open" || !!amount;
  const canSubmit = nameOk && emailOk && cpfOk && amountOk && !!selectedPlanId;

  const displayValue = selectedPlano?.priceMode === "fixed" && selectedPlano.amountCents
    ? brl(selectedPlano.amountCents / 100)
    : selectedPlano?.priceMode === "open"
      ? "Você escolhe"
      : "";

  const GREEN = "#22C55E";

  // Task 7: paleta clara/escura derivada de `view.checkoutTheme` — o template Direto
  // era sempre claro; `ink`/`inkBase` cobrem as ocorrências de opacidade variável
  // (0.04 a 0.6) que não têm uma variável nomeada própria abaixo.
  const isDark = view.checkoutTheme === "dark";
  const pageBg = isDark ? "#0f0f0f" : "#FAFAF8";
  const textColor = isDark ? "#fff" : "#0D0D0D";
  const borderColor = isDark ? "rgba(255,255,255,.08)" : "rgba(13,13,13,0.06)";
  const mutedText = isDark ? "rgba(255,255,255,.4)" : "rgba(13,13,13,0.35)";
  const inkBase = isDark ? "255,255,255" : "13,13,13";
  const ink = (o: number) => `rgba(${inkBase},${o})`;
  const placeholderCls = isDark ? "placeholder:text-white/20" : "placeholder:text-black/20";
  const optionalCls = isDark ? "text-white/30" : "text-black/30";

  return (
    <div className="min-h-dvh" style={{ background: pageBg, fontFamily: "'Jost', sans-serif", color: textColor }}>
      <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: `1px solid ${borderColor}` }}>
        <span className="text-sm font-semibold tracking-tight" style={{ color: textColor }}>laranjapay</span>
        <span className="flex items-center gap-1.5 text-xs font-medium" style={{ color: mutedText }}>
          <Lock className="h-3.5 w-3.5" style={{ color: GREEN }} /> PIX
        </span>
      </div>
      <div className="mx-auto max-w-md px-6 py-10">
        {view.bannerImageUrl && (
          <img
            src={view.bannerImageUrl}
            alt=""
            style={{ width: "100%", aspectRatio: "16/6", objectFit: "cover", borderRadius: 16, marginBottom: 24 }}
          />
        )}
        {paid ? (
          <div className="grid place-items-center gap-4 py-16 text-center">
            <CheckCircle2 className="h-16 w-16" style={{ color: GREEN }} />
            <p className="text-2xl font-semibold" style={{ fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "0.04em", fontSize: "clamp(1.5rem, 5vw, 2rem)" }}>PAGAMENTO CONFIRMADO!</p>
            <p className="text-sm" style={{ color: ink(0.5) }}>Obrigado. Você já pode fechar esta página.</p>
          </div>
        ) : result ? (
          <div className="space-y-6">
            <div>
              <p className="font-bold leading-none" style={{ fontSize: "clamp(3rem, 10vw, 5rem)", fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "-0.02em", color: textColor }}>{brl(result.valor)}</p>
              <div className="mt-1 h-px" style={{ background: ink(0.12) }} />
              <p className="mt-2 text-base font-semibold">{view.title}</p>
            </div>
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-widest" style={{ color: mutedText }}>Escaneie ou copie o código PIX</p>
              {qrImage && (
                <div className="grid place-items-center py-2">
                  <img src={qrImage} alt="QR Code PIX" width={220} height={220} className="rounded-2xl bg-white p-3" style={{ border: `1px solid ${ink(0.08)}` }} />
                </div>
              )}
              <div className="rounded-xl p-4" style={{ background: ink(0.04) }}>
                <p className="break-all font-mono text-xs" style={{ color: ink(0.6) }}>{result.qrCode}</p>
              </div>
              <button onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold transition-all" style={{ background: copied ? GREEN : textColor, color: copied ? textColor : GREEN }}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiado!" : "Copiar código PIX"}
              </button>
              <p className="flex items-center justify-center gap-2 text-xs" style={{ color: mutedText }}>
                <Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento
              </p>
            </div>
          </div>
        ) : boletoResult ? (
          <div className="space-y-6">
            <div>
              <p className="font-bold leading-none" style={{ fontSize: "clamp(3rem, 10vw, 5rem)", fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "-0.02em", color: textColor }}>{displayValue}</p>
              <div className="mt-1 h-px" style={{ background: ink(0.12) }} />
              <p className="mt-2 text-base font-semibold">{view.title}</p>
            </div>
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-widest" style={{ color: mutedText }}>Boleto gerado</p>
              <a href={`/boleto/${boletoResult.boletoId}`} target="_blank" rel="noopener noreferrer" className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold transition-all" style={{ background: textColor, color: GREEN }}>
                <FileText className="h-4 w-4" /> Baixar / ver boleto
              </a>
              <p className="flex items-center justify-center gap-2 text-xs" style={{ color: mutedText }}>
                <Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento do boleto
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <div>
              <p className="font-bold leading-none" style={{ fontSize: "clamp(3rem, 10vw, 5rem)", fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "-0.02em", color: textColor }}>{displayValue}</p>
              <div className="mt-2 h-px" style={{ background: ink(0.12) }} />
              <p className="mt-3 text-lg font-semibold tracking-tight">{view.title}</p>
              {view.description && <p className="mt-1 text-sm" style={{ color: ink(0.5) }}>{view.description}</p>}
            </div>
            <PlanSelector planos={view.planos} selectedId={selectedPlanId} onSelect={setSelectedPlanId} accent={GREEN} variant={isDark ? "dark" : "light"} />
            {view.acceptsBoleto || view.acceptsCard ? (
              <div className="flex gap-2">
                <button type="button" onClick={() => setMetodo("pix")} className="flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-all" style={{ background: metodo === "pix" ? `${GREEN}18` : ink(0.04), color: metodo === "pix" ? GREEN : ink(0.4), border: metodo === "pix" ? `1px solid ${GREEN}` : "1px solid transparent" }}>
                  <QrCode className="h-3.5 w-3.5" /> PIX
                </button>
                {view.acceptsBoleto && (
                  <button type="button" onClick={() => setMetodo("boleto")} className="flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-all" style={{ background: metodo === "boleto" ? `${GREEN}18` : ink(0.04), color: metodo === "boleto" ? GREEN : ink(0.4), border: metodo === "boleto" ? `1px solid ${GREEN}` : "1px solid transparent" }}>
                    <FileText className="h-3.5 w-3.5" /> Boleto
                  </button>
                )}
                {view.acceptsCard && (
                  <button type="button" onClick={() => setMetodo("card")} className="flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-all" style={{ background: metodo === "card" ? `${GREEN}18` : ink(0.04), color: metodo === "card" ? GREEN : ink(0.4), border: metodo === "card" ? `1px solid ${GREEN}` : "1px solid transparent" }}>
                    <CreditCard className="h-3.5 w-3.5" /> Cartão
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold" style={{ background: `${GREEN}18`, color: GREEN }}>
                  <QrCode className="h-3.5 w-3.5" /> PIX — Aprovação imediata
                </div>
              </div>
            )}
            {/* Task 10 fix: plano open-mode precisa do campo de valor mesmo com
                "Cartão" selecionado — senão buyerAmountCents fica undefined e o
                servidor rejeita com AMOUNT_BELOW_MIN. Renderiza fora do ternário
                método-dependente, igual ao FormalCheckout. */}
            {selectedPlano?.priceMode === "open" && (
              <div className="border-b py-3" style={{ borderColor: ink(0.12) }}>
                <p className="mb-1 text-xs font-medium uppercase tracking-widest" style={{ color: mutedText }}>Valor</p>
                <input id="checkout-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="R$ 0,00" className={`w-full bg-transparent py-1 text-base font-medium outline-none ${placeholderCls}`} />
              </div>
            )}
            {metodo === "card" ? (
              <CardCheckoutForm
                slug={slug}
                planId={selectedPlanId!}
                maxInstallments={view.maxInstallments}
                amountCents={selectedPlano?.priceMode === "open"
                  ? (amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined)
                  : selectedPlano?.amountCents ?? undefined}
                couponCode={coupon}
                inputStyle={{ width: "100%", background: "transparent", border: "none", borderBottom: `1px solid ${ink(0.12)}`, borderRadius: 0, padding: "6px 0", color: textColor, fontWeight: 500, fontSize: 15, fontFamily: "'Jost', sans-serif", outline: "none" }}
                labelStyle={{ display: "block", marginBottom: 4, fontSize: 11, fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.05em", color: mutedText }}
                accent="#0D0D0D"
              />
            ) : (
            <>
            <div className="space-y-0">
              {(view.fields.name !== "off" || metodo === "boleto") && (
                <div className="border-b py-3" style={{ borderColor: ink(0.12) }}>
                  <p className="mb-1 text-xs font-medium uppercase tracking-widest" style={{ color: mutedText }}>Nome {view.fields.name !== "required" && metodo !== "boleto" && <span className={`normal-case tracking-normal ${optionalCls}`}> (opcional)</span>}</p>
                  <input id="checkout-name" value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="Seu nome completo" className={`w-full bg-transparent py-1 text-base font-medium outline-none ${placeholderCls}`} />
                </div>
              )}
              {view.fields.email !== "off" && (
                <div className="border-b py-3" style={{ borderColor: ink(0.12) }}>
                  <p className="mb-1 text-xs font-medium uppercase tracking-widest" style={{ color: mutedText }}>Email {view.fields.email !== "required" && <span className={`normal-case tracking-normal ${optionalCls}`}> (opcional)</span>}</p>
                  <input id="checkout-email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} type="email" placeholder="seu@email.com" className={`w-full bg-transparent py-1 text-base font-medium outline-none ${placeholderCls}`} />
                </div>
              )}
              {(view.fields.cpf !== "off" || metodo === "boleto") && (
                <div className="border-b py-3" style={{ borderColor: ink(0.12) }}>
                  <p className="mb-1 text-xs font-medium uppercase tracking-widest" style={{ color: mutedText }}>CPF {view.fields.cpf !== "required" && metodo !== "boleto" && <span className={`normal-case tracking-normal ${optionalCls}`}> (opcional)</span>}</p>
                  <input id="checkout-cpf" value={payerCpf} onChange={(e) => setPayerCpf(e.target.value)} placeholder="000.000.000-00" className={`w-full bg-transparent py-1 text-base font-medium outline-none ${placeholderCls}`} />
                </div>
              )}
              <div className="border-b py-3" style={{ borderColor: ink(0.12) }}>
                <p className="mb-1 text-xs font-medium uppercase tracking-widest" style={{ color: mutedText }}>Cupom <span className={`normal-case tracking-normal ${optionalCls}`}>(opcional)</span></p>
                <input id="checkout-coupon" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="CUPOM10" className={`w-full bg-transparent py-1 text-base font-medium outline-none ${placeholderCls}`} />
              </div>
            </div>
            {view.feeMode === "pass" && <p className="text-xs" style={{ color: ink(0.4) }}>A taxa de processamento será somada ao valor.</p>}
            {criar.isError && <p className="text-sm text-red-500">{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}
            <div className="space-y-3">
              <button onClick={() => criar.mutate()} disabled={criar.isPending || !canSubmit} className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold tracking-wider uppercase transition-all disabled:opacity-50" style={{ background: textColor, color: GREEN }}>
                {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : metodo === "boleto" ? `Gerar boleto ${displayValue !== "Você escolhe" ? displayValue : ""}` : `Pagar ${displayValue !== "Você escolhe" ? displayValue : ""} com PIX`}
              </button>
              <p className="flex items-center justify-center gap-1.5 text-xs" style={{ color: ink(0.3) }}>
                <Lock className="h-3 w-3" /> {metodo === "boleto" ? "Boleto bancário · Dados criptografados" : "PIX via Banco Central · Dados criptografados"}
              </p>
              <SecuritySeal color={mutedText} />
            </div>
            </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── FORMAL ──────────────────────────────────────────────────────────────────

function FormalCheckout({ view }: { view: CheckoutView }) {
  const { slug } = Route.useParams();
  const [activeMethod, setActiveMethod] = useState<"card" | "pix" | "boleto">("pix");
  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerCpf, setPayerCpf] = useState("");
  const [coupon, setCoupon] = useState("");
  const [result, setResult] = useState<{ cobrancaId: string; qrCode: string; valor: number } | null>(null);
  const [qrImage, setQrImage] = useState("");
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [boletoResult, setBoletoResult] = useState<{ boletoId: string; bankSlipUrl: string | null; invoiceUrl: string | null } | null>(null);
  const [amount, setAmount] = useState("");

  // Task 10: plano explícito escolhido pelo comprador.
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  useEffect(() => {
    if (!selectedPlanId) setSelectedPlanId(view.planos.find((p) => p.name === null)?.id ?? view.planos[0]?.id ?? null);
  }, [view, selectedPlanId]);
  const selectedPlano = view.planos.find((p) => p.id === selectedPlanId);

  useEffect(() => {
    if (!result?.qrCode) { setQrImage(""); return; }
    let active = true;
    generateQrWithLogoDataUrl(result.qrCode, { margin: 1, width: 180 })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(""); });
    return () => { active = false; };
  }, [result?.qrCode]);

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found" || s.status === "canceled") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      planId: selectedPlanId!,
      method: activeMethod === "boleto" ? "boleto" as const : "pix" as const,
      payerName: payerName || undefined,
      payerEmail: payerEmail || undefined,
      payerCpf: payerCpf || undefined,
      buyerAmountCents: selectedPlano?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined,
      couponCode: coupon || undefined,
    } }),
    onSuccess: (r) => {
      if (r.method === "boleto") { setBoletoResult({ boletoId: r.boletoId, bankSlipUrl: r.bankSlipUrl, invoiceUrl: r.invoiceUrl }); pollStatus(r.boletoId); return; }
      setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao });
      pollStatus(r.cobrancaId);
    },
  });

  const displayValue = selectedPlano?.priceMode === "fixed" && selectedPlano.amountCents
    ? brl(selectedPlano.amountCents / 100)
    : selectedPlano?.priceMode === "open"
      ? "Você escolhe"
      : "—";

  const nameOk = activeMethod === "boleto" ? !!payerName.trim() : (view.fields.name !== "required" || !!payerName.trim());
  const cpfOk = activeMethod === "boleto" ? isValidCPF(payerCpf) : true;
  const amountOk = selectedPlano?.priceMode !== "open" || !!amount;

  // Task 8: paleta clara/escura derivada de `view.checkoutTheme` — mesma técnica do Task 7.
  const isDark = view.checkoutTheme === "dark";
  const pageBg = isDark ? "#0f0f0f" : "#FAFAF8";
  const headerBg = isDark ? "#0a0a0a" : "#fff";
  const subBg = isDark ? "#080808" : "#F3F1EC";
  const cardBg = isDark ? "#141414" : "#fff";
  const textColor = isDark ? "#fff" : "#0D0D0D";
  const borderColor = isDark ? "rgba(255,255,255,.08)" : "rgba(13,13,13,0.12)";
  const mutedText = isDark ? "rgba(255,255,255,.4)" : "rgba(13,13,13,0.35)";
  const chipBg = isDark ? "#222" : "rgba(13,13,13,0.08)";
  const inkBase = isDark ? "255,255,255" : "13,13,13";
  const ink = (o: number) => `rgba(${inkBase},${o})`;

  const inp: React.CSSProperties = {
    width: "100%", background: cardBg, border: `1.5px solid ${borderColor}`,
    borderRadius: 9, padding: "10px 13px", color: textColor, fontWeight: 500,
    fontSize: 13, fontFamily: FONT, outline: "none", boxSizing: "border-box",
  };

  const tabMethods = [
    ...(view.acceptsCard ? [{ id: "card" as const, Icon: CreditCard, label: "Cartão" }] : []),
    { id: "pix" as const, Icon: Zap, label: "PIX" },
    ...(view.acceptsBoleto ? [{ id: "boleto" as const, Icon: FileText, label: "Boleto" }] : []),
  ];

  const cardShadow = isDark
    ? "0 0 0 1px rgba(255,255,255,0.06)"
    : "0px 0px 0px 1px rgba(0,0,0,0.05), 0px 1px 2px -1px rgba(0,0,0,0.06), 0px 2px 4px 0px rgba(0,0,0,0.04)";

  return (
    <div style={{ minHeight: "100dvh", background: pageBg, color: textColor, fontFamily: FONT }}>
      <style>{`
        @keyframes pixBlink{0%,100%{opacity:1}50%{opacity:0}}
        .formal-tab, .trust-chip { transition-property: box-shadow, background, color; transition-duration: 150ms; transition-timing-function: ease-out; }
        .formal-tab:hover:not([data-active="true"]) { box-shadow: 0 0 0 1px ${ink(0.1)}; }
        .formal-submit:active, .formal-copy:active { transform: scale(0.96); }
        .formal-submit, .formal-copy { transition-property: transform, opacity; transition-duration: 100ms; }
      `}</style>

      {/* Top bar */}
      <div style={{ padding: "12px 20px", borderBottom: `1px solid ${ink(0.05)}`, display: "flex", alignItems: "center", justifyContent: "space-between", background: headerBg }}>
        <LaranjaPayLogo size={22} textSize={13} />
        <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 500, color: ink(0.35) }}>
          <LockIcon /> Checkout Seguro
        </div>
      </div>

      {/* Breadcrumb */}
      <div style={{ padding: "8px 20px", background: subBg, borderBottom: `1px solid ${ink(0.04)}`, display: "flex", alignItems: "center", gap: 7, fontSize: 11, fontWeight: 500 }}>
        <span style={{ color: ink(0.22), display: "inline-flex", alignItems: "center", gap: 4 }}><Check style={{ width: 11, height: 11 }} /> Carrinho</span>
        <span style={{ color: ink(0.14) }}>›</span>
        <span style={{ color: ink(0.22), display: "inline-flex", alignItems: "center", gap: 4 }}><Check style={{ width: 11, height: 11 }} /> Dados</span>
        <span style={{ color: ink(0.14) }}>›</span>
        <span style={{ color: textColor, fontWeight: 700, borderBottom: `1.5px solid ${ACCENT}`, paddingBottom: 1 }}>Pagamento</span>
        <span style={{ color: ink(0.14) }}>›</span>
        <span style={{ color: ink(0.22) }}>Confirmação</span>
      </div>

      {/* 2-col body */}
      <div style={{ maxWidth: 960, margin: "0 auto", display: "flex", flexWrap: "wrap" }}>
        {/* Form col */}
        <div style={{ flex: "1 1 320px", padding: "22px 20px" }}>
          {paid ? (
            <div style={{ display: "grid", placeItems: "center", gap: 16, padding: "56px 0", textAlign: "center" }}>
              <CheckCircle2 style={{ width: 56, height: 56, color: "#22c55e" }} />
              <p style={{ fontSize: 20, fontWeight: 700 }}>Pagamento confirmado!</p>
              <p style={{ fontSize: 13, color: mutedText }}>Obrigado. Você já pode fechar esta página.</p>
            </div>
          ) : result ? (
            <div style={{ textAlign: "center", paddingTop: 4 }}>
              <div style={{ fontSize: 13, color: mutedText, marginBottom: 12 }}>Escaneie com o app do seu banco</div>
              {qrImage && (
                <div style={{ display: "inline-block", background: "#fff", padding: 12, borderRadius: 12, marginBottom: 12, boxShadow: "0px 0px 0px 1px rgba(0,0,0,0.05), 0px 4px 12px -4px rgba(0,0,0,0.15)" }}>
                  <img src={qrImage} alt="QR Code PIX" width={130} height={130} />
                </div>
              )}
              <div style={{ background: cardBg, borderRadius: 9, padding: "10px 13px", display: "flex", alignItems: "center", gap: 10, marginBottom: 10, textAlign: "left", boxShadow: cardShadow }}>
                <span style={{ fontFamily: "monospace", fontSize: 11, color: ink(0.3), flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{result.qrCode}</span>
                <button className="formal-copy" onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} style={{ background: copied ? "#22c55e" : ACCENT, color: "#fff", borderRadius: 6, padding: "5px 11px", fontSize: 11, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0, border: "none", fontFamily: FONT }}>
                  {copied ? "Copiado!" : "Copiar"}
                </button>
              </div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "rgba(249,115,22,.07)", border: "1px solid rgba(249,115,22,.15)", borderRadius: 20, padding: "6px 14px" }}>
                <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#F97316", animation: "pixBlink 1.2s infinite" }} />
                <span style={{ fontSize: 12, fontWeight: 600, color: "#F97316" }}>Aguardando · {brl(result.valor)}</span>
              </div>
            </div>
          ) : boletoResult ? (
            <div style={{ textAlign: "center", paddingTop: 4 }}>
              <div style={{ fontSize: 13, color: mutedText, marginBottom: 12 }}>Boleto gerado · {displayValue}</div>
              <a href={`/boleto/${boletoResult.boletoId}`} target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: ACCENT, color: "#fff", borderRadius: 10, padding: "12px 0", fontSize: 14, fontWeight: 700, textDecoration: "none", marginBottom: 12, fontFamily: FONT }}>
                <FileText style={{ width: 16, height: 16 }} /> Baixar / ver boleto
              </a>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "rgba(249,115,22,.07)", border: "1px solid rgba(249,115,22,.15)", borderRadius: 20, padding: "6px 14px" }}>
                <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#F97316", animation: "pixBlink 1.2s infinite" }} />
                <span style={{ fontSize: 12, fontWeight: 600, color: "#F97316" }}>Aguardando pagamento do boleto</span>
              </div>
            </div>
          ) : (
            <>
              <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 18, textWrap: "balance" as const }}>Informações de Pagamento</div>

              <PlanSelector planos={view.planos} selectedId={selectedPlanId} onSelect={setSelectedPlanId} accent={ACCENT} variant={isDark ? "dark" : "light"} />

              {selectedPlano?.priceMode === "open" && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>Valor</label>
                  <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="R$ 0,00" style={inp} />
                </div>
              )}

              {/* Email + CPF grid */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
                <div>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>E-mail</label>
                  <input value={payerEmail} onChange={e => setPayerEmail(e.target.value)} type="email" placeholder="seu@email.com" style={inp} />
                </div>
                {(view.fields.cpf !== "off" || activeMethod === "boleto") ? (
                  <div>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>CPF</label>
                    <input value={payerCpf} onChange={e => setPayerCpf(e.target.value)} placeholder="000.000.000-00" style={inp} />
                  </div>
                ) : <div />}
              </div>

              {(view.fields.name !== "off" || activeMethod === "boleto") && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>
                    Nome {view.fields.name !== "required" && activeMethod !== "boleto" && <span style={{ fontWeight: 400, color: ink(0.25) }}>(opcional)</span>}
                  </label>
                  <input value={payerName} onChange={e => setPayerName(e.target.value)} placeholder="Seu nome completo" style={inp} />
                </div>
              )}

              {/* Method label + tabs */}
              <div style={{ fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 8 }}>Método de Pagamento</div>
              <div style={{ display: "flex", background: cardBg, borderRadius: 10, padding: 3, gap: 2, marginBottom: 16, boxShadow: cardShadow }}>
                {tabMethods.map(({ id, Icon, label }) => (
                  <button
                    key={id}
                    className="formal-tab"
                    data-active={activeMethod === id}
                    onClick={() => setActiveMethod(id)}
                    style={{ flex: 1, padding: "8px 4px", textAlign: "center", cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: FONT, borderRadius: 7, transitionProperty: "background, color, box-shadow", transitionDuration: "150ms", border: "none", background: activeMethod === id ? `${ACCENT}22` : "transparent", color: activeMethod === id ? ACCENT : mutedText, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5 }}
                  >
                    <Icon style={{ width: 13, height: 13 }} /> {label}
                  </button>
                ))}
              </div>

              {/* Tab content */}
              {activeMethod === "card" && (
                <CardCheckoutForm
                  slug={slug}
                  planId={selectedPlanId!}
                  maxInstallments={view.maxInstallments}
                  amountCents={selectedPlano?.priceMode === "open"
                    ? (amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined)
                    : selectedPlano?.amountCents ?? undefined}
                  couponCode={coupon}
                  inputStyle={inp}
                />
              )}

              {activeMethod === "pix" && (
                <div style={{ textAlign: "center", padding: "4px 0" }}>
                  <div style={{ fontSize: 13, color: mutedText }}>
                    QR Code PIX gerado após confirmação
                  </div>
                </div>
              )}

              {activeMethod === "boleto" && (
                <div style={{ textAlign: "center", padding: "4px 0" }}>
                  <div style={{ fontSize: 13, color: mutedText, marginBottom: 8 }}>Boleto gerado após confirmação</div>
                </div>
              )}

              {/* Submit */}
              {activeMethod !== "card" && (
                <div style={{ marginTop: 16 }}>
                  {criar.isError && <p style={{ fontSize: 13, color: "#f87171", marginBottom: 8 }}>{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}
                  <button className="formal-submit" onClick={() => criar.mutate()} disabled={criar.isPending || !nameOk || !cpfOk || !amountOk || !selectedPlanId} style={{ background: ACCENT, color: "#fff", borderRadius: 10, padding: 13, textAlign: "center", fontSize: 14, fontWeight: 700, cursor: "pointer", width: "100%", border: "none", opacity: (criar.isPending || !nameOk || !cpfOk || !amountOk || !selectedPlanId) ? 0.6 : 1, fontFamily: FONT, fontVariantNumeric: "tabular-nums" }}>
                    {criar.isPending ? "Aguarde…" : activeMethod === "boleto" ? `Gerar boleto ${displayValue} →` : `Pagar ${displayValue} →`}
                  </button>
                  <div style={{ textAlign: "center", marginTop: 8, fontSize: 11, color: ink(0.22) }}><span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><Lock style={{ width: 11, height: 11 }} /> Pagamento seguro · PCI DSS · SSL 256-bit</span></div>
                  <SecuritySeal color={mutedText} />
                </div>
              )}
            </>
          )}
        </div>

        {/* Summary col */}
        <div style={{ width: 200, flexShrink: 0, padding: "24px 18px", background: subBg, borderLeft: `1px solid ${ink(0.04)}` }}>
          {view.bannerImageUrl && (
            <img
              src={view.bannerImageUrl}
              alt=""
              style={{ width: "100%", aspectRatio: "16/6", objectFit: "cover", borderRadius: 8, marginBottom: 16, outline: `1px solid ${isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)"}`, outlineOffset: -1 }}
            />
          )}
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 14 }}>Resumo</div>
          <div style={{ display: "flex", gap: 9, marginBottom: 16, paddingBottom: 14, borderBottom: `1px solid ${ink(0.05)}` }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 12, color: ink(0.85), lineHeight: 1.3, textWrap: "pretty" as const }}>{view.title}</div>
              {view.description && <div style={{ fontSize: 11, color: ink(0.3), marginTop: 3 }}>{view.description.slice(0, 28)}{view.description.length > 28 ? "…" : ""}</div>}
            </div>
          </div>

          <label style={{ display: "block", fontSize: 10, fontWeight: 500, color: ink(0.3), marginBottom: 5 }}>Cupom de desconto</label>
          <div style={{ display: "flex", gap: 4, marginBottom: 16 }}>
            <input value={coupon} onChange={e => setCoupon(e.target.value.toUpperCase())} placeholder="PROMO10" style={{ flex: 1, minWidth: 0, background: cardBg, border: `1px solid ${ink(0.07)}`, borderRadius: 6, padding: "7px 9px", color: textColor, fontSize: 11, fontWeight: 500, outline: "none", fontFamily: FONT }} />
            <div style={{ background: chipBg, borderRadius: 6, padding: "7px 9px", fontSize: 11, fontWeight: 600, color: ink(0.6), cursor: "pointer", flexShrink: 0 }}>OK</div>
          </div>

          <div style={{ fontSize: 11, marginBottom: 4, display: "flex", justifyContent: "space-between", color: mutedText }}><span>Subtotal</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{displayValue}</span></div>
          <div style={{ fontSize: 14, fontWeight: 700, display: "flex", justifyContent: "space-between", paddingTop: 11, borderTop: `1px solid ${ink(0.07)}`, fontVariantNumeric: "tabular-nums" }}><span>Total</span><span>{displayValue}</span></div>

          <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {["SSL 256", "PCI DSS", "PIX", "Seguro"].map(t => (
              <div key={t} style={{ background: cardBg, borderRadius: 5, padding: 6, textAlign: "center", fontSize: 9, fontWeight: 500, color: ink(0.3), boxShadow: cardShadow }}>{t}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── SIMPLES ─────────────────────────────────────────────────────────────────

function SimplesCheckout({ view }: { view: CheckoutView }) {
  const { slug } = Route.useParams();
  const [mode, setMode] = useState<"card" | "pix">("pix");
  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerCpf, setPayerCpf] = useState("");
  const [result, setResult] = useState<{ cobrancaId: string; qrCode: string; valor: number } | null>(null);
  const [qrImage, setQrImage] = useState("");
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [amount, setAmount] = useState("");

  // Task 10: plano explícito escolhido pelo comprador.
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  useEffect(() => {
    if (!selectedPlanId) setSelectedPlanId(view.planos.find((p) => p.name === null)?.id ?? view.planos[0]?.id ?? null);
  }, [view, selectedPlanId]);
  const selectedPlano = view.planos.find((p) => p.id === selectedPlanId);

  useEffect(() => {
    if (!result?.qrCode) { setQrImage(""); return; }
    let active = true;
    generateQrWithLogoDataUrl(result.qrCode, { margin: 1, width: 200 })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(""); });
    return () => { active = false; };
  }, [result?.qrCode]);

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found" || s.status === "canceled") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      planId: selectedPlanId!,
      payerName: payerName || undefined,
      payerEmail: payerEmail || undefined,
      payerCpf: payerCpf || undefined,
      buyerAmountCents: selectedPlano?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined,
    } }),
    onSuccess: (r) => { if (r.method === "boleto") return; setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao }); pollStatus(r.cobrancaId); },
  });

  const displayValue = selectedPlano?.priceMode === "fixed" && selectedPlano.amountCents
    ? brl(selectedPlano.amountCents / 100)
    : selectedPlano?.priceMode === "open"
      ? "Você escolhe"
      : "—";
  const nameOk = view.fields.name !== "required" || !!payerName.trim();
  const amountOk = selectedPlano?.priceMode !== "open" || !!amount;

  // Task 8: paleta clara/escura derivada de `view.checkoutTheme` — mesma técnica do Task 7.
  const isDark = view.checkoutTheme === "dark";
  const pageBg = isDark ? "#0f0f0f" : "#FAFAF8";
  const subBg = isDark ? "#080808" : "#F3F1EC";
  const cardBg = isDark ? "#141414" : "#fff";
  const textColor = isDark ? "#fff" : "#0D0D0D";
  const borderColor = isDark ? "rgba(255,255,255,.08)" : "rgba(13,13,13,0.12)";
  const mutedText = isDark ? "rgba(255,255,255,.4)" : "rgba(13,13,13,0.35)";
  const inkBase = isDark ? "255,255,255" : "13,13,13";
  const ink = (o: number) => `rgba(${inkBase},${o})`;

  const inp: React.CSSProperties = {
    width: "100%", background: cardBg, border: `1.5px solid ${borderColor}`,
    borderRadius: 9, padding: "12px 14px", color: textColor, fontWeight: 500,
    fontSize: 14, fontFamily: FONT, outline: "none", boxSizing: "border-box",
  };

  const cardShadow = isDark
    ? "0 0 0 1px rgba(255,255,255,0.06)"
    : "0px 0px 0px 1px rgba(0,0,0,0.05), 0px 1px 2px -1px rgba(0,0,0,0.06), 0px 2px 4px 0px rgba(0,0,0,0.04)";

  return (
    <div style={{ minHeight: "100dvh", background: pageBg, color: textColor, fontFamily: FONT, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <style>{`
        @keyframes pixBlink{0%,100%{opacity:1}50%{opacity:0}}
        .simples-shell { transition: box-shadow 150ms ease-out; }
        @media (min-width: 640px) {
          .simples-shell { margin: 40px auto; border-radius: 20px; overflow: hidden; box-shadow: 0 0 0 1px ${ink(0.06)}, 0 24px 60px -28px ${isDark ? "rgba(0,0,0,0.7)" : "rgba(0,0,0,0.18)"}; }
        }
        .simples-pay:active, .simples-copy:active { transform: scale(0.96); }
        .simples-pay, .simples-copy { transition-property: transform, opacity; transition-duration: 100ms; }
      `}</style>

      <div className="simples-shell" style={{ width: "100%", maxWidth: 440, background: pageBg }}>
        {/* Logo */}
        <div style={{ padding: 20, textAlign: "center", borderBottom: `1px solid ${ink(0.05)}` }}>
          <LaranjaPayLogo size={24} textSize={15} />
        </div>

        {/* Product section */}
        <div style={{ padding: "26px 28px", background: subBg, borderBottom: `1px solid ${ink(0.05)}`, textAlign: "center" }}>
          {view.bannerImageUrl && (
            <img
              src={view.bannerImageUrl}
              alt=""
              style={{ width: "100%", aspectRatio: "16/6", objectFit: "cover", borderRadius: 16, marginBottom: 16, outline: `1px solid ${isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)"}`, outlineOffset: -1 }}
            />
          )}
          <div style={{ fontWeight: 700, fontSize: 20, lineHeight: 1.2, textWrap: "balance" as const }}>{view.title}</div>
          {view.description && <div style={{ fontSize: 13, color: mutedText, marginTop: 5, textWrap: "pretty" as const }}>{view.description}</div>}
          <div style={{ fontWeight: 800, fontSize: 36, lineHeight: 1.1, marginTop: 16, fontVariantNumeric: "tabular-nums" }}>{displayValue}</div>
        </div>

        {/* Form */}
        <div style={{ padding: "24px 28px" }}>
          {paid ? (
            <div style={{ textAlign: "center", padding: "40px 0" }}>
              <CheckCircle2 style={{ width: 56, height: 56, color: ACCENT, margin: "0 auto 16px" }} />
              <p style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Pagamento confirmado!</p>
              <p style={{ fontSize: 13, color: mutedText }}>Obrigado. Você já pode fechar esta página.</p>
            </div>
          ) : result ? (
            <div>
              <div style={{ textAlign: "center", marginBottom: 16, fontSize: 13, color: mutedText }}>Escaneie com o app do seu banco</div>
              {qrImage && (
                <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
                  <div style={{ background: "#fff", padding: 10, borderRadius: 10, boxShadow: "0px 0px 0px 1px rgba(0,0,0,0.05), 0px 4px 12px -4px rgba(0,0,0,0.15)" }}>
                    <img src={qrImage} alt="QR Code PIX" width={160} height={160} />
                  </div>
                </div>
              )}
              <button className="simples-copy" onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} style={{ background: copied ? "#22c55e" : ACCENT, color: "#fff", borderRadius: 10, padding: "14px 0", textAlign: "center", fontSize: 16, fontWeight: 800, cursor: "pointer", width: "100%", border: "none", fontFamily: FONT, marginBottom: 10, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                {copied ? <><Check style={{ width: 16, height: 16 }} /> Copiado!</> : <><Zap style={{ width: 16, height: 16 }} /> Copiar código PIX</>}
              </button>
              <div style={{ display: "flex", justifyContent: "center" }}>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "rgba(249,115,22,.07)", border: "1px solid rgba(249,115,22,.15)", borderRadius: 20, padding: "6px 13px" }}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#F97316", animation: "pixBlink 1.2s infinite" }} />
                  <span style={{ fontSize: 12, fontWeight: 600, color: "#F97316" }}>Aguardando · {brl(result.valor)}</span>
                </div>
              </div>
            </div>
          ) : mode === "card" ? (
            <>
              {/* Task 10 fix: plano open-mode precisa do campo de valor mesmo com
                  cartão selecionado — senão buyerAmountCents fica undefined e o
                  servidor rejeita com AMOUNT_BELOW_MIN. */}
              {selectedPlano?.priceMode === "open" && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: mutedText, marginBottom: 6 }}>Valor</label>
                  <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="R$ 0,00" style={inp} />
                </div>
              )}
              <CardCheckoutForm
                slug={slug}
                planId={selectedPlanId!}
                maxInstallments={view.maxInstallments}
                amountCents={selectedPlano?.priceMode === "open"
                  ? (amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined)
                  : selectedPlano?.amountCents ?? undefined}
                inputStyle={inp}
              />
              <div style={{ textAlign: "center", marginTop: 12, fontSize: 12, color: ink(0.28) }}>
                ou pague com{" "}
                <span onClick={() => setMode("pix")} style={{ color: ACCENT, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4 }}>PIX com desconto <Zap style={{ width: 12, height: 12 }} /></span>
              </div>
            </>
          ) : (
            /* PIX mode */
            <>
              <PlanSelector planos={view.planos} selectedId={selectedPlanId} onSelect={setSelectedPlanId} accent={ACCENT} variant={isDark ? "dark" : "light"} />
              {selectedPlano?.priceMode === "open" && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: mutedText, marginBottom: 6 }}>Valor</label>
                  <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="R$ 0,00" style={inp} />
                </div>
              )}
              {view.fields.name !== "off" && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: mutedText, marginBottom: 6 }}>
                    Nome {view.fields.name !== "required" && <span style={{ fontWeight: 400, color: ink(0.25) }}>(opcional)</span>}
                  </label>
                  <input value={payerName} onChange={e => setPayerName(e.target.value)} placeholder="Seu nome completo" style={inp} />
                </div>
              )}
              {view.fields.email !== "off" && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: mutedText, marginBottom: 6 }}>
                    E-mail {view.fields.email !== "required" && <span style={{ fontWeight: 400, color: ink(0.25) }}>(opcional)</span>}
                  </label>
                  <input value={payerEmail} onChange={e => setPayerEmail(e.target.value)} type="email" placeholder="seu@email.com" style={inp} />
                </div>
              )}
              {view.fields.cpf !== "off" && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 500, color: mutedText, marginBottom: 6 }}>
                    CPF {view.fields.cpf !== "required" && <span style={{ fontWeight: 400, color: ink(0.25) }}>(opcional)</span>}
                  </label>
                  <input value={payerCpf} onChange={e => setPayerCpf(e.target.value)} placeholder="000.000.000-00" style={inp} />
                </div>
              )}
              {criar.isError && <p style={{ fontSize: 13, color: "#f87171", marginBottom: 8 }}>{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}
              <button className="simples-pay" onClick={() => criar.mutate()} disabled={criar.isPending || !nameOk || !amountOk || !selectedPlanId || (view.fields.email === "required" && !payerEmail)} style={{ background: ACCENT, color: "#fff", borderRadius: 10, padding: "15px 0", textAlign: "center", fontSize: 16, fontWeight: 800, cursor: "pointer", width: "100%", border: "none", marginBottom: 12, opacity: (criar.isPending || !nameOk || !amountOk || !selectedPlanId || (view.fields.email === "required" && !payerEmail)) ? 0.6 : 1, fontFamily: FONT, fontVariantNumeric: "tabular-nums" }}>
                {criar.isPending ? "Aguarde…" : `Pagar com PIX · ${displayValue}`}
              </button>
              <SecuritySeal color={mutedText} />
              {view.acceptsCard && (
                <div style={{ textAlign: "center", fontSize: 12, color: ink(0.28), cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 4, marginTop: 10 }} onClick={() => setMode("card")}><CreditCard style={{ width: 12, height: 12 }} /> Pagar com cartão</div>
              )}
            </>
          )}

          {!paid && !result && (
            <div style={{ textAlign: "center", marginTop: 14, fontSize: 11, color: ink(0.2), display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}><Lock style={{ width: 11, height: 11 }} /> Pagamento 100% seguro · SSL · PCI DSS</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── COMPLETO ─────────────────────────────────────────────────────────────────

function CompletoCheckout({ view }: { view: CheckoutView }) {
  const { slug } = Route.useParams();
  const [activeTab, setActiveTab] = useState<"pix" | "card" | "boleto" | "wallet">("pix");
  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerCpf, setPayerCpf] = useState("");
  const [coupon, setCoupon] = useState("");
  const [result, setResult] = useState<{ cobrancaId: string; qrCode: string; valor: number } | null>(null);
  const [qrImage, setQrImage] = useState("");
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [boletoResult, setBoletoResult] = useState<{ boletoId: string; bankSlipUrl: string | null; invoiceUrl: string | null } | null>(null);
  const [amount, setAmount] = useState("");

  // Task 10: plano explícito escolhido pelo comprador.
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  useEffect(() => {
    if (!selectedPlanId) setSelectedPlanId(view.planos.find((p) => p.name === null)?.id ?? view.planos[0]?.id ?? null);
  }, [view, selectedPlanId]);
  const selectedPlano = view.planos.find((p) => p.id === selectedPlanId);

  useEffect(() => {
    if (!result?.qrCode) { setQrImage(""); return; }
    let active = true;
    generateQrWithLogoDataUrl(result.qrCode, { margin: 1, width: 200 })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(""); });
    return () => { active = false; };
  }, [result?.qrCode]);

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found" || s.status === "canceled") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      planId: selectedPlanId!,
      method: activeTab === "boleto" ? "boleto" as const : "pix" as const,
      payerName: payerName || undefined,
      payerEmail: payerEmail || undefined,
      payerCpf: payerCpf || undefined,
      buyerAmountCents: selectedPlano?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined,
      couponCode: coupon || undefined,
    } }),
    onSuccess: (r) => {
      if (r.method === "boleto") { setBoletoResult({ boletoId: r.boletoId, bankSlipUrl: r.bankSlipUrl, invoiceUrl: r.invoiceUrl }); pollStatus(r.boletoId); return; }
      setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao });
      pollStatus(r.cobrancaId);
    },
  });

  const displayValue = selectedPlano?.priceMode === "fixed" && selectedPlano.amountCents
    ? brl(selectedPlano.amountCents / 100)
    : selectedPlano?.priceMode === "open"
      ? "Você escolhe"
      : "—";

  const nameOk = activeTab === "boleto" ? !!payerName.trim() : (view.fields.name !== "required" || !!payerName.trim());
  const cpfOk = activeTab === "boleto" ? isValidCPF(payerCpf) : true;
  const amountOk = selectedPlano?.priceMode !== "open" || !!amount;

  // Task 8: paleta clara/escura derivada de `view.checkoutTheme` — mesma técnica do Task 7.
  const isDark = view.checkoutTheme === "dark";
  const pageBg = isDark ? "#0f0f0f" : "#FAFAF8";
  const subBg = isDark ? "#080808" : "#F3F1EC";
  const cardBg = isDark ? "#141414" : "#fff";
  const textColor = isDark ? "#fff" : "#0D0D0D";
  const borderColor = isDark ? "rgba(255,255,255,.08)" : "rgba(13,13,13,0.12)";
  const mutedText = isDark ? "rgba(255,255,255,.4)" : "rgba(13,13,13,0.35)";
  const chipBg = isDark ? "#222" : "rgba(13,13,13,0.08)";
  const inkBase = isDark ? "255,255,255" : "13,13,13";
  const ink = (o: number) => `rgba(${inkBase},${o})`;

  const inp: React.CSSProperties = {
    width: "100%", background: cardBg, border: `1.5px solid ${borderColor}`,
    borderRadius: 9, padding: "10px 13px", color: textColor, fontWeight: 500,
    fontSize: 13, fontFamily: FONT, outline: "none", boxSizing: "border-box",
  };

  const steps = ["Carrinho", "Dados", "Pagamento", "Confirmação"] as const;
  const activeStepIdx = 2;

  const methods = [
    ...(view.acceptsCard ? [{ id: "card" as const, Icon: CreditCard, label: "Cartão" }] : []),
    { id: "pix" as const, Icon: Zap, label: "PIX" },
    ...(view.acceptsBoleto ? [{ id: "boleto" as const, Icon: FileText, label: "Boleto" }] : []),
    { id: "wallet" as const, Icon: Wallet, label: "Carteira" },
  ];

  const cardShadow = isDark
    ? "0 0 0 1px rgba(255,255,255,0.06)"
    : "0px 0px 0px 1px rgba(0,0,0,0.05), 0px 1px 2px -1px rgba(0,0,0,0.06), 0px 2px 4px 0px rgba(0,0,0,0.04)";

  return (
    <div style={{ minHeight: "100dvh", background: pageBg, color: textColor, fontFamily: FONT }}>
      <style>{`
        @keyframes pixBlink{0%,100%{opacity:1}50%{opacity:0}}
        .completo-method:hover:not([data-active="true"]) { box-shadow: 0 4px 14px -6px rgba(0,0,0,0.18); }
        .completo-method, .completo-wallet { transition-property: box-shadow, border-color; transition-duration: 150ms; transition-timing-function: ease-out; }
        .completo-submit:active, .completo-copy:active { transform: scale(0.96); }
        .completo-submit, .completo-copy { transition-property: transform, opacity; transition-duration: 100ms; }
      `}</style>

      {/* Banner */}
      {view.bannerImageUrl && (
        <div style={{ maxWidth: 800, margin: "0 auto", padding: "20px 20px 0" }}>
          <img
            src={view.bannerImageUrl}
            alt=""
            style={{ width: "100%", aspectRatio: "16/6", objectFit: "cover", borderRadius: 10, marginBottom: 0, outline: `1px solid ${isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)"}`, outlineOffset: -1 }}
          />
        </div>
      )}

      {/* Steps bar */}
      <div style={{ padding: "14px 20px", borderBottom: `1px solid ${ink(0.05)}`, display: "flex", alignItems: "center", maxWidth: 800, margin: "0 auto" }}>
        {steps.map((step, i) => (
          <div key={step} style={{ display: "contents" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
              <div style={{ width: 22, height: 22, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, background: i < activeStepIdx ? ink(0.1) : i === activeStepIdx ? ACCENT : "transparent", border: i < activeStepIdx ? "none" : i === activeStepIdx ? "none" : `1.5px solid ${ink(0.15)}`, color: i < activeStepIdx ? ink(0.45) : i === activeStepIdx ? textColor : ink(0.25) }}>
                {i < activeStepIdx ? <Check style={{ width: 12, height: 12 }} /> : i + 1}
              </div>
              <span style={{ fontSize: 11, fontWeight: i === activeStepIdx ? 700 : 500, color: i === activeStepIdx ? textColor : i < activeStepIdx ? ink(0.35) : ink(0.25) }}>{step}</span>
            </div>
            {i < steps.length - 1 && (
              <div style={{ flex: 1, height: i === activeStepIdx - 1 ? 1.5 : 1, background: i === activeStepIdx - 1 ? ACCENT : ink(0.08), margin: "0 8px" }} />
            )}
          </div>
        ))}
      </div>

      {/* Collapsible summary */}
      <button onClick={() => setShowSummary(v => !v)} style={{ width: "100%", padding: "12px 20px", background: subBg, borderBottom: `1px solid ${ink(0.05)}`, border: "none", borderTop: "none", cursor: "pointer", textAlign: "left", fontFamily: FONT }}>
        <div style={{ maxWidth: 800, margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 500, color: ink(0.5), display: "flex", alignItems: "center", gap: 6 }}>
            <ShoppingCart style={{ width: 13, height: 13 }} /> {showSummary ? "Ocultar" : "Ver"} resumo do pedido
            <span style={{ color: ink(0.25) }}>{showSummary ? "▲" : "▼"}</span>
          </span>
          <span style={{ fontSize: 15, fontWeight: 700, color: "#4ade80" }}>{displayValue}</span>
        </div>
        {showSummary && (
          <div style={{ maxWidth: 800, margin: "14px auto 0", display: "flex", gap: 10, alignItems: "center" }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12, fontWeight: 600 }}>{view.title}</div>
              {view.description && <div style={{ fontSize: 11, color: ink(0.35), marginTop: 2 }}>{view.description.length > 60 ? `${view.description.slice(0, 60)}…` : view.description}</div>}
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{displayValue}</div>
          </div>
        )}
      </button>

      {/* Body */}
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "22px 20px" }}>
        {paid ? (
          <div style={{ display: "grid", placeItems: "center", gap: 14, padding: "56px 0", textAlign: "center" }}>
            <CheckCircle2 style={{ width: 56, height: 56, color: "#22c55e" }} />
            <p style={{ fontSize: 20, fontWeight: 700 }}>Pagamento confirmado!</p>
            <p style={{ fontSize: 13, color: mutedText }}>Obrigado. Você já pode fechar esta página.</p>
          </div>
        ) : result ? (
          <div style={{ textAlign: "center", padding: "6px 0" }}>
            <div style={{ fontSize: 13, color: mutedText, marginBottom: 12 }}>Escaneie com o app do seu banco</div>
            {qrImage && (
              <div style={{ display: "inline-block", background: "#fff", padding: 12, borderRadius: 12, marginBottom: 12, boxShadow: "0px 0px 0px 1px rgba(0,0,0,0.05), 0px 4px 12px -4px rgba(0,0,0,0.15)" }}>
                <img src={qrImage} alt="QR Code PIX" width={160} height={160} />
              </div>
            )}
            <div style={{ background: cardBg, borderRadius: 9, padding: "10px 13px", display: "flex", alignItems: "center", gap: 10, marginBottom: 10, textAlign: "left", boxShadow: cardShadow }}>
              <span style={{ fontFamily: "monospace", fontSize: 11, color: ink(0.3), flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{result.qrCode}</span>
              <button className="completo-copy" onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} style={{ background: copied ? "#22c55e" : ACCENT, color: "#fff", borderRadius: 6, padding: "5px 11px", fontSize: 11, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0, border: "none", fontFamily: FONT }}>
                {copied ? "Copiado!" : "Copiar"}
              </button>
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "rgba(249,115,22,.07)", border: "1px solid rgba(249,115,22,.15)", borderRadius: 20, padding: "6px 14px" }}>
              <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#F97316", animation: "pixBlink 1.2s infinite" }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: "#F97316" }}>Aguardando · {brl(result.valor)}</span>
            </div>
          </div>
        ) : boletoResult ? (
          <div style={{ textAlign: "center", padding: "6px 0" }}>
            <div style={{ fontSize: 13, color: mutedText, marginBottom: 12 }}>Boleto gerado · {displayValue}</div>
            <a href={`/boleto/${boletoResult.boletoId}`} target="_blank" rel="noopener noreferrer" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, background: ACCENT, color: "#fff", borderRadius: 10, padding: "12px 0", fontSize: 14, fontWeight: 700, textDecoration: "none", marginBottom: 12, fontFamily: FONT }}>
              <FileText style={{ width: 16, height: 16 }} /> Baixar / ver boleto
            </a>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "rgba(249,115,22,.07)", border: "1px solid rgba(249,115,22,.15)", borderRadius: 20, padding: "6px 14px" }}>
              <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#F97316", animation: "pixBlink 1.2s infinite" }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: "#F97316" }}>Aguardando pagamento do boleto</span>
            </div>
          </div>
        ) : (
          <>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, textWrap: "balance" as const }}>Forma de Pagamento</div>

            <PlanSelector planos={view.planos} selectedId={selectedPlanId} onSelect={setSelectedPlanId} accent={ACCENT} variant={isDark ? "dark" : "light"} />

            {/* Method grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8, marginBottom: 20 }}>
              {methods.map(({ id, Icon, label }) => (
                <button
                  key={id}
                  className="completo-method"
                  data-active={activeTab === id}
                  onClick={() => setActiveTab(id)}
                  style={{
                    padding: "13px 8px", border: `1.5px solid ${activeTab === id ? ACCENT : ink(0.08)}`, borderRadius: 10,
                    cursor: "pointer", textAlign: "center", background: activeTab === id ? `${ACCENT}12` : cardBg, fontFamily: FONT,
                    boxShadow: activeTab === id ? `0 0 0 1px ${ACCENT}33` : cardShadow,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "center", marginBottom: 6, color: activeTab === id ? ACCENT : ink(0.55) }}><Icon style={{ width: 20, height: 20 }} /></div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: activeTab === id ? ACCENT : ink(0.55) }}>{label}</div>
                </button>
              ))}
            </div>

            {/* PIX form */}
            {activeTab === "pix" && (
              <div>
                {selectedPlano?.priceMode === "open" && (
                  <div style={{ marginBottom: 10 }}>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>Valor</label>
                    <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="R$ 0,00" style={inp} />
                  </div>
                )}
                {view.fields.name !== "off" && (
                  <div style={{ marginBottom: 10 }}>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>
                      Nome {view.fields.name !== "required" && <span style={{ fontWeight: 400, color: ink(0.25) }}>(opcional)</span>}
                    </label>
                    <input value={payerName} onChange={e => setPayerName(e.target.value)} placeholder="João Silva" style={inp} />
                  </div>
                )}
                <div style={{ marginBottom: 10 }}>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>E-mail</label>
                  <input value={payerEmail} onChange={e => setPayerEmail(e.target.value)} type="email" placeholder="seu@email.com" style={inp} />
                </div>
                {view.fields.cpf !== "off" && (
                  <div style={{ marginBottom: 10 }}>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>CPF</label>
                    <input value={payerCpf} onChange={e => setPayerCpf(e.target.value)} placeholder="000.000.000-00" style={inp} />
                  </div>
                )}
                <div style={{ textAlign: "center", padding: "6px 0" }}>
                  <div style={{ display: "inline-block", background: "#fff", padding: 12, borderRadius: 12, marginBottom: 12, opacity: 0.4 }}>
                    <QrCode style={{ width: 80, height: 80, color: "#111" }} />
                  </div>
                </div>
              </div>
            )}

            {/* Card form */}
            {activeTab === "card" && (
              <div>
                {/* Task 10 fix: plano open-mode precisa do campo de valor mesmo com
                    cartão selecionado — senão buyerAmountCents fica undefined e o
                    servidor rejeita com AMOUNT_BELOW_MIN. */}
                {selectedPlano?.priceMode === "open" && (
                  <div style={{ marginBottom: 10 }}>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>Valor</label>
                    <input value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" placeholder="R$ 0,00" style={inp} />
                  </div>
                )}
                <CardCheckoutForm
                  slug={slug}
                  planId={selectedPlanId!}
                  maxInstallments={view.maxInstallments}
                  amountCents={selectedPlano?.priceMode === "open"
                    ? (amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined)
                    : selectedPlano?.amountCents ?? undefined}
                  couponCode={coupon}
                  inputStyle={inp}
                />
              </div>
            )}

            {/* Boleto */}
            {activeTab === "boleto" && (
              <div>
                <div style={{ marginBottom: 10 }}>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>Nome completo</label>
                  <input value={payerName} onChange={e => setPayerName(e.target.value)} placeholder="João Silva" style={inp} />
                </div>
                <div style={{ marginBottom: 10 }}>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: mutedText, marginBottom: 5 }}>CPF</label>
                  <input value={payerCpf} onChange={e => setPayerCpf(e.target.value)} placeholder="000.000.000-00" style={inp} />
                </div>
                <div style={{ textAlign: "center", padding: "6px 0" }}>
                <div style={{ fontSize: 13, color: mutedText, marginBottom: 12 }}>Boleto gerado após confirmação</div>
                <div style={{ background: "#fff", borderRadius: 10, padding: "14px 10px 10px", marginBottom: 12 }}>
                  <svg width="100%" height="48" viewBox="0 0 280 48" preserveAspectRatio="none">
                    <rect width="280" height="48" fill="white" />
                    <path fill="#111" d="M6,0h2v48h-2zM10,0h1v48h-1zM13,0h3v48h-3zM18,0h1v48h-1zM21,0h2v48h-2zM25,0h1v48h-1zM28,0h3v48h-3zM33,0h2v48h-2zM37,0h1v48h-1zM40,0h2v48h-2zM44,0h3v48h-3zM49,0h1v48h-1zM52,0h2v48h-2zM56,0h1v48h-1zM59,0h3v48h-3zM64,0h2v48h-2zM68,0h1v48h-1zM71,0h2v48h-2zM75,0h3v48h-3zM80,0h1v48h-1zM83,0h2v48h-2zM87,0h1v48h-1zM90,0h3v48h-3zM95,0h2v48h-2zM99,0h1v48h-1zM102,0h2v48h-2zM106,0h3v48h-3zM111,0h1v48h-1zM114,0h2v48h-2zM118,0h1v48h-1zM121,0h3v48h-3zM126,0h2v48h-2zM130,0h1v48h-1zM133,0h2v48h-2zM137,0h3v48h-3zM142,0h1v48h-1zM145,0h2v48h-2zM149,0h1v48h-1zM152,0h3v48h-3zM157,0h2v48h-2zM161,0h1v48h-1zM164,0h2v48h-2zM168,0h3v48h-3zM173,0h1v48h-1zM176,0h2v48h-2zM180,0h1v48h-1zM183,0h3v48h-3zM188,0h2v48h-2zM192,0h1v48h-1zM195,0h2v48h-2zM199,0h3v48h-3zM204,0h1v48h-1zM207,0h2v48h-2zM211,0h1v48h-1zM214,0h3v48h-3zM219,0h2v48h-2zM223,0h1v48h-1zM226,0h2v48h-2zM230,0h3v48h-3zM235,0h1v48h-1zM238,0h2v48h-2zM242,0h1v48h-1zM245,0h3v48h-3zM250,0h2v48h-2zM254,0h1v48h-1zM257,0h2v48h-2zM261,0h3v48h-3zM266,0h2v48h-2zM270,0h1v48h-1zM273,0h3v48h-3z" />
                  </svg>
                  <div style={{ fontSize: 9, fontFamily: "monospace", color: "#555", marginTop: 5 }}>Boleto gerado após pagamento</div>
                </div>
                </div>
              </div>
            )}

            {/* Wallet */}
            {activeTab === "wallet" && (
              <div>
                <div style={{ fontSize: 13, color: mutedText, marginBottom: 12 }}>Selecione sua carteira digital</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                  {["Google Pay", "Apple Pay", "PayPal"].map(w => (
                    <div key={w} className="completo-wallet" style={{ padding: "14px 8px", background: cardBg, borderRadius: 10, textAlign: "center", cursor: "default", boxShadow: cardShadow }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: ink(0.7) }}>{w}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Coupon + total */}
            <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${ink(0.06)}` }}>
              <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                <input value={coupon} onChange={e => setCoupon(e.target.value.toUpperCase())} placeholder="Código de desconto" style={{ flex: 1, background: cardBg, border: `1px solid ${ink(0.07)}`, borderRadius: 8, padding: "9px 12px", color: textColor, fontSize: 12, fontWeight: 500, outline: "none", fontFamily: FONT }} />
                <div style={{ background: chipBg, borderRadius: 8, padding: "9px 14px", fontSize: 12, fontWeight: 600, color: ink(0.6), cursor: "pointer", flexShrink: 0 }}>Aplicar</div>
              </div>
              <div style={{ background: subBg, borderRadius: 10, padding: "13px 15px", marginBottom: 16, boxShadow: cardShadow }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: mutedText, marginBottom: 4 }}><span>Subtotal</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{displayValue}</span></div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 15, fontWeight: 700, paddingTop: 9, borderTop: `1px solid ${ink(0.06)}`, marginTop: 9, fontVariantNumeric: "tabular-nums" }}><span>Total</span><span>{displayValue}</span></div>
              </div>

              {activeTab !== "card" && (
                <>
                  {criar.isError && <p style={{ fontSize: 13, color: "#f87171", marginBottom: 8 }}>{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}

                  <div style={{ display: "flex", gap: 10 }}>
                    <div style={{ flexShrink: 0, border: `1.5px solid ${ink(0.1)}`, borderRadius: 10, padding: "12px 18px", fontSize: 14, fontWeight: 600, color: ink(0.5), cursor: "default" }}>← Voltar</div>
                    {activeTab === "pix" || activeTab === "boleto" ? (
                      <button className="completo-submit" onClick={() => criar.mutate()} disabled={criar.isPending || !nameOk || !cpfOk || !amountOk || !selectedPlanId} style={{ flex: 1, background: ACCENT, color: "#fff", borderRadius: 10, padding: 12, textAlign: "center", fontSize: 14, fontWeight: 700, cursor: "pointer", border: "none", opacity: (criar.isPending || !nameOk || !cpfOk || !amountOk || !selectedPlanId) ? 0.6 : 1, fontFamily: FONT }}>
                        {criar.isPending ? "Aguarde…" : activeTab === "boleto" ? "Gerar Boleto →" : "Confirmar Pagamento →"}
                      </button>
                    ) : (
                      <div style={{ flex: 1 }}><EmBreveBtn /></div>
                    )}
                  </div>
                  <div style={{ textAlign: "center", marginTop: 9, fontSize: 11, color: ink(0.2), display: "flex", alignItems: "center", justifyContent: "center", gap: 4 }}><Lock style={{ width: 11, height: 11 }} /> SSL · PCI DSS Nível 1 · Dados criptografados</div>
                  <SecuritySeal color={mutedText} />
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── CREATOR ─────────────────────────────────────────────────────────────────

function CreatorCheckout({
  view,
  slug,
  selectedPackIndex,
  setSelectedPackIndex,
  creatorPayMethod,
  setCreatorPayMethod,
}: {
  view: CheckoutView;
  slug: string;
  selectedPackIndex: number;
  setSelectedPackIndex: (i: number) => void;
  creatorPayMethod: "pix" | "card";
  setCreatorPayMethod: (m: "pix" | "card") => void;
}) {
  // Task 10: os "packs" agora são os planos reais do link (`view.planos`) — o preço
  // é sempre resolvido no servidor a partir do `planId` (nunca de um `amountCents`
  // solto vindo do cliente, que era a vulnerabilidade original deste template).
  const planos = view.planos;
  const selectedPlano = planos[selectedPackIndex] ?? planos[0];

  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [result, setResult] = useState<{ cobrancaId: string; qrCode: string; valor: number } | null>(null);
  const [qrImage, setQrImage] = useState("");
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showSubscribeForm, setShowSubscribeForm] = useState(false);
  const [subEmail, setSubEmail] = useState("");
  const [subName, setSubName] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [subscribing, setSubscribing] = useState(false);

  useEffect(() => {
    if (!result?.qrCode) { setQrImage(""); return; }
    let active = true;
    generateQrWithLogoDataUrl(result.qrCode, { margin: 1, width: 200 })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(""); });
    return () => { active = false; };
  }, [result?.qrCode]);

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found" || s.status === "canceled") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      planId: selectedPlano.id,
      payerName: payerName || undefined,
      payerEmail: payerEmail || undefined,
    } }),
    onSuccess: (r) => {
      if (r.method === "boleto") return;
      setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao });
      pollStatus(r.cobrancaId);
    },
  });

  const previewIds = view.previewImageUrls;
  const freePreviewIds = previewIds.slice(0, 2);
  const lockedIds = previewIds.slice(2);
  const packPrice = selectedPlano?.amountCents ? brl(selectedPlano.amountCents / 100) : "";
  const nameOk = view.fields.name !== "required" || !!payerName.trim();

  // Task 9: paleta clara/escura derivada de `view.checkoutTheme` — mesma técnica das Tasks 7/8.
  const isDark = view.checkoutTheme === "dark";
  const pageBg = isDark ? "#0f0f0f" : "#FAFAF8";
  const textColor = isDark ? "#fff" : "#0D0D0D";

  const inp: React.CSSProperties = {
    width: "100%", background: "#141414", border: "1.5px solid rgba(255,255,255,.08)",
    borderRadius: 9, padding: "10px 13px", color: "#fff", fontWeight: 500,
    fontSize: 13, fontFamily: FONT, outline: "none", boxSizing: "border-box",
  };

  return (
    <div style={{ minHeight: "100dvh", background: pageBg, color: textColor, fontFamily: FONT }}>
      <style>{`
        @keyframes pixBlink{0%,100%{opacity:1}50%{opacity:0}}
        .creator-shell { transition: box-shadow 150ms ease-out; }
        @media (min-width: 640px) {
          .creator-shell {
            max-width: 560px;
            margin: 40px auto;
            border-radius: 22px;
            overflow: hidden;
            box-shadow: 0 0 0 1px rgba(255,255,255,.08), 0 30px 70px -30px rgba(0,0,0,.6);
          }
        }
        .preview-tile, .locked-tile, .pack-opt { transition-property: box-shadow, transform, border-color; transition-duration: 150ms; transition-timing-function: ease-out; }
        .preview-tile:hover, .locked-tile:hover { transform: translateY(-2px); box-shadow: 0 10px 24px -12px rgba(0,0,0,.55); }
        .pack-opt:hover:not([data-active="true"]) { box-shadow: 0 0 0 1px rgba(255,255,255,.14); }
        .creator-unlock:active, .creator-follow:active, .creator-copy:active { transform: scale(0.96); }
        .creator-unlock, .creator-follow, .creator-copy { transition-property: transform, opacity; transition-duration: 100ms; }
      `}</style>

      <div className="creator-shell">
        {/* Banner */}
        {view.bannerImageUrl && (
          <img src={view.bannerImageUrl} alt="" style={{ width: "100%", aspectRatio: "16/5", objectFit: "cover", display: "block" }} />
        )}

        {/* Creator header */}
        <div style={{ padding: "22px 22px", background: "linear-gradient(160deg,#1a0f05,#0d0d0d)", borderBottom: "1px solid rgba(255,255,255,.06)", display: "flex", alignItems: "center", gap: 14 }}>
        {view.avatarImageUrl ? (
          <img src={view.avatarImageUrl} style={{ width: 56, height: 56, borderRadius: "50%", flexShrink: 0, border: `2px solid rgba(249,115,22,.25)`, objectFit: "cover", outline: "1px solid rgba(255,255,255,0.1)", outlineOffset: -1 }} alt="avatar" />
        ) : (
          <div style={{ width: 56, height: 56, borderRadius: "50%", flexShrink: 0, background: "linear-gradient(135deg,#3a1f0a,#1a1030)", border: "2px solid rgba(249,115,22,.25)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontWeight: 800, fontSize: 20, color: "rgba(249,155,22,.5)" }}>{((view.vitrineDisplayName || view.title)[0] ?? "C").toUpperCase()}</span>
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 17, textWrap: "balance" as const }}>{view.vitrineDisplayName || view.title}</div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,.4)", marginTop: 3, display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
            {view.vitrineRatingLabel && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                <Star style={{ width: 11, height: 11 }} fill="currentColor" /> {view.vitrineRatingLabel}
              </span>
            )}
            {view.vitrineRatingLabel && " · "}
            {view.subscriberCount} seguidores
            {view.vitrineContentLabel && ` · ${view.vitrineContentLabel}`}
          </div>
          {view.description && <div style={{ fontSize: 12, color: "rgba(255,255,255,.5)", marginTop: 5, textWrap: "pretty" as const }}>{view.description}</div>}
        </div>
        <div style={{ flexShrink: 0 }}>
          {subscribed ? (
            <span style={{ border: "1px solid #22c55e", color: "#22c55e", borderRadius: 20, padding: "7px 15px", fontSize: 12, fontWeight: 600, display: "inline-flex", alignItems: "center", gap: 4 }}><Check style={{ width: 12, height: 12 }} /> Seguindo</span>
          ) : (
            <button className="creator-follow" onClick={() => setShowSubscribeForm(true)} style={{ border: "1.5px solid rgba(255,255,255,.18)", borderRadius: 20, padding: "7px 15px", fontSize: 12, fontWeight: 600, cursor: "pointer", background: "transparent", color: "#fff", fontFamily: FONT }}>
              + Seguir
            </button>
          )}
        </div>
      </div>

      {/* Subscribe modal */}
      {showSubscribeForm && !subscribed && (
        <div style={{ position: "fixed", inset: 0, zIndex: 50, display: "flex", alignItems: "flex-end", justifyContent: "center", background: "rgba(0,0,0,.7)" }} onClick={() => setShowSubscribeForm(false)}>
          <div style={{ width: "100%", maxWidth: 440, padding: 24, background: "#1a1a1a", border: "1px solid rgba(255,255,255,.08)", borderRadius: "16px 16px 0 0" }} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 16 }}>Seguir {view.title}</h3>
            <input value={subName} onChange={e => setSubName(e.target.value)} placeholder="Seu nome (opcional)" style={{ ...inp, marginBottom: 10 }} />
            <input value={subEmail} onChange={e => setSubEmail(e.target.value)} placeholder="Seu email *" type="email" style={{ ...inp, marginBottom: 14 }} />
            <button
              disabled={!subEmail.includes("@") || subscribing}
              onClick={async () => {
                setSubscribing(true);
                try {
                  await subscribeLinkFn({ data: { linkId: view.linkId, email: subEmail, name: subName || undefined } });
                  setSubscribed(true);
                  setShowSubscribeForm(false);
                } catch { /* ignore */ } finally { setSubscribing(false); }
              }}
              style={{ background: ACCENT, color: "#fff", borderRadius: 12, padding: "12px 0", width: "100%", fontSize: 14, fontWeight: 700, border: "none", cursor: "pointer", fontFamily: FONT, opacity: !subEmail.includes("@") || subscribing ? 0.5 : 1 }}
            >
              {subscribing ? "Inscrevendo…" : "Seguir"}
            </button>
          </div>
        </div>
      )}

      <div>
        {/* Free preview */}
        {freePreviewIds.length > 0 && (
          <div style={{ padding: "18px 20px", borderBottom: "1px solid rgba(255,255,255,.06)" }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,.5)", marginBottom: 11, display: "flex", alignItems: "center", gap: 7 }}>
              <Eye style={{ width: 13, height: 13 }} /> Prévia Gratuita <span style={{ fontSize: 11, fontWeight: 400, color: "rgba(255,255,255,.25)" }}>{freePreviewIds.length} de {previewIds.length} itens</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {freePreviewIds.map((id) => (
                <div key={id} className="preview-tile" style={{ aspectRatio: "16/10", borderRadius: 10, overflow: "hidden", boxShadow: "0 0 0 1px rgba(255,255,255,.08)" }}>
                  <img src={id} alt="preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Locked grid */}
        {lockedIds.length > 0 && (
          <div style={{ padding: "18px 20px", borderBottom: "1px solid rgba(255,255,255,.06)" }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,.5)", marginBottom: 11, display: "flex", alignItems: "center", gap: 7 }}>
              <Lock style={{ width: 13, height: 13 }} /> Conteúdo Exclusivo <span style={{ fontSize: 11, fontWeight: 400, color: "rgba(255,255,255,.25)" }}>{lockedIds.length} itens bloqueados</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(lockedIds.length, 5)},1fr)`, gap: 8 }}>
              {lockedIds.map((url) => (
                <div key={url} className="locked-tile" style={{ aspectRatio: "1", borderRadius: 10, overflow: "hidden", position: "relative", boxShadow: "0 0 0 1px rgba(255,255,255,.08)" }}>
                  <img src={url} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", filter: "blur(8px)", transform: "scale(1.15)" }} />
                  <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.4)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <svg width="14" height="16" viewBox="0 0 12 14" fill="rgba(255,255,255,.7)">
                      <rect x="1.5" y="6" width="9" height="8" rx="1.5" />
                      <path d="M3.5 6V4.5a2.5 2.5 0 015 0V6" stroke="rgba(255,255,255,.7)" strokeWidth="1.3" fill="none" strokeLinecap="round" />
                    </svg>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Pack selector — Task 10: agora sobre `view.planos` (não mais "creatorPacks").
            Corte de escopo deliberado: o badge "POPULAR" (`pack.featured`) e a descrição
            por pack (`pack.description`) não existem mais em `LinkPlan`/`CheckoutViewPlano`
            — removidos aqui em vez de reinventar um substituto fora do escopo desta task. */}
        {planos.length > 1 && (
          <div style={{ padding: "18px 20px", borderBottom: "1px solid rgba(255,255,255,.06)" }}>
            <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 13 }}>Escolha seu Pack</div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(planos.length, 3)}, 1fr)`, gap: 9, marginBottom: 12 }}>
              {planos.map((plano, i) => (
                <button
                  key={plano.id}
                  className="pack-opt"
                  data-active={selectedPackIndex === i}
                  onClick={() => setSelectedPackIndex(i)}
                  style={{
                    padding: "13px 8px", border: `1.5px solid ${selectedPackIndex === i ? ACCENT : "rgba(255,255,255,.08)"}`, borderRadius: 10,
                    cursor: "pointer", textAlign: "center", background: selectedPackIndex === i ? `${ACCENT}12` : "transparent", position: "relative", fontFamily: FONT,
                    boxShadow: selectedPackIndex === i ? `0 0 0 1px ${ACCENT}33` : "0 0 0 1px rgba(255,255,255,.05)",
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,.55)", marginBottom: 4 }}>{plano.name ?? "Padrão"}</div>
                  <div style={{ fontWeight: 800, fontSize: 20, color: "#fff", fontVariantNumeric: "tabular-nums" }}>
                    {plano.priceMode === "fixed" && plano.amountCents ? brl(plano.amountCents / 100) : "Você escolhe"}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Payment section */}
        <div style={{ padding: "18px 20px" }}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 13 }}>Pagamento</div>

          {paid ? (
            <div style={{ textAlign: "center", padding: "40px 0" }}>
              <CheckCircle2 style={{ width: 56, height: 56, color: ACCENT, margin: "0 auto 14px" }} />
              <p style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Acesso desbloqueado!</p>
              <p style={{ fontSize: 13, color: "rgba(255,255,255,.4)" }}>Verifique seu email para as instruções de acesso.</p>
            </div>
          ) : result ? (
            <div>
              <div style={{ textAlign: "center", marginBottom: 12, fontSize: 13, color: "rgba(255,255,255,.5)" }}>Escaneie o QR ou copie o código PIX</div>
              {qrImage && (
                <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
                  <div style={{ background: "#fff", padding: 10, borderRadius: 10, boxShadow: "0px 0px 0px 1px rgba(0,0,0,0.05), 0px 4px 12px -4px rgba(0,0,0,0.15)" }}>
                    <img src={qrImage} alt="QR Code PIX" width={160} height={160} />
                  </div>
                </div>
              )}
              <div style={{ background: "#141414", borderRadius: 9, padding: "10px 13px", display: "flex", alignItems: "center", gap: 10, marginBottom: 10, boxShadow: "0 0 0 1px rgba(255,255,255,.07)" }}>
                <span style={{ fontFamily: "monospace", fontSize: 11, color: "rgba(255,255,255,.3)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{result.qrCode}</span>
                <button className="creator-copy" onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} style={{ background: copied ? "#22c55e" : ACCENT, color: "#fff", borderRadius: 6, padding: "5px 11px", fontSize: 11, fontWeight: 600, cursor: "pointer", flexShrink: 0, border: "none", fontFamily: FONT }}>
                  {copied ? "Copiado!" : "Copiar"}
                </button>
              </div>
              <div style={{ display: "flex", justifyContent: "center" }}>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "rgba(249,115,22,.07)", border: "1px solid rgba(249,115,22,.15)", borderRadius: 20, padding: "6px 14px" }}>
                  <div style={{ width: 7, height: 7, borderRadius: "50%", background: "#F97316", animation: "pixBlink 1.2s infinite" }} />
                  <span style={{ fontSize: 12, fontWeight: 600, color: "#F97316" }}>Aguardando · {brl(result.valor)}</span>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div style={{ marginBottom: 11 }}>
                <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: "rgba(255,255,255,.4)", marginBottom: 5 }}>E-mail para receber o acesso</label>
                <input value={payerEmail} onChange={e => setPayerEmail(e.target.value)} type="email" placeholder="seu@email.com" style={inp} />
              </div>

              {view.fields.name !== "off" && (
                <div style={{ marginBottom: 11 }}>
                  <label style={{ display: "block", fontSize: 11, fontWeight: 500, color: "rgba(255,255,255,.4)", marginBottom: 5 }}>
                    Nome {view.fields.name !== "required" && <span style={{ fontWeight: 400, color: "rgba(255,255,255,.25)" }}>(opcional)</span>}
                  </label>
                  <input value={payerName} onChange={e => setPayerName(e.target.value)} placeholder="Seu nome completo" style={inp} />
                </div>
              )}

              {/* Cartão / PIX toggle */}
              {view.acceptsCard && (
                <div style={{ display: "flex", gap: 6, marginBottom: 11 }}>
                  <button onClick={() => setCreatorPayMethod("card")} style={{ flex: 1, padding: "9px 6px", border: `2px solid ${creatorPayMethod === "card" ? ACCENT : "rgba(255,255,255,.08)"}`, borderRadius: 8, cursor: "pointer", textAlign: "center", fontSize: 12, fontWeight: 600, color: creatorPayMethod === "card" ? ACCENT : "rgba(255,255,255,.55)", background: creatorPayMethod === "card" ? `${ACCENT}12` : "transparent", transition: "all .15s", fontFamily: FONT, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
                    <CreditCard style={{ width: 13, height: 13 }} /> Cartão
                  </button>
                  <button onClick={() => setCreatorPayMethod("pix")} style={{ flex: 1, padding: "9px 6px", border: `2px solid ${creatorPayMethod === "pix" ? ACCENT : "rgba(255,255,255,.08)"}`, borderRadius: 8, cursor: "pointer", textAlign: "center", fontSize: 12, fontWeight: 600, color: creatorPayMethod === "pix" ? ACCENT : "rgba(255,255,255,.55)", background: creatorPayMethod === "pix" ? `${ACCENT}12` : "transparent", transition: "all .15s", fontFamily: FONT, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
                    <Zap style={{ width: 13, height: 13 }} /> PIX
                  </button>
                </div>
              )}

              {creatorPayMethod === "card" && view.acceptsCard && (
                <CardCheckoutForm
                  slug={slug}
                  planId={selectedPlano.id}
                  maxInstallments={view.maxInstallments}
                  amountCents={selectedPlano.priceMode === "fixed" ? selectedPlano.amountCents ?? undefined : undefined}
                  inputStyle={inp}
                />
              )}

              {(creatorPayMethod === "pix" || !view.acceptsCard) && (
                <div style={{ background: "#141414", border: "1px solid rgba(255,255,255,.07)", borderRadius: 9, padding: 14, textAlign: "center", marginBottom: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,.6)", marginBottom: 5, display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}><Zap style={{ width: 14, height: 14 }} /> Pague via PIX</div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,.35)" }}>QR Code gerado após confirmação · Acesso imediato</div>
                </div>
              )}

              {(creatorPayMethod === "pix" || !view.acceptsCard) && (
                <>
                  {criar.isError && (
                    <p style={{ fontSize: 13, color: "#f87171", marginBottom: 8 }}>{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>
                  )}
                  <button className="creator-unlock" onClick={() => criar.mutate()} disabled={criar.isPending || !payerEmail || !nameOk || !selectedPlano} style={{ background: ACCENT, color: "#fff", borderRadius: 10, padding: "14px 0", textAlign: "center", fontSize: 15, fontWeight: 800, cursor: "pointer", width: "100%", border: "none", marginBottom: 8, opacity: (criar.isPending || !payerEmail || !nameOk || !selectedPlano) ? 0.6 : 1, fontFamily: FONT, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, fontVariantNumeric: "tabular-nums" }}>
                    {criar.isPending ? "Aguarde…" : <><Unlock style={{ width: 15, height: 15 }} /> {`Desbloquear ${selectedPlano ? `${selectedPlano.name ?? "Padrão"} · ${packPrice}` : "agora"}`}</>}
                  </button>
                </>
              )}

              <div style={{ textAlign: "center", fontSize: 11, color: "rgba(255,255,255,.22)" }}>Acesso imediato · Pagamento discreto e seguro</div>
              <SecuritySeal color="rgba(255,255,255,.4)" />
            </>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

// ─── HELPERS (legacy / unused but kept) ──────────────────────────────────────

function ProductHeader({ banner, title, description }: { banner: string; title: string; description: string | null }) {
  return (
    <div>
      <div className="h-32" style={{ background: banner }} />
      <div className="px-6 pt-5">
        <h1 className="text-xl font-bold tracking-tight text-foreground">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
    </div>
  );
}

function PaymentMethodTab({ primary }: { primary: string }) {
  return (
    <div className="flex gap-2">
      <div className="flex flex-1 items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-sm font-semibold" style={{ borderColor: primary, color: primary, background: `${primary}14` }}>
        <QrCode className="h-4 w-4" /> Pix
      </div>
    </div>
  );
}

function PaymentDetailsPanel({ title, displayValue, feeMode, primary }: { title: string; displayValue: string; feeMode: "absorb" | "pass"; primary: string }) {
  return (
    <div className="lg:sticky lg:top-8 h-fit space-y-5 rounded-3xl border border-border bg-card p-6 shadow-elevated">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ background: `${primary}14`, color: primary }}>
          <Store className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Você está pagando</p>
          <p className="truncate font-semibold text-foreground">{title}</p>
        </div>
      </div>
      <div className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4">
        <p className="text-sm font-semibold text-foreground">Detalhes do pagamento</p>
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>Link de pagamento</span>
          <span className="tabular-nums">{displayValue}</span>
        </div>
        {feeMode === "pass" && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Taxa de processamento</span>
            <span>somada no Pix</span>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-border pt-3 text-base font-bold text-foreground">
          <span>Total</span>
          <span className="tabular-nums">{displayValue}</span>
        </div>
      </div>
      <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-muted-foreground">
        <ShieldCheck className="h-4 w-4" /> Pagamento 100% seguro e criptografado via LaranjaPay
      </p>
    </div>
  );
}

function Centered({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-muted/30 px-4">
      <div className="max-w-sm rounded-3xl border border-border bg-card p-8 text-center shadow-elevated">
        <h1 className="text-lg font-bold text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}
