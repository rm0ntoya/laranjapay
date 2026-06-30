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

  return (
    <div className="min-h-dvh bg-muted/30 px-4 py-8">
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        {/* Coluna esquerda: conteúdo de pagamento */}
        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-elevated">
          <ProductHeader banner={banner} title={view.title} description={view.description} />

          <div className="space-y-5 p-6">
            {paid ? (
              <div className="grid place-items-center gap-3 py-8 text-center">
                <CheckCircle2 className="h-14 w-14" style={{ color: primary }} />
                <p className="text-lg font-bold text-foreground">Pagamento confirmado!</p>
                <p className="text-sm text-muted-foreground">Obrigado. Você já pode fechar esta página.</p>
                {view.hasDelivery && (
                  <p className="text-sm text-muted-foreground mt-2">
                    ✉️ Seu acesso foi enviado por email. Verifique sua caixa de entrada.
                  </p>
                )}
              </div>
            ) : result ? (
              <div className="space-y-4">
                <PaymentMethodTab primary={primary} />
                <p className="text-center text-sm text-muted-foreground">Escaneie o QR ou copie o código PIX</p>
                {qrImage && (
                  <div className="grid place-items-center">
                    <img src={qrImage} alt="QR Code PIX" width={220} height={220} className="rounded-2xl border border-border bg-white p-2" />
                  </div>
                )}
                <div className="rounded-2xl border border-border bg-background p-4">
                  <p className="break-all font-mono text-xs text-foreground">{result.qrCode}</p>
                </div>
                <button onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white" style={{ background: primary }}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiado!" : "Copiar código PIX"}
                </button>
                <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento ({brl(result.valor)})</p>
              </div>
            ) : (
              <div className="space-y-4">
                <PaymentMethodTab primary={primary} />

                <div className="space-y-3">
                  {view.priceMode === "open" && (
                    <label className="block text-sm font-medium text-foreground" htmlFor="checkout-amount">
                      Valor
                      <input id="checkout-amount" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="R$ 0,00" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
                    </label>
                  )}
                  {view.fields.name !== "off" && (
                    <label className="block text-sm font-medium text-foreground" htmlFor="checkout-name">
                      Nome {view.fields.name === "required" ? "*" : <span className="font-normal text-muted-foreground">(opcional)</span>}
                      <input id="checkout-name" value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="Seu nome completo" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
                    </label>
                  )}
                  {view.fields.email !== "off" && (
                    <label className="block text-sm font-medium text-foreground" htmlFor="checkout-email">
                      Email {view.fields.email === "required" ? "*" : <span className="font-normal text-muted-foreground">(opcional)</span>}
                      <input id="checkout-email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} type="email" placeholder="seu@email.com" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
                    </label>
                  )}
                  {view.fields.cpf !== "off" && (
                    <label className="block text-sm font-medium text-foreground" htmlFor="checkout-cpf">
                      CPF {view.fields.cpf === "required" ? "*" : <span className="font-normal text-muted-foreground">(opcional)</span>}
                      <input id="checkout-cpf" value={payerCpf} onChange={(e) => setPayerCpf(e.target.value)} placeholder="000.000.000-00" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
                    </label>
                  )}
                  <label className="block text-sm font-medium text-foreground" htmlFor="checkout-coupon">
                    Cupom de desconto <span className="font-normal text-muted-foreground">(opcional)</span>
                    <input id="checkout-coupon" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="CUPOM10" className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" />
                  </label>
                  {view.feeMode === "pass" && <p className="text-xs text-muted-foreground">A taxa de processamento será somada ao valor.</p>}
                </div>

                {criar.isError && <p className="text-sm text-destructive">{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}

                <button onClick={() => criar.mutate()} disabled={criar.isPending || !canSubmit} className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold text-white shadow-md disabled:opacity-60" style={{ background: primary }}>
                  {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Pagar com Pix"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Coluna direita: detalhes do pagamento (sticky; topo no mobile) */}
        <div className="order-first lg:order-none">
          <PaymentDetailsPanel title={view.title} displayValue={displayValue} feeMode={view.feeMode} primary={primary} />
        </div>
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
    <div className="min-h-dvh bg-[#0f0f0f] text-white">
      {/* Dark profile header */}
      <div className="bg-[#1a1a1a] px-4 py-8">
        <div className="mx-auto max-w-md">
          <div className="flex flex-col items-center gap-3 text-center">
            {view.avatarAssetId ? (
              <img src={`/api/link-asset/${view.avatarAssetId}`} className="h-20 w-20 rounded-full border-2 border-white/20 object-cover shadow-lg" alt="avatar" />
            ) : (
              <div className="grid h-20 w-20 place-items-center rounded-full border-2 border-white/20 bg-gradient-to-br from-purple-500 to-pink-500 text-3xl font-bold text-white shadow-lg flex-shrink-0">
                {(view.title[0] ?? "C").toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-lg font-bold">@{view.title.toLowerCase().replace(/\s+/g, "_")}</p>
              {view.description && (
                <p className="mt-1 text-sm text-gray-400">{view.description}</p>
              )}
            </div>
            <div className="flex gap-6 text-center text-sm">
              <div>
                <p className="font-bold text-white">{previewIds.length + 62}</p>
                <p className="text-gray-500">posts</p>
              </div>
              <div>
                <p className="font-bold text-white">{view.subscriberCount ?? 0}</p>
                <p className="text-gray-500">seguidores</p>
              </div>
            </div>
            {subscribed ? (
              <span className="border border-green-400 text-green-400 rounded-full px-4 py-2 text-sm font-semibold">✓ Seguindo</span>
            ) : showSubscribeForm ? (
              <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60" onClick={() => setShowSubscribeForm(false)}>
                <div className="bg-white rounded-t-2xl p-6 w-full max-w-sm space-y-3" onClick={e => e.stopPropagation()}>
                  <h3 className="text-lg font-bold text-foreground">Seguir {view.title}</h3>
                  <input value={subName} onChange={e => setSubName(e.target.value)} placeholder="Seu nome (opcional)" className="w-full rounded-xl border border-border px-4 py-3 text-sm" />
                  <input value={subEmail} onChange={e => setSubEmail(e.target.value)} placeholder="Seu email *" type="email" className="w-full rounded-xl border border-border px-4 py-3 text-sm" />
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
                    className="w-full rounded-xl bg-gray-900 text-white py-3 font-bold text-sm disabled:opacity-50"
                  >
                    {subscribing ? 'Inscrevendo...' : 'Seguir'}
                  </button>
                </div>
              </div>
            ) : (
              <button onClick={() => setShowSubscribeForm(true)} className="border border-white/30 rounded-full px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">
                + Seguir
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-md space-y-6 px-4 py-6">
        {/* Free preview grid */}
        {freePreviewIds.length > 0 && (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm text-gray-400">
              <Eye className="h-4 w-4" />
              Prévia Gratuita · {freePreviewIds.length} de {previewIds.length} itens
            </p>
            <div className="grid grid-cols-2 gap-2">
              {freePreviewIds.map((id) => (
                <div key={id} className="aspect-square overflow-hidden rounded-xl">
                  <img
                    src={`/api/link-asset/${id}`}
                    alt="preview"
                    className="h-full w-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Locked content grid */}
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm text-gray-400">
            <Lock className="h-4 w-4" /> Conteúdo exclusivo
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {Array.from({ length: Math.min(LOCKED_PLACEHOLDERS, lockedCount > 0 ? LOCKED_PLACEHOLDERS : previewIds.length > 0 ? 4 : 0) }).map((_, i) => (
              <div
                key={i}
                className="relative aspect-square overflow-hidden rounded-lg bg-gray-800"
              >
                {previewIds[i + 2] ? (
                  <img
                    src={`/api/link-asset/${previewIds[i + 2]}`}
                    alt="locked"
                    className="h-full w-full object-cover blur-lg brightness-50"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-gray-700 to-gray-900" />
                )}
                <div className="absolute inset-0 grid place-items-center">
                  <Lock className="h-5 w-5 text-white/70" />
                </div>
              </div>
            ))}
            {lockedCount > LOCKED_PLACEHOLDERS && (
              <div className="aspect-square rounded-lg bg-gray-800 grid place-items-center text-sm font-bold text-white/80">
                +{lockedCount - LOCKED_PLACEHOLDERS}
              </div>
            )}
          </div>
        </div>

        {paid ? (
          <div className="grid place-items-center gap-3 rounded-2xl bg-[#1a1a1a] py-10 text-center">
            <CheckCircle2 className="h-14 w-14 text-green-400" />
            <p className="text-lg font-bold">Acesso desbloqueado!</p>
            <p className="text-sm text-gray-400">Verifique seu email para as instruções de acesso.</p>
          </div>
        ) : result ? (
          <div className="space-y-4 rounded-2xl bg-[#1a1a1a] p-5">
            <p className="text-center text-sm text-gray-400">Escaneie o QR ou copie o código PIX</p>
            {qrImage && (
              <div className="grid place-items-center">
                <img src={qrImage} alt="QR Code PIX" width={200} height={200} className="rounded-2xl border border-white/10 bg-white p-2" />
              </div>
            )}
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <p className="break-all font-mono text-xs text-gray-300">{result.qrCode}</p>
            </div>
            <button
              onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 py-3 text-sm font-semibold text-white hover:bg-purple-700"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copiado!" : "Copiar código PIX"}
            </button>
            <p className="flex items-center justify-center gap-2 text-xs text-gray-500">
              <Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento ({brl(result.valor)})
            </p>
          </div>
        ) : (
          <>
            {/* Pack selector */}
            {packs.length > 0 && (
              <div className="space-y-3">
                <p className="text-sm font-semibold text-gray-200">Escolha seu pack</p>
                <div className="grid grid-cols-3 gap-2">
                  {packs.map((pack, i) => (
                    <button
                      key={i}
                      onClick={() => setSelectedPackIndex(i)}
                      className={`relative flex flex-col items-center gap-1 rounded-2xl border p-3 text-center transition-all ${
                        selectedPackIndex === i
                          ? "border-purple-500 bg-purple-600/20 shadow-[0_0_12px_rgba(168,85,247,0.3)]"
                          : "border-white/10 bg-[#1a1a1a] hover:border-white/30"
                      }`}
                    >
                      {pack.featured && (
                        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full bg-yellow-400 px-2 py-0.5 text-[10px] font-bold text-black">
                          ⭐ POPULAR
                        </span>
                      )}
                      <p className="mt-1 text-sm font-bold text-white">{pack.label}</p>
                      <p className="text-xs font-semibold text-purple-300">
                        {brl(pack.priceCents / 100)}
                      </p>
                      <p className="text-[11px] text-gray-400">{pack.description}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Payment section */}
            <div className="space-y-4 rounded-2xl bg-[#1a1a1a] p-5">
              {view.fields.name !== "off" && (
                <label className="block text-sm font-medium text-gray-200" htmlFor="creator-name">
                  Nome {view.fields.name === "required" ? "*" : <span className="text-gray-500 font-normal">(opcional)</span>}
                  <input
                    id="creator-name"
                    value={payerName}
                    onChange={(e) => setPayerName(e.target.value)}
                    placeholder="Seu nome completo"
                    className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-purple-500 focus:outline-none"
                  />
                </label>
              )}
              <label className="block text-sm font-medium text-gray-200" htmlFor="creator-email">
                Email para entrega
                <input
                  id="creator-email"
                  value={payerEmail}
                  onChange={(e) => setPayerEmail(e.target.value)}
                  type="email"
                  placeholder="seu@email.com"
                  className="mt-1 w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-purple-500 focus:outline-none"
                />
              </label>

              {/* PIX / Card toggle */}
              <div className="flex gap-2">
                <button
                  onClick={() => setCreatorPayMethod("pix")}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-all ${
                    creatorPayMethod === "pix"
                      ? "border-purple-500 bg-purple-600/20 text-purple-300"
                      : "border-white/10 text-gray-400 hover:border-white/30"
                  }`}
                >
                  <QrCode className="h-4 w-4" /> PIX
                </button>
                <button
                  onClick={() => setCreatorPayMethod("card")}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-all ${
                    creatorPayMethod === "card"
                      ? "border-purple-500 bg-purple-600/20 text-purple-300"
                      : "border-white/10 text-gray-400 hover:border-white/30"
                  }`}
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
                    className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-purple-500 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <input
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="MM/AA"
                      className="flex-1 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-purple-500 focus:outline-none"
                    />
                    <input
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, "").slice(0, 4))}
                      inputMode="numeric"
                      placeholder="CVV"
                      className="w-24 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white placeholder:text-gray-500 focus:border-purple-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {criar.isError && (
                <p className="text-sm text-red-400">
                  {(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}
                </p>
              )}

              <button
                onClick={() => criar.mutate()}
                disabled={criar.isPending || !payerEmail || !nameOk}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 py-4 text-sm font-bold text-white shadow-lg shadow-purple-900/40 disabled:opacity-60 hover:from-purple-700 hover:to-pink-700"
              >
                {criar.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    {selectedPack
                      ? `Desbloquear ${selectedPack.label} · ${packPrice}`
                      : "Desbloquear agora"}
                  </>
                )}
              </button>
            </div>

            {/* Footer */}
            <p className="text-center text-xs text-gray-600">
              Acesso imediato · Pagamento discreto e seguro
            </p>
          </>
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

  return (
    <div className="min-h-dvh bg-gray-50">
      {/* Top bar */}
      <div className="border-b border-gray-200 bg-white px-6 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg" style={{ background: primary }} />
            <span className="font-semibold text-gray-800">{view.title}</span>
          </div>
          <span className="flex items-center gap-1.5 rounded-full border border-green-200 bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
            <ShieldCheck className="h-3.5 w-3.5" /> Checkout Seguro
          </span>
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="border-b border-gray-200 bg-white px-6 py-2.5">
        <div className="mx-auto max-w-5xl">
          <nav className="flex items-center gap-1.5 text-xs text-gray-400">
            <span>Carrinho</span>
            <span>›</span>
            <span>Dados</span>
            <span>›</span>
            <span className="border-b border-gray-700 font-semibold text-gray-700">Pagamento</span>
            <span>›</span>
            <span>Confirmação</span>
          </nav>
        </div>
      </div>

      {/* 2-column body */}
      <div className="mx-auto max-w-5xl px-4 py-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
          {/* Left column */}
          <div className="space-y-5">
            {paid ? (
              <div className="grid place-items-center gap-3 rounded-2xl border border-gray-200 bg-white py-12 text-center">
                <CheckCircle2 className="h-14 w-14" style={{ color: primary }} />
                <p className="text-lg font-bold text-gray-900">Pagamento confirmado!</p>
                <p className="text-sm text-gray-500">Obrigado. Você já pode fechar esta página.</p>
              </div>
            ) : result ? (
              <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6">
                <p className="font-semibold text-gray-800">PIX — Aguardando pagamento</p>
                <p className="text-sm text-gray-500">Escaneie o QR ou copie o código PIX</p>
                {qrImage && (
                  <div className="grid place-items-center">
                    <img src={qrImage} alt="QR Code PIX" width={220} height={220} className="rounded-xl border border-gray-200 bg-white p-2" />
                  </div>
                )}
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                  <p className="break-all font-mono text-xs text-gray-600">{result.qrCode}</p>
                </div>
                <button onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white" style={{ background: primary }}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiado!" : "Copiar código PIX"}
                </button>
                <p className="flex items-center justify-center gap-2 text-xs text-gray-400">
                  <Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento ({brl(result.valor)})
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-gray-200 bg-white p-6">
                {/* PIX / Card tabs */}
                <div className="mb-5 flex gap-2">
                  <button
                    onClick={() => setActiveMethod("pix")}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-all ${activeMethod === "pix" ? "text-white" : "border-gray-200 text-gray-500 hover:bg-gray-50"}`}
                    style={activeMethod === "pix" ? { borderColor: primary, background: primary } : {}}
                  >
                    <QrCode className="h-4 w-4" /> PIX
                  </button>
                  <button
                    onClick={() => setActiveMethod("card")}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-semibold transition-all ${activeMethod === "card" ? "text-white" : "border-gray-200 text-gray-500 hover:bg-gray-50"}`}
                    style={activeMethod === "card" ? { borderColor: primary, background: primary } : {}}
                  >
                    <CreditCard className="h-4 w-4" /> Cartão
                  </button>
                </div>

                {activeMethod === "pix" ? (
                  <div className="space-y-4">
                    <p className="text-sm font-semibold text-gray-700">Dados Pessoais</p>
                    <div className="grid grid-cols-2 gap-3">
                      {view.fields.name !== "off" && (
                        <label className="block text-xs font-medium text-gray-600" htmlFor="formal-name">
                          Nome Completo {view.fields.name === "required" ? "*" : <span className="font-normal text-gray-400">(opcional)</span>}
                          <input id="formal-name" value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="João Silva" className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:border-gray-400 focus:outline-none" />
                        </label>
                      )}
                      <label className="block text-xs font-medium text-gray-600" htmlFor="formal-cpf">
                        CPF
                        <input id="formal-cpf" value={payerCpf} onChange={(e) => setPayerCpf(e.target.value)} placeholder="000.000.000-00" className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:border-gray-400 focus:outline-none" />
                      </label>
                    </div>
                    <label className="block text-xs font-medium text-gray-600" htmlFor="formal-email">
                      Email
                      <input id="formal-email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} type="email" placeholder="joao@email.com" className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:border-gray-400 focus:outline-none" />
                    </label>
                    {criar.isError && <p className="text-sm text-red-500">{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}
                    <button onClick={() => criar.mutate()} disabled={criar.isPending || !nameOk} className="flex w-full items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold text-white shadow-md disabled:opacity-60" style={{ background: "#1a1a1a" }}>
                      {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Finalizar Pagamento →"}
                    </button>
                    <p className="flex items-center justify-center gap-1.5 text-xs text-gray-400">
                      <ShieldCheck className="h-4 w-4" /> Pagamento 100% seguro e criptografado
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-sm font-semibold text-gray-700">Cartão de Crédito</p>
                    <div>
                      <label className="block text-xs font-medium text-gray-600" htmlFor="formal-card-number">
                        Número do Cartão
                      </label>
                      <div className="relative mt-1">
                        <input id="formal-card-number" inputMode="numeric" placeholder="0000 0000 0000 0000" className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:border-gray-400 focus:outline-none" />
                        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex gap-1 text-[10px] font-bold text-gray-400">
                          <span>VISA</span><span>MC</span>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="block text-xs font-medium text-gray-600" htmlFor="formal-card-expiry">
                        Validade
                        <input id="formal-card-expiry" placeholder="MM/AA" className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:border-gray-400 focus:outline-none" />
                      </label>
                      <label className="block text-xs font-medium text-gray-600" htmlFor="formal-card-cvv">
                        CVV
                        <input id="formal-card-cvv" inputMode="numeric" placeholder="123" className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:border-gray-400 focus:outline-none" />
                      </label>
                    </div>
                    <label className="block text-xs font-medium text-gray-600" htmlFor="formal-card-holder">
                      Nome no Cartão
                      <input id="formal-card-holder" placeholder="JOAO SILVA" className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:border-gray-400 focus:outline-none" />
                    </label>
                    <label className="block text-xs font-medium text-gray-600" htmlFor="formal-installments">
                      Parcelamento
                      <select id="formal-installments" className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:border-gray-400 focus:outline-none">
                        <option>1x sem juros</option>
                        <option>2x sem juros</option>
                        <option>3x sem juros</option>
                      </select>
                    </label>
                    <button disabled className="flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl py-4 text-sm font-bold text-white opacity-60 shadow-md" style={{ background: "#1a1a1a" }}>
                      Cartão em breve
                    </button>
                    <p className="flex items-center justify-center gap-1.5 text-xs text-gray-400">
                      <ShieldCheck className="h-4 w-4" /> Pagamento 100% seguro e criptografado
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right sidebar */}
          <div className="lg:sticky lg:top-8 h-fit space-y-4 rounded-2xl border border-gray-200 bg-white p-5">
            <p className="font-semibold text-gray-800">Seu Pedido</p>
            <div className="flex gap-3">
              <div className="h-12 w-12 shrink-0 rounded-lg" style={{ background: `${primary}20` }} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-gray-800">{view.title}</p>
                {view.description && (
                  <p className="text-xs text-gray-500">{view.description.length > 60 ? `${view.description.slice(0, 60)}…` : view.description}</p>
                )}
              </div>
            </div>

            {/* Coupon input */}
            <div className="flex gap-2">
              <input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Cupom" className="flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm focus:outline-none" />
              <button className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50">OK</button>
            </div>

            {/* Price breakdown */}
            <div className="space-y-2 border-t border-gray-100 pt-3">
              <div className="flex justify-between text-sm text-gray-500">
                <span>Subtotal</span>
                <span>{displayValue}</span>
              </div>
              <div className="flex justify-between border-t border-gray-100 pt-2 text-sm font-bold text-gray-900">
                <span>Total</span>
                <span>{displayValue}</span>
              </div>
            </div>

            {/* Trust badges grid */}
            <div className="grid grid-cols-2 gap-1.5 border-t border-gray-100 pt-3">
              {["SSL 256", "PCI DSS", "VISA/MC", "30 dias"].map((b) => (
                <div key={b} className="flex items-center justify-center rounded-lg border border-gray-100 bg-gray-50 py-1.5 text-[10px] font-medium text-gray-500">{b}</div>
              ))}
            </div>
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

  return (
    <div className="flex min-h-dvh flex-col bg-gray-50">
      {/* Header */}
      <div className="border-b border-gray-200 bg-white px-6 py-3">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg" style={{ background: primary }} />
            <span className="font-semibold text-gray-800">{view.title}</span>
          </div>
          {cobrancaIdShort && <span className="text-xs text-gray-500">Pedido #{cobrancaIdShort}</span>}
        </div>
      </div>

      {/* Progress bar */}
      <div className="border-b border-gray-200 bg-white px-6 py-3">
        <div className="mx-auto max-w-3xl">
          <div className="flex items-center gap-1">
            {steps.map((step, i) => (
              <div key={step} className="flex items-center gap-1">
                <span className={`text-xs font-medium ${i < activeStepIdx ? "text-green-600" : i === activeStepIdx ? "border-b-2 border-gray-900 pb-px text-gray-900" : "text-gray-400"}`}>
                  {i < activeStepIdx ? `✓ ${step}` : step}
                </span>
                {i < steps.length - 1 && <span className="mx-1 text-gray-300 text-xs">→</span>}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Collapsible order summary bar */}
      <button
        onClick={() => setShowSummary((v) => !v)}
        className="w-full border-b border-gray-200 bg-white px-6 py-3 text-left hover:bg-gray-50"
      >
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-medium text-gray-700">
            🛒 {showSummary ? "Ocultar" : "Ver"} resumo do pedido
            <ChevronDown className={`h-4 w-4 transition-transform ${showSummary ? "rotate-180" : ""}`} />
          </span>
          <span className="text-sm font-bold" style={{ color: primary }}>{displayValue}</span>
        </div>
        {showSummary && (
          <div className="mx-auto mt-3 max-w-3xl flex items-center gap-3">
            <div className="h-10 w-10 shrink-0 rounded-lg" style={{ background: `${primary}20` }} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-800">{view.title}</p>
              {view.description && <p className="text-xs text-gray-500">{view.description.length > 60 ? `${view.description.slice(0, 60)}…` : view.description}</p>}
            </div>
          </div>
        )}
      </button>

      <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 space-y-5">
        {paid ? (
          <div className="grid place-items-center gap-3 rounded-2xl border border-gray-200 bg-white py-12 text-center">
            <CheckCircle2 className="h-14 w-14" style={{ color: primary }} />
            <p className="text-lg font-bold text-gray-900">Pagamento confirmado!</p>
            <p className="text-sm text-gray-500">Obrigado. Você já pode fechar esta página.</p>
          </div>
        ) : result ? (
          <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6">
            <p className="font-semibold text-gray-800">PIX — Aguardando pagamento</p>
            <p className="text-sm text-gray-500">Escaneie o QR ou copie o código PIX</p>
            {qrImage && (
              <div className="grid place-items-center">
                <img src={qrImage} alt="QR Code PIX" width={220} height={220} className="rounded-xl border border-gray-200 bg-white p-2" />
              </div>
            )}
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
              <p className="break-all font-mono text-xs text-gray-600">{result.qrCode}</p>
            </div>
            <button onClick={() => { navigator.clipboard?.writeText(result.qrCode); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white" style={{ background: primary }}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiado!" : "Copiar código PIX"}
            </button>
            <p className="flex items-center justify-center gap-2 text-xs text-gray-400">
              <Loader2 className="h-3 w-3 animate-spin" /> Aguardando pagamento ({brl(result.valor)})
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
            {/* Payment method tabs */}
            <div className="flex border-b border-gray-200">
              {payTabs.map(({ id, label }) => (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`flex-1 py-3 text-xs font-semibold transition-colors ${activeTab === id ? "border-b-2 text-gray-900" : "text-gray-400 hover:text-gray-600"}`}
                  style={activeTab === id ? { borderColor: primary, color: primary } : {}}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-6 space-y-4">
              {activeTab === "pix" && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {view.fields.name !== "off" && (
                      <label className="col-span-full block text-xs font-medium text-gray-600" htmlFor="completo-name">
                        Nome Completo {view.fields.name === "required" ? "*" : <span className="font-normal text-gray-400">(opcional)</span>}
                        <input id="completo-name" value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="João Silva" className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:outline-none" />
                      </label>
                    )}
                    <label className="block text-xs font-medium text-gray-600" htmlFor="completo-email">
                      Email
                      <input id="completo-email" value={payerEmail} onChange={(e) => setPayerEmail(e.target.value)} type="email" placeholder="joao@email.com" className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:outline-none" />
                    </label>
                    <label className="block text-xs font-medium text-gray-600" htmlFor="completo-cpf">
                      CPF
                      <input id="completo-cpf" value={payerCpf} onChange={(e) => setPayerCpf(e.target.value)} placeholder="000.000.000-00" className="mt-1 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:outline-none" />
                    </label>
                  </div>

                  <input value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} placeholder="Cupom de desconto (opcional)" className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm focus:outline-none" />

                  {/* Price summary box */}
                  <div className="rounded-xl bg-gray-50 p-4 space-y-2">
                    <div className="flex justify-between text-sm text-gray-500">
                      <span>Subtotal</span>
                      <span>{displayValue}</span>
                    </div>
                    <div className="flex justify-between border-t border-gray-200 pt-2 text-sm font-bold text-gray-900">
                      <span>Total</span>
                      <span>{displayValue}</span>
                    </div>
                  </div>

                  {criar.isError && <p className="text-sm text-red-500">{(criar.error as { message?: string })?.message ?? "Não foi possível gerar o pagamento."}</p>}

                  <div className="flex gap-3">
                    <button className="flex-1 rounded-xl border border-gray-200 py-3 text-sm font-semibold text-gray-600 hover:bg-gray-50">
                      ← Voltar
                    </button>
                    <button onClick={() => criar.mutate()} disabled={criar.isPending || !nameOk} className="flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white disabled:opacity-60" style={{ background: "#1a1a1a" }}>
                      {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Confirmar Pagamento →"}
                    </button>
                  </div>
                </>
              )}

              {activeTab === "card" && (
                <div className="space-y-3">
                  <input inputMode="numeric" placeholder="Número do cartão" className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm focus:outline-none" />
                  <div className="grid grid-cols-2 gap-3">
                    <input placeholder="MM/AA" className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm focus:outline-none" />
                    <input inputMode="numeric" placeholder="CVV" className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm focus:outline-none" />
                  </div>
                  <input placeholder="Nome no cartão" className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm focus:outline-none" />
                  <button disabled className="w-full cursor-not-allowed rounded-xl py-3 text-sm font-semibold text-white opacity-60" style={{ background: "#1a1a1a" }}>
                    Cartão em breve
                  </button>
                </div>
              )}

              {activeTab === "boleto" && (
                <div className="grid place-items-center gap-3 py-8 text-center">
                  <span className="text-4xl">📄</span>
                  <p className="font-medium text-gray-700">Boleto disponível em breve</p>
                  <p className="text-xs text-gray-400">Estamos trabalhando para adicionar esta opção.</p>
                </div>
              )}

              {activeTab === "wallet" && (
                <div className="grid place-items-center gap-3 py-8 text-center">
                  <span className="text-4xl">💰</span>
                  <p className="font-medium text-gray-700">Wallet disponível em breve</p>
                  <p className="text-xs text-gray-400">Estamos trabalhando para adicionar esta opção.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-gray-200 bg-white py-4 text-center text-xs text-gray-400">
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
