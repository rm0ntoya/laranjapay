import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import QRCode from "qrcode";
import { Loader2, Copy, Check, CheckCircle2, ShieldCheck, QrCode, Store } from "lucide-react";
import { getCheckoutFn, criarCheckoutCobrancaFn, getCheckoutStatusFn } from "@/lib/api/payment-link.functions";
import { isValidCPF } from "@/domain/cpf";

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

  if (isLoading) return <div className="grid min-h-dvh place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!view) return <Centered title="Link não encontrado" subtitle="Verifique o endereço e tente novamente." />;
  if (view.paused) return <Centered title="Pagamento indisponível" subtitle="Este link está pausado no momento." />;
  if (view.expired) return <Centered title="Link expirado" subtitle="Este link de pagamento não está mais ativo." />;
  if (view.exhausted) return <Centered title="Limite atingido" subtitle="Este link já atingiu o número máximo de pagamentos." />;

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
