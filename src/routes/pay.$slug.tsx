import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Loader2, Copy, Check, CheckCircle2, ShieldCheck, QrCode, Store, Lock, Eye, CreditCard, ChevronDown } from "lucide-react";
import { getCheckoutFn, criarCheckoutCobrancaFn, getCheckoutStatusFn } from "@/lib/api/payment-link.functions";
import { subscribeLinkFn } from "@/lib/api/link-subscriber.functions";
import { isValidCPF } from "@/domain/cpf";
import type { CheckoutView } from "@/services/payment-link";

export const Route = createFileRoute("/pay/$slug")({
  head: () => ({ meta: [{ title: "Pagamento — LaranjaPay" }] }),
  component: CheckoutPage,
});

const brl = (n: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);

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

  useEffect(() => {
    if (!result?.qrCode) { setQrImage(""); return; }
    let active = true;
    QRCode.toDataURL(result.qrCode, { margin: 1, width: 220 })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(""); });
    return () => { active = false; };
  }, [result?.qrCode]);

  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      payerName: payerName || undefined,
      payerEmail: payerEmail || undefined,
      payerCpf: payerCpf || undefined,
      amountCents: view?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : undefined,
      couponCode: coupon || undefined,
    } }),
    onSuccess: (r) => { setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao }); pollStatus(r.cobrancaId); },
  });

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  const [selectedPackIndex, setSelectedPackIndex] = useState(
    () => (view?.creatorPacks?.findIndex((p) => p.featured) ?? 0) >= 0
      ? (view?.creatorPacks?.findIndex((p) => p.featured) ?? 0)
      : 0,
  );
  const [creatorPayMethod, setCreatorPayMethod] = useState<"pix" | "card">("pix");

  if (isLoading) return <div className="grid min-h-dvh place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!view) return <Centered title="Link não encontrado" subtitle="Verifique o endereço e tente novamente." />;
  if (view.paused) return <Centered title="Pagamento indisponível" subtitle="Este link está pausado no momento." />;
  if (view.expired) return <Centered title="Link expirado" subtitle="Este link de pagamento não está mais ativo." />;
  if (view.exhausted) return <Centered title="Limite atingido" subtitle="Este link já atingiu o número máximo de pagamentos." />;

  if (view.checkoutTemplate === "formal") return <FormalCheckout view={view} />;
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

  const primary = view.primaryColor;
  const banner = view.bannerAssetId
    ? `center/cover url(/api/link-asset/${view.bannerAssetId})`
    : `linear-gradient(135deg, ${view.primaryColor}, ${view.accentColor})`;

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const nameOk = view.fields.name !== "required" || !!payerName.trim();
  const emailOk = view.fields.email !== "required" ? (!payerEmail || EMAIL_RE.test(payerEmail)) : (!!payerEmail && EMAIL_RE.test(payerEmail));
  const cpfOk = view.fields.cpf !== "required" ? (!payerCpf || isValidCPF(payerCpf)) : (!!payerCpf && isValidCPF(payerCpf));
  const amountOk = view.priceMode !== "open" || !!amount;
  const canSubmit = nameOk && emailOk && cpfOk && amountOk;

  const displayValue = view.priceMode === "fixed" && view.amountCents
    ? brl(view.amountCents / 100)
    : view.priceMode === "open"
      ? "Você escolhe"
      : view.amountCents
        ? brl(view.amountCents / 100)
        : "";

  const GREEN = "#22C55E";

  return (
    <div className="min-h-dvh" style={{ background: "#FAFAF8", fontFamily: "'Jost', sans-serif", color: "#0D0D0D" }}>
      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: "1px solid rgba(13,13,13,0.06)" }}>
        <span className="text-sm font-semibold tracking-tight text-zinc-800">laranjapay</span>
        <span className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "rgba(13,13,13,0.35)" }}>
          <Lock className="h-3.5 w-3.5" style={{ color: GREEN }} /> PIX
        </span>
      </div>

      <div className="mx-auto max-w-md px-6 py-10">
        {paid ? (
          <div className="grid place-items-center gap-4 py-16 text-center">
            <CheckCircle2 className="h-16 w-16" style={{ color: GREEN }} />
            <p className="text-2xl font-semibold" style={{ fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "0.04em", fontSize: "clamp(1.5rem, 5vw, 2rem)" }}>PAGAMENTO CONFIRMADO!</p>
            <p className="text-sm" style={{ color: "rgba(13,13,13,0.5)" }}>Obrigado. Você já pode fechar esta página.</p>
            {view.hasDelivery && (
              <p className="text-sm" style={{ color: "rgba(13,13,13,0.5)" }}>✉️ Seu acesso foi enviado por email.</p>
            )}
          </div>
        ) : result ? (
          <div className="space-y-6">
            {/* Price header */}
            <div>
              <p className="font-bold leading-none" style={{ fontSize: "clamp(3rem, 10vw, 5rem)", fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "-0.02em", color: "#0D0D0D" }}>{brl(result.valor)}</p>
              <div className="mt-1 h-px" style={{ background: "rgba(13,13,13,0.12)" }} />
              <p className="mt-2 text-base font-semibold">{view.title}</p>
            </div>
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-widest" style={{ color: "rgba(13,13,13,0.35)" }}>Escaneie ou copie o código PIX</p>
              {qrImage && (
                <div className="grid place-items-center py-2">
                  <img src={qrImage} alt="QR Code PIX" width={220} height={220} className="rounded-2xl bg-white p-3" style={{ border: "1px solid rgba(13,13,13,0.08)" }} />
                </div>
              )}
              <div className="rounded-xl p-4" style={{ background: "rgba(13,13,13,0.04)" }}>
                <p className="break-all font-mono text-xs" style={{ color: "rgba(13,13,13,0.6)" }}>{result.qrCode}</p>
              </div>
              <button onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold transition-all" style={{ background: copied ? GREEN : "#0D0D0D", color: copied ? "#0D0D0D" : GREEN }}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiado!" : "Copiar código PIX"}
              </button>
              <p className="flex items-center justify-center gap-2 text-xs" style={{ color: "rgba(13,13,13,0.35)" }}>
                <Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Editorial price block */}
            <div>
              <p className="font-bold leading-none" style={{ fontSize: "clamp(3rem, 10vw, 5rem)", fontFamily: "'Bebas Neue', sans-serif", letterSpacing: "-0.02em", color: "#0D0D0D" }}>{displayValue}</p>
              <div className="mt-2 h-px" style={{ background: "rgba(13,13,13,0.12)" }} />
              <p className="mt-3 text-lg font-semibold tracking-tight">{view.title}</p>
              {view.description && <p className="mt-1 text-sm" style={{ color: "rgba(13,13,13,0.5)" }}>{view.description}</p>}
            </div>

            {/* PIX badge */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold" style={{ background: `${GREEN}18`, color: GREEN }}>
                <QrCode className="h-3.5 w-3.5" /> PIX — Aprovação imediata
              </div>
            </div>

            {/* Form */}
            <div className="space-y-0">
              {view.priceMode === "open" && (
                <div className="border-b py-3" style={{ borderColor: "rgba(13,13,13,0.12)" }}>
                  <p className="mb-1 text-xs font-medium uppercase tracking-widest" style={{ color: "rgba(13,13,13,0.35)" }}>Valor</p>
                  <input id="checkout-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="R$ 0,00" className="w-full bg-transparent py-1 text-base font-medium outline-none placeholder:text-black/20" />
                </div>
              )}
              {view.fields.name !== "off" && (
                <div className="border-b py-3" style={{ borderColor: "rgba(13,13,13,0.12)" }}>
                  <p className="mb-1 text-xs font-medium uppercase tracking-widest" style={{ color: "rgba(13,13,13,0.35)" }}>Nome {view.fields.name !== "required" && <span className="normal-case tracking-normal text-black/30"> (opcional)</span>}</p>
                  <input id="checkout-name" value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="Seu nome completo" className="w-full bg-transparent py-1 text-base font-medium outline-none placeholder:text-black/20" />
                </div>
              )}
              {view.fields.email !== "off" && (
                <div className="border-b py-3" style={{ borderColor: "rgba(13,13,13,0.12)" }}>
                  <p className="mb-1 text-xs font-medium uppercase tracking-widest" style={{ color: "rgba(13,13,13,0.35)" }}>Email {view.fields.email !== "required" && <span className="normal-case tracking-normal text-black/30"> (opcional)</span>}</p>
                  <input id="checkout-email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} type="email" placeholder="seu@email.com" className="w-full bg-transparent py-1 text-base font-medium outline-none placeholder:text-black/20" />
                </div>
              )}
              {view.fields.cpf !== "off" && (
                <div className="border-b py-3" style={{ borderColor: "rgba(13,13,13,0.12)" }}>
                  <p className="mb-1 text-xs font-medium uppercase tracking-widest" style={{ color: "rgba(13,13,13,0.35)" }}>CPF {view.fields.cpf !== "required" && <span className="normal-case tracking-normal text-black/30"> (opcional)</span>}</p>
                  <input id="checkout-cpf" value={payerCpf} onChange={(e) => setPayerCpf(e.target.value)} placeholder="000.000.000-00" className="w-full bg-transparent py-1 text-base font-medium outline-none placeholder:text-black/20" />
                </div>
              )}
              <div className="border-b py-3" style={{ borderColor: "rgba(13,13,13,0.12)" }}>
                <p className="mb-1 text-xs font-medium uppercase tracking-widest" style={{ color: "rgba(13,13,13,0.35)" }}>Cupom <span className="normal-case tracking-normal text-black/30">(opcional)</span></p>
                <input id="checkout-coupon" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="CUPOM10" className="w-full bg-transparent py-1 text-base font-medium outline-none placeholder:text-black/20" />
              </div>
            </div>

            {view.feeMode === "pass" && <p className="text-xs" style={{ color: "rgba(13,13,13,0.4)" }}>A taxa de processamento será somada ao valor.</p>}
            {criar.isError && <p className="text-sm text-red-500">{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}

            <div className="space-y-3">
              <button onClick={() => criar.mutate()} disabled={criar.isPending || !canSubmit} className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold tracking-wider uppercase transition-all disabled:opacity-50" style={{ background: "#0D0D0D", color: GREEN }}>
                {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : `Pagar ${displayValue !== "Você escolhe" ? displayValue : ""} com PIX`}
              </button>
              <p className="flex items-center justify-center gap-1.5 text-xs" style={{ color: "rgba(13,13,13,0.3)" }}>
                <Lock className="h-3 w-3" /> PIX via Banco Central · Dados criptografados
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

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
  const packs = view.creatorPacks ?? [];
  const selectedPack = packs[selectedPackIndex] ?? packs[0];

  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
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
    QRCode.toDataURL(result.qrCode, { margin: 1, width: 200 })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(""); });
    return () => { active = false; };
  }, [result?.qrCode]);

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  const nameOk = view.fields.name !== "required" || !!payerName.trim();

  const criar = useMutation({
    mutationFn: () =>
      criarCheckoutCobrancaFn({
        data: {
          slug,
          payerName: payerName || undefined,
          payerEmail: payerEmail || undefined,
          amountCents: selectedPack?.priceCents,
        },
      }),
    onSuccess: (r) => {
      setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao });
      pollStatus(r.cobrancaId);
    },
  });

  const previewIds = view.previewAssetIds ?? [];
  const freePreviewIds = previewIds.slice(0, 2);
  const lockedCount = Math.max(0, previewIds.length - 2);
  // Placeholder locked grid items (blurred)
  const LOCKED_PLACEHOLDERS = 4;

  const packPrice = selectedPack ? brl(selectedPack.priceCents / 100) : "";

  return (
    <div className="min-h-dvh text-white" style={{ background: "#0a0a0a", fontFamily: "'DM Sans', sans-serif" }}>
      {/* Animated banner */}
      <div className="relative h-48 overflow-hidden" style={{ background: "linear-gradient(135deg, #1a0a2e, #0a1a2e, #2e1a0a)", animation: "meshShift 8s ease infinite alternate" }}>
        <style>{`
          @keyframes meshShift {
            0% { background-position: 0% 50%; }
            100% { background-position: 100% 50%; }
          }
          @keyframes meshMove {
            0%,100% { transform: translate(0,0) scale(1); }
            50% { transform: translate(20px, -10px) scale(1.05); }
          }
        `}</style>
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "radial-gradient(circle at 20% 50%, #FF6B35 0%, transparent 50%), radial-gradient(circle at 80% 20%, #6B35FF 0%, transparent 50%), radial-gradient(circle at 60% 80%, #35B8FF 0%, transparent 50%)", animation: "meshMove 6s ease-in-out infinite" }} />
        {/* Profile card overlapping banner bottom */}
        <div className="absolute bottom-0 left-0 right-0 translate-y-1/2 px-4">
          <div className="mx-auto max-w-md">
            <div className="flex items-end gap-4">
              {view.avatarAssetId ? (
                <img src={`/api/link-asset/${view.avatarAssetId}`} className="h-20 w-20 flex-shrink-0 rounded-full object-cover shadow-lg" style={{ border: "2px solid #FF6B35" }} alt="avatar" />
              ) : (
                <div className="grid h-20 w-20 flex-shrink-0 place-items-center rounded-full text-3xl font-bold text-white shadow-lg" style={{ border: "2px solid #FF6B35", background: "linear-gradient(135deg, #FF6B35, #FF3588)", fontFamily: "'Syne', sans-serif" }}>
                  {(view.title[0] ?? "C").toUpperCase()}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Profile info */}
      <div className="mx-auto max-w-md px-4 pt-14 pb-4">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-extrabold leading-tight" style={{ fontFamily: "'Syne', sans-serif" }}>{view.title}</h1>
            <p className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>@{view.title.toLowerCase().replace(/\s+/g, "_")}</p>
            {view.description && <p className="mt-2 text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>{view.description}</p>}
            <p className="mt-2 text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>{previewIds.length + 62} conteúdos · {view.subscriberCount ?? 847} seguidores</p>
          </div>
          <div className="flex-shrink-0">
            {subscribed ? (
              <span className="rounded-full px-4 py-2 text-sm font-semibold" style={{ border: "1px solid #22c55e", color: "#22c55e" }}>✓ Seguindo</span>
            ) : showSubscribeForm ? (
              <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: "rgba(0,0,0,0.7)" }} onClick={() => setShowSubscribeForm(false)}>
                <div className="w-full max-w-sm space-y-3 rounded-t-2xl p-6" style={{ background: "#1a1a1a", border: "1px solid rgba(255,255,255,0.08)" }} onClick={e => e.stopPropagation()}>
                  <h3 className="text-lg font-bold">Seguir {view.title}</h3>
                  <input value={subName} onChange={e => setSubName(e.target.value)} placeholder="Seu nome (opcional)" className="w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/30 focus:outline-none" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }} />
                  <input value={subEmail} onChange={e => setSubEmail(e.target.value)} placeholder="Seu email *" type="email" className="w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/30 focus:outline-none" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }} />
                  <button
                    disabled={!subEmail.includes('@') || subscribing}
                    onClick={async () => {
                      setSubscribing(true);
                      try {
                        await subscribeLinkFn({ data: { linkId: view.linkId, email: subEmail, name: subName || undefined } });
                        setSubscribed(true);
                        setShowSubscribeForm(false);
                      } catch { /* ignore */ } finally { setSubscribing(false); }
                    }}
                    className="w-full rounded-xl py-3 text-sm font-bold text-white disabled:opacity-50"
                    style={{ background: "#FF6B35" }}
                  >
                    {subscribing ? 'Inscrevendo...' : 'Seguir'}
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => setShowSubscribeForm(true)} className="rounded-full px-4 py-2 text-sm font-semibold text-white transition-all hover:bg-white/10" style={{ border: "1px solid rgba(255,255,255,0.2)" }}>
                + Seguir
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-md space-y-6 px-4 pb-10">
        {/* Free preview grid */}
        {freePreviewIds.length > 0 && (
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "rgba(255,255,255,0.4)" }}>
              <Eye className="h-3.5 w-3.5" /> PRÉVIA GRATUITA
            </p>
            <div className="grid grid-cols-2 gap-2">
              {freePreviewIds.map((id) => (
                <div key={id} className="aspect-square overflow-hidden rounded-xl">
                  <img src={`/api/link-asset/${id}`} alt="preview" className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Locked content grid */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "rgba(255,255,255,0.4)" }}>
              <Lock className="h-3.5 w-3.5" /> CONTEÚDO EXCLUSIVO
            </p>
            <span className="text-lg">🔒</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: Math.min(LOCKED_PLACEHOLDERS, lockedCount > 0 ? LOCKED_PLACEHOLDERS : previewIds.length > 0 ? 3 : 0) }).map((_, i) => (
              <div key={i} className="relative aspect-square overflow-hidden rounded-xl" style={{ background: "#1a1a1a" }}>
                {previewIds[i + 2] ? (
                  <img src={`/api/link-asset/${previewIds[i + 2]}`} alt="locked" className="h-full w-full object-cover blur-xl brightness-40" />
                ) : (
                  <div className="h-full w-full" style={{ background: `linear-gradient(135deg, #1a1a1a, #2a1a2a)` }} />
                )}
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1" style={{ background: "rgba(0,0,0,0.5)" }}>
                  <Lock className="h-5 w-5" style={{ color: "rgba(255,255,255,0.5)" }} />
                  <span className="text-center text-[9px] leading-tight px-1" style={{ color: "rgba(255,255,255,0.4)" }}>
                    {selectedPack?.label ?? "Desbloqueie"}
                  </span>
                </div>
              </div>
            ))}
          </div>
          {lockedCount > LOCKED_PLACEHOLDERS && (
            <p className="text-center text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>+ {lockedCount - LOCKED_PLACEHOLDERS} itens bloqueados</p>
          )}
        </div>

        {/* Pack selector */}
        {packs.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: "rgba(255,255,255,0.4)" }}>Escolha seu pacote</p>
            <div className="space-y-2">
              {packs.map((pack, i) => (
                <button
                  key={i}
                  onClick={() => setSelectedPackIndex(i)}
                  className="relative w-full rounded-2xl p-4 text-left transition-all"
                  style={{
                    background: selectedPackIndex === i ? "rgba(255,107,53,0.08)" : "#1a1a1a",
                    border: selectedPackIndex === i ? "1px solid #FF6B35" : "1px solid rgba(255,255,255,0.06)",
                    boxShadow: selectedPackIndex === i ? "0 0 20px rgba(255,107,53,0.15)" : "none",
                  }}
                >
                  {pack.featured && (
                    <span className="absolute -top-2.5 right-4 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-black" style={{ background: "#FF6B35" }}>
                      ⭐ MAIS POPULAR
                    </span>
                  )}
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-bold text-white">{pack.label}</p>
                      {pack.description && <p className="mt-0.5 text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>{pack.description}</p>}
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold" style={{ color: selectedPackIndex === i ? "#FF6B35" : "white", fontFamily: "'Syne', sans-serif" }}>{brl(pack.priceCents / 100)}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {paid ? (
          <div className="grid place-items-center gap-3 rounded-2xl py-10 text-center" style={{ background: "#1a1a1a", border: "1px solid rgba(255,255,255,0.06)" }}>
            <CheckCircle2 className="h-14 w-14" style={{ color: "#FF6B35" }} />
            <p className="text-lg font-bold" style={{ fontFamily: "'Syne', sans-serif" }}>Acesso desbloqueado!</p>
            <p className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Verifique seu email para as instruções de acesso.</p>
          </div>
        ) : result ? (
          <div className="space-y-4 rounded-2xl p-5" style={{ background: "#1a1a1a", border: "1px solid rgba(255,255,255,0.06)" }}>
            <p className="text-center text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>Escaneie o QR ou copie o código PIX</p>
            {qrImage && (
              <div className="grid place-items-center">
                <img src={qrImage} alt="QR Code PIX" width={200} height={200} className="rounded-2xl bg-white p-2" />
              </div>
            )}
            <div className="rounded-xl p-3" style={{ background: "rgba(0,0,0,0.4)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <p className="break-all font-mono text-xs" style={{ color: "rgba(255,255,255,0.6)" }}>{result.qrCode}</p>
            </div>
            <button
              onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white transition-all"
              style={{ background: copied ? "#22c55e" : "#FF6B35", boxShadow: "0 4px 20px rgba(255,107,53,0.3)" }}
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copiado!" : "Copiar código PIX"}
            </button>
            <p className="flex items-center justify-center gap-2 text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>
              <Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento ({brl(result.valor)})
            </p>
          </div>
        ) : (
          <div className="space-y-4 rounded-2xl p-5" style={{ background: "#1a1a1a", border: "1px solid rgba(255,255,255,0.06)" }}>
            {view.fields.name !== "off" && (
              <label className="block text-sm font-medium" style={{ color: "rgba(255,255,255,0.7)" }} htmlFor="creator-name">
                Nome {view.fields.name === "required" ? "*" : <span style={{ color: "rgba(255,255,255,0.3)", fontWeight: 400 }}>(opcional)</span>}
                <input
                  id="creator-name"
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  placeholder="Seu nome completo"
                  className="mt-1.5 w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none"
                  style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
                />
              </label>
            )}
            <label className="block text-sm font-medium" style={{ color: "rgba(255,255,255,0.7)" }} htmlFor="creator-email">
              Email para acesso
              <input
                id="creator-email"
                value={payerEmail}
                onChange={(e) => setPayerEmail(e.target.value)}
                type="email"
                placeholder="seu@email.com"
                className="mt-1.5 w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none"
                style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
              />
            </label>

            {/* PIX / Card toggle */}
            <div className="flex gap-2">
              <button
                onClick={() => setCreatorPayMethod("pix")}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-all"
                style={creatorPayMethod === "pix"
                  ? { background: "rgba(255,107,53,0.12)", border: "1px solid #FF6B35", color: "#FF6B35" }
                  : { background: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.4)" }}
              >
                <QrCode className="h-4 w-4" /> PIX
              </button>
              <button
                onClick={() => setCreatorPayMethod("card")}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-all"
                style={creatorPayMethod === "card"
                  ? { background: "rgba(255,107,53,0.12)", border: "1px solid #FF6B35", color: "#FF6B35" }
                  : { background: "transparent", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.4)" }}
              >
                <CreditCard className="h-4 w-4" /> Cartão
              </button>
            </div>

            {creatorPayMethod === "card" && (
              <div className="space-y-2">
                <input
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value.replace(/\D/g, "").slice(0, 16))}
                  inputMode="numeric"
                  placeholder="Número do cartão"
                  className="w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none"
                  style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
                />
                <div className="flex gap-2">
                  <input
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(e.target.value)}
                    placeholder="MM/AA"
                    className="flex-1 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none"
                    style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
                  />
                  <input
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, "").slice(0, 4))}
                    inputMode="numeric"
                    placeholder="CVV"
                    className="w-24 rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none"
                    style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
                  />
                </div>
              </div>
            )}

            {criar.isError && (
              <p className="text-sm" style={{ color: "#f87171" }}>
                {(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}
              </p>
            )}

            <button
              onClick={() => criar.mutate()}
              disabled={criar.isPending || !payerEmail || !nameOk}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold text-white transition-all disabled:opacity-60"
              style={{ background: "#FF6B35", boxShadow: "0 8px 30px rgba(255,107,53,0.4)" }}
            >
              {criar.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  {selectedPack ? `Desbloquear ${selectedPack.label} · ${packPrice}` : "Desbloquear agora"}
                </>
              )}
            </button>
            <p className="text-center text-xs" style={{ color: "rgba(255,255,255,0.2)" }}>
              Acesso imediato · Pagamento discreto e seguro
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function FormalCheckout({ view }: { view: CheckoutView }) {
  const { slug } = Route.useParams();
  const primary = view.primaryColor;

  const [activeMethod, setActiveMethod] = useState<"pix" | "card">("pix");
  const [payerName, setPayerName] = useState("");
  const [payerEmail, setPayerEmail] = useState("");
  const [payerCpf, setPayerCpf] = useState("");
  const [coupon, setCoupon] = useState("");
  const [result, setResult] = useState<{ cobrancaId: string; qrCode: string; valor: number } | null>(null);
  const [qrImage, setQrImage] = useState("");
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!result?.qrCode) { setQrImage(""); return; }
    let active = true;
    QRCode.toDataURL(result.qrCode, { margin: 1, width: 220 })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(""); });
    return () => { active = false; };
  }, [result?.qrCode]);

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      payerName: payerName || undefined,
      payerEmail: payerEmail || undefined,
      payerCpf: payerCpf || undefined,
      couponCode: coupon || undefined,
    } }),
    onSuccess: (r) => { setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao }); pollStatus(r.cobrancaId); },
  });

  const displayValue = view.priceMode === "fixed" && view.amountCents
    ? brl(view.amountCents / 100)
    : view.amountCents ? brl(view.amountCents / 100) : "—";

  const nameOk = view.fields.name !== "required" || !!payerName.trim();

  const GOLD = "#C9A96E";
  const NAVY = "#0B1426";
  const CARD_BG = "#162040";

  return (
    <div className="min-h-dvh text-white" style={{ background: NAVY, backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 39px, rgba(201,169,110,0.03) 39px, rgba(201,169,110,0.03) 40px)", fontFamily: "'Figtree', sans-serif" }}>
      {/* Top bar */}
      <div className="px-6 py-4" style={{ borderBottom: `1px solid rgba(201,169,110,0.15)`, background: "rgba(22,32,64,0.8)", backdropFilter: "blur(12px)" }}>
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xl font-semibold tracking-widest" style={{ color: GOLD, fontFamily: "'Cormorant Garamond', serif", letterSpacing: "0.15em" }}>◈ LaranjaPay</span>
          </div>
          <span className="flex items-center gap-1.5 text-xs font-medium tracking-wider uppercase" style={{ color: "rgba(201,169,110,0.6)" }}>
            <ShieldCheck className="h-3.5 w-3.5" /> Checkout Seguro
          </span>
        </div>
      </div>

      {/* 2-column body */}
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
          {/* Left column — order summary */}
          <div className="space-y-6">
            <div className="rounded-2xl p-6 space-y-6" style={{ background: CARD_BG, border: `1px solid rgba(201,169,110,0.12)` }}>
              <h2 className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: "rgba(201,169,110,0.5)" }}>Resumo do Pedido</h2>
              <div style={{ borderBottom: `1px solid rgba(201,169,110,0.1)`, paddingBottom: "1.5rem" }}>
                <div className="flex gap-4">
                  <div className="h-16 w-16 flex-shrink-0 rounded-xl" style={{ background: `linear-gradient(135deg, rgba(201,169,110,0.15), rgba(201,169,110,0.05))`, border: `1px solid rgba(201,169,110,0.2)` }} />
                  <div>
                    <p className="text-base font-semibold text-white" style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "1.1rem" }}>{view.title}</p>
                    {view.description && <p className="mt-1 text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>{view.description.length > 80 ? `${view.description.slice(0, 80)}…` : view.description}</p>}
                  </div>
                </div>
              </div>
              <div className="space-y-3">
                <div className="flex justify-between text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>
                  <span>Subtotal</span>
                  <span>{displayValue}</span>
                </div>
                {view.feeMode === "pass" && (
                  <div className="flex justify-between text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>
                    <span>Taxa de processamento</span>
                    <span>inclusa no Pix</span>
                  </div>
                )}
                <div className="flex justify-between pt-3 text-base font-semibold" style={{ borderTop: `1px solid ${GOLD}30`, color: GOLD }}>
                  <span>TOTAL</span>
                  <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "1.2rem" }}>{displayValue}</span>
                </div>
              </div>
              {/* Trust list */}
              <div className="space-y-2 pt-2" style={{ borderTop: `1px solid rgba(201,169,110,0.08)` }}>
                {["SSL/TLS 256-bit", "Proteção ao comprador", "Suporte prioritário"].map((t) => (
                  <p key={t} className="flex items-center gap-2 text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>
                    <span style={{ color: GOLD }}>✓</span> {t}
                  </p>
                ))}
              </div>
            </div>
          </div>

          {/* Right column — payment form */}
          <div className="space-y-5">
            {paid ? (
              <div className="grid place-items-center gap-4 rounded-2xl py-14 text-center" style={{ background: CARD_BG, border: `1px solid rgba(201,169,110,0.12)` }}>
                <CheckCircle2 className="h-14 w-14" style={{ color: GOLD }} />
                <p className="text-xl font-semibold" style={{ fontFamily: "'Cormorant Garamond', serif" }}>Pagamento confirmado!</p>
                <p className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Obrigado. Você já pode fechar esta página.</p>
              </div>
            ) : result ? (
              <div className="space-y-4 rounded-2xl p-6" style={{ background: CARD_BG, border: `1px solid rgba(201,169,110,0.12)` }}>
                <p className="font-semibold" style={{ fontFamily: "'Cormorant Garamond', serif" }}>PIX — Aguardando pagamento</p>
                <p className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Escaneie o QR ou copie o código PIX</p>
                {qrImage && (
                  <div className="grid place-items-center">
                    <img src={qrImage} alt="QR Code PIX" width={220} height={220} className="rounded-xl bg-white p-2" />
                  </div>
                )}
                <div className="rounded-xl p-4" style={{ background: "rgba(0,0,0,0.3)", border: `1px solid rgba(201,169,110,0.1)` }}>
                  <p className="break-all font-mono text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>{result.qrCode}</p>
                </div>
                <button onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition-all" style={{ background: GOLD, color: NAVY, letterSpacing: "0.05em" }}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiado!" : "Copiar código PIX"}
                </button>
                <p className="flex items-center justify-center gap-2 text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>
                  <Loader2 className="h-3 w-3 animate-spin" /> Aguardando ({brl(result.valor)})
                </p>
              </div>
            ) : (
              <div className="rounded-2xl p-6 space-y-5" style={{ background: CARD_BG, border: `1px solid rgba(201,169,110,0.12)` }}>
                <h3 className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: "rgba(201,169,110,0.5)" }}>Pagamento</h3>

                {/* PIX / Card tabs */}
                <div className="flex gap-2">
                  <button onClick={() => setActiveMethod("pix")} className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition-all" style={activeMethod === "pix" ? { background: `${GOLD}15`, border: `1px solid ${GOLD}60`, color: GOLD } : { background: "transparent", border: `1px solid rgba(255,255,255,0.08)`, color: "rgba(255,255,255,0.35)" }}>
                    <QrCode className="h-4 w-4" /> PIX
                  </button>
                  <button onClick={() => setActiveMethod("card")} className="flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium transition-all" style={activeMethod === "card" ? { background: `${GOLD}15`, border: `1px solid ${GOLD}60`, color: GOLD } : { background: "transparent", border: `1px solid rgba(255,255,255,0.08)`, color: "rgba(255,255,255,0.35)" }}>
                    <CreditCard className="h-4 w-4" /> Cartão
                  </button>
                </div>

                {activeMethod === "pix" ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      {view.fields.name !== "off" && (
                        <label className="col-span-2 block text-xs font-medium tracking-wide" style={{ color: "rgba(201,169,110,0.6)" }} htmlFor="formal-name">
                          Nome Completo {view.fields.name === "required" ? "*" : <span style={{ color: "rgba(255,255,255,0.25)", fontWeight: 400 }}>(opcional)</span>}
                          <input id="formal-name" value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="João Silva" className="mt-1.5 w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid rgba(255,255,255,0.08)` }} />
                        </label>
                      )}
                      <label className="col-span-2 block text-xs font-medium tracking-wide" style={{ color: "rgba(201,169,110,0.6)" }} htmlFor="formal-email">
                        Email
                        <input id="formal-email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} type="email" placeholder="joao@email.com" className="mt-1.5 w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid rgba(255,255,255,0.08)` }} />
                      </label>
                      {view.fields.cpf !== "off" && (
                        <label className="col-span-2 block text-xs font-medium tracking-wide" style={{ color: "rgba(201,169,110,0.6)" }} htmlFor="formal-cpf">
                          CPF
                          <input id="formal-cpf" value={payerCpf} onChange={(e) => setPayerCpf(e.target.value)} placeholder="000.000.000-00" className="mt-1.5 w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid rgba(255,255,255,0.08)` }} />
                        </label>
                      )}
                    </div>
                    <input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Código de desconto (opcional)" className="w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid rgba(255,255,255,0.08)` }} />
                    {criar.isError && <p className="text-sm" style={{ color: "#f87171" }}>{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}
                    <button onClick={() => criar.mutate()} disabled={criar.isPending || !nameOk} className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-semibold tracking-widest uppercase transition-all disabled:opacity-60" style={{ background: GOLD, color: NAVY, letterSpacing: "0.1em" }}>
                      {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirmar Pagamento"}
                    </button>
                    <p className="flex items-center justify-center gap-1.5 text-xs" style={{ color: "rgba(255,255,255,0.2)" }}>
                      <ShieldCheck className="h-3.5 w-3.5" /> Ambiente seguro e criptografado
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="relative">
                      <label className="block text-xs font-medium tracking-wide" style={{ color: "rgba(201,169,110,0.6)" }} htmlFor="formal-card-number">Número do Cartão</label>
                      <input id="formal-card-number" inputMode="numeric" placeholder="0000 0000 0000 0000" className="mt-1.5 w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid rgba(255,255,255,0.08)` }} />
                      <span className="absolute right-3 top-8 text-[10px] font-bold" style={{ color: "rgba(201,169,110,0.4)" }}>VISA · MC</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium tracking-wide" style={{ color: "rgba(201,169,110,0.6)" }} htmlFor="formal-card-expiry">Validade</label>
                        <input id="formal-card-expiry" placeholder="MM/AA" className="mt-1.5 w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid rgba(255,255,255,0.08)` }} />
                      </div>
                      <div>
                        <label className="block text-xs font-medium tracking-wide" style={{ color: "rgba(201,169,110,0.6)" }} htmlFor="formal-card-cvv">CVV</label>
                        <input id="formal-card-cvv" inputMode="numeric" placeholder="123" className="mt-1.5 w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid rgba(255,255,255,0.08)` }} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium tracking-wide" style={{ color: "rgba(201,169,110,0.6)" }} htmlFor="formal-card-holder">Nome no Cartão</label>
                      <input id="formal-card-holder" placeholder="JOAO SILVA" className="mt-1.5 w-full rounded-xl px-4 py-3 text-sm text-white placeholder:text-white/20 focus:outline-none" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid rgba(255,255,255,0.08)` }} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium tracking-wide" style={{ color: "rgba(201,169,110,0.6)" }} htmlFor="formal-installments">Parcelamento</label>
                      <select id="formal-installments" className="mt-1.5 w-full rounded-xl px-4 py-3 text-sm text-white focus:outline-none" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid rgba(255,255,255,0.08)` }}>
                        <option>1x sem juros</option>
                        <option>2x sem juros</option>
                        <option>3x sem juros</option>
                      </select>
                    </div>
                    <button disabled className="flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl py-4 text-sm font-semibold uppercase tracking-widest opacity-50" style={{ background: GOLD, color: NAVY }}>
                      Cartão em breve
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function CompletoCheckout({ view }: { view: CheckoutView }) {
  const { slug } = Route.useParams();
  const primary = view.primaryColor;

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

  useEffect(() => {
    if (!result?.qrCode) { setQrImage(""); return; }
    let active = true;
    QRCode.toDataURL(result.qrCode, { margin: 1, width: 220 })
      .then((url) => { if (active) setQrImage(url); })
      .catch(() => { if (active) setQrImage(""); });
    return () => { active = false; };
  }, [result?.qrCode]);

  const pollStatus = (cobrancaId: string) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({ data: { cobrancaId } });
      if (s.status === "paid") { setPaid(true); clearInterval(iv); }
      if (s.status === "expired" || s.status === "not_found") clearInterval(iv);
    }, 3000);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1000);
  };

  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({ data: {
      slug,
      payerName: payerName || undefined,
      payerEmail: payerEmail || undefined,
      payerCpf: payerCpf || undefined,
      couponCode: coupon || undefined,
    } }),
    onSuccess: (r) => { setResult({ cobrancaId: r.cobrancaId, qrCode: r.qrCode, valor: r.valorExibicao }); pollStatus(r.cobrancaId); },
  });

  const displayValue = view.priceMode === "fixed" && view.amountCents
    ? brl(view.amountCents / 100)
    : view.amountCents ? brl(view.amountCents / 100) : "—";

  const nameOk = view.fields.name !== "required" || !!payerName.trim();

  const cobrancaIdShort = result?.cobrancaId.slice(-6).toUpperCase() ?? "";

  const steps = ["Carrinho", "Dados", "Pagamento", "Confirmação"] as const;
  const activeStepIdx = 2;

  const payTabs = [
    { id: "pix" as const, label: "⚡ PIX" },
    { id: "card" as const, label: "💳 Cartão" },
    { id: "boleto" as const, label: "📄 Boleto" },
    { id: "wallet" as const, label: "💰 Wallet" },
  ];

  const INDIGO = "#6366F1";

  return (
    <div className="flex min-h-dvh flex-col" style={{ background: "#FFFFFF", fontFamily: "'Plus Jakarta Sans', sans-serif", color: "#09090b" }}>
      {/* Header */}
      <div className="px-6 py-4" style={{ borderBottom: "1px solid #F4F4F5" }}>
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg" style={{ background: INDIGO }} />
            <span className="font-semibold text-sm text-zinc-800">{view.title}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "#71717a" }}>
            <Lock className="h-3.5 w-3.5" style={{ color: INDIGO }} /> Checkout seguro
            {cobrancaIdShort && <span className="ml-3 text-zinc-400">#{cobrancaIdShort}</span>}
          </div>
        </div>
      </div>

      {/* Step progress */}
      <div className="px-6 py-4" style={{ borderBottom: "1px solid #F4F4F5" }}>
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center gap-0">
            {steps.map((step, i) => (
              <div key={step} className="flex items-center">
                <div className="flex flex-col items-center gap-1">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-all" style={i < activeStepIdx ? { background: "#22c55e", color: "white" } : i === activeStepIdx ? { background: INDIGO, color: "white" } : { background: "#F4F4F5", color: "#a1a1aa" }}>
                    {i < activeStepIdx ? "✓" : i + 1}
                  </div>
                  <span className="text-[10px] font-medium whitespace-nowrap" style={{ color: i === activeStepIdx ? INDIGO : i < activeStepIdx ? "#22c55e" : "#a1a1aa" }}>{step}</span>
                </div>
                {i < steps.length - 1 && <div className="mx-1 mb-4 h-px w-6 sm:w-12" style={{ background: i < activeStepIdx ? "#22c55e" : "#E4E4E7" }} />}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Collapsible order summary */}
      <button onClick={() => setShowSummary((v) => !v)} className="w-full px-6 py-3.5 text-left transition-colors hover:bg-zinc-50" style={{ borderBottom: "1px solid #F4F4F5", background: showSummary ? "#FAFAFA" : "white" }}>
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-medium text-zinc-700">
            {showSummary ? "Ocultar" : "Ver"} resumo do pedido
            <ChevronDown className={`h-4 w-4 transition-transform text-zinc-400 ${showSummary ? "rotate-180" : ""}`} />
          </span>
          <span className="text-sm font-bold" style={{ color: INDIGO }}>{displayValue}</span>
        </div>
        {showSummary && (
          <div className="mx-auto mt-4 max-w-2xl flex items-center gap-3">
            <div className="h-12 w-12 flex-shrink-0 rounded-xl" style={{ background: `${INDIGO}12` }} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-800">{view.title}</p>
              {view.description && <p className="text-xs text-zinc-500">{view.description.length > 70 ? `${view.description.slice(0, 70)}…` : view.description}</p>}
            </div>
            <div className="ml-auto text-sm font-bold text-zinc-900 flex-shrink-0">{displayValue}</div>
          </div>
        )}
      </button>

      <div className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 space-y-5">
        {paid ? (
          <div className="grid place-items-center gap-4 rounded-2xl border border-zinc-100 bg-white py-14 text-center shadow-sm">
            <div className="grid h-16 w-16 place-items-center rounded-full" style={{ background: "#f0fdf4" }}>
              <CheckCircle2 className="h-10 w-10" style={{ color: "#22c55e" }} />
            </div>
            <p className="text-xl font-bold text-zinc-900">Pagamento confirmado!</p>
            <p className="text-sm text-zinc-500">Obrigado. Você já pode fechar esta página.</p>
          </div>
        ) : result ? (
          <div className="space-y-4 rounded-2xl border border-zinc-100 bg-white p-6 shadow-sm">
            <p className="font-semibold text-zinc-800">PIX — Aguardando pagamento</p>
            <p className="text-sm text-zinc-500">Escaneie o QR ou copie o código PIX</p>
            {qrImage && (
              <div className="grid place-items-center">
                <img src={qrImage} alt="QR Code PIX" width={220} height={220} className="rounded-2xl border border-zinc-100 bg-white p-2" />
              </div>
            )}
            <div className="rounded-xl p-4" style={{ background: "#F4F4F5" }}>
              <p className="break-all font-mono text-xs text-zinc-600">{result.qrCode}</p>
            </div>
            <button onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold text-white transition-all" style={{ background: copied ? "#22c55e" : INDIGO }}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiado!" : "Copiar código PIX"}
            </button>
            <p className="flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento ({brl(result.valor)})
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-zinc-100 bg-white overflow-hidden shadow-sm">
            {/* Payment method pill tabs */}
            <div className="flex gap-1.5 p-4" style={{ borderBottom: "1px solid #F4F4F5" }}>
              {payTabs.map(({ id, label }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className="rounded-full px-4 py-1.5 text-xs font-semibold transition-all"
                  style={activeTab === id
                    ? { background: INDIGO, color: "white" }
                    : { background: "#F4F4F5", color: "#71717a" }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-6 space-y-4">
              {activeTab === "pix" && (
                <>
                  <div className="space-y-3">
                    {view.fields.name !== "off" && (
                      <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider" htmlFor="completo-name">
                        Nome {view.fields.name === "required" ? "*" : <span className="font-normal text-zinc-400 normal-case tracking-normal">(opcional)</span>}
                        <input id="completo-name" value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="João Silva" className="mt-1.5 block w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-300 focus:outline-none focus:ring-2 focus:border-indigo-500" style={{ ["--tw-ring-color" as string]: `${INDIGO}33` }} />
                      </label>
                    )}
                    <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider" htmlFor="completo-email">
                      Email
                      <input id="completo-email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} type="email" placeholder="joao@email.com" className="mt-1.5 block w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-300 focus:outline-none focus:ring-2 focus:border-indigo-500" style={{ ["--tw-ring-color" as string]: `${INDIGO}33` }} />
                    </label>
                    {view.fields.cpf !== "off" && (
                      <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider" htmlFor="completo-cpf">
                        CPF {view.fields.cpf === "required" ? "*" : <span className="font-normal text-zinc-400 normal-case tracking-normal">(opcional)</span>}
                        <input id="completo-cpf" value={payerCpf} onChange={(e) => setPayerCpf(e.target.value)} placeholder="000.000.000-00" className="mt-1.5 block w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-300 focus:outline-none focus:ring-2 focus:border-indigo-500" style={{ ["--tw-ring-color" as string]: `${INDIGO}33` }} />
                      </label>
                    )}
                    <input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Cupom de desconto (opcional)" className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-300 focus:outline-none" />
                  </div>

                  {/* Price summary */}
                  <div className="rounded-xl p-4 space-y-2" style={{ background: "#FAFAFA" }}>
                    <div className="flex justify-between text-sm text-zinc-500">
                      <span>Subtotal</span>
                      <span>{displayValue}</span>
                    </div>
                    <div className="flex justify-between pt-2 text-sm font-bold text-zinc-900" style={{ borderTop: "1px solid #E4E4E7" }}>
                      <span>Total</span>
                      <span>{displayValue}</span>
                    </div>
                  </div>

                  {criar.isError && <p className="text-sm text-red-500">{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}

                  <button onClick={() => criar.mutate()} disabled={criar.isPending || !nameOk} className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-semibold text-white tracking-wide transition-all disabled:opacity-60" style={{ background: criar.isPending ? INDIGO : INDIGO, boxShadow: `0 4px 14px ${INDIGO}40` }}>
                    {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Continuar →"}
                  </button>
                </>
              )}

              {activeTab === "card" && (
                <div className="space-y-3">
                  <input inputMode="numeric" placeholder="Número do cartão" className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-300 focus:outline-none" />
                  <div className="grid grid-cols-2 gap-3">
                    <input placeholder="MM/AA" className="rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-300 focus:outline-none" />
                    <input inputMode="numeric" placeholder="CVV" className="rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-300 focus:outline-none" />
                  </div>
                  <input placeholder="Nome no cartão" className="w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 placeholder:text-zinc-300 focus:outline-none" />
                  <button disabled className="w-full cursor-not-allowed rounded-xl py-3.5 text-sm font-semibold text-white opacity-50" style={{ background: INDIGO }}>
                    Cartão em breve
                  </button>
                </div>
              )}

              {activeTab === "boleto" && (
                <div className="grid place-items-center gap-3 py-10 text-center">
                  <div className="grid h-14 w-14 place-items-center rounded-2xl text-2xl" style={{ background: "#F4F4F5" }}>📄</div>
                  <p className="font-semibold text-zinc-700">Boleto disponível em breve</p>
                  <p className="text-xs text-zinc-400">Estamos trabalhando para adicionar esta opção.</p>
                </div>
              )}

              {activeTab === "wallet" && (
                <div className="grid place-items-center gap-3 py-10 text-center">
                  <div className="grid h-14 w-14 place-items-center rounded-2xl text-2xl" style={{ background: "#F4F4F5" }}>💰</div>
                  <p className="font-semibold text-zinc-700">Wallet disponível em breve</p>
                  <p className="text-xs text-zinc-400">Estamos trabalhando para adicionar esta opção.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="py-4 text-center text-xs text-zinc-400" style={{ borderTop: "1px solid #F4F4F5" }}>
        🔒 SSL · PCI DSS Nível 1 · Dados criptografados
      </div>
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
