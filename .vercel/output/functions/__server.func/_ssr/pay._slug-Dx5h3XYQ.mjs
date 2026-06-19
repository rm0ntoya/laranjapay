import { r as reactExports, j as jsxRuntimeExports } from "../_libs/react.mjs";
import { a as useQuery, b as useMutation } from "../_libs/tanstack__react-query.mjs";
import { Q as QRCode } from "../_libs/qrcode.mjs";
import { g as getCheckoutFn, c as criarCheckoutCobrancaFn, a as getCheckoutStatusFn } from "./payment-link.functions-CR3JXj98.mjs";
import { a as Route$w } from "./router-Ca8NXZq8.mjs";
import "../_libs/seroval.mjs";
import "../_libs/postgres.mjs";
import { v as LoaderCircle, w as CircleCheck, a3 as Check, x as Copy, S as ShieldCheck } from "../_libs/lucide-react.mjs";
import "../_libs/tanstack__query-core.mjs";
import "../_libs/dijkstrajs.mjs";
import "fs";
import "../_libs/pngjs.mjs";
import "zlib";
import "buffer";
import "util";
import "stream";
import "assert";
import "./admin.functions-lx9n4r-1.mjs";
import "./server-BxFQHpYz.mjs";
import "node:async_hooks";
import "../_libs/h3-v2.mjs";
import "../_libs/rou3.mjs";
import "../_libs/srvx.mjs";
import "node:stream";
import "../_libs/tanstack__router-core.mjs";
import "../_libs/cookie-es.mjs";
import "../_libs/seroval-plugins.mjs";
import "../_libs/tanstack__history.mjs";
import "node:stream/web";
import "../_libs/tanstack__react-router.mjs";
import "../_libs/react-dom.mjs";
import "async_hooks";
import "crypto";
import "../_libs/isbot.mjs";
import "../_libs/zod.mjs";
import "./auth-middleware-U326-Phe.mjs";
import "./session-C59decqQ.mjs";
import "../_libs/iron-session.mjs";
import "../_libs/cookie.mjs";
import "../_libs/iron-webcrypto.mjs";
import "../_libs/uncrypto.mjs";
import "node:crypto";
import "./client-C0GS3r44.mjs";
import "./index-B56J1pmb.mjs";
import "./api-request-logs-D-xNcQIL.mjs";
import "../_libs/drizzle-orm.mjs";
import "os";
import "net";
import "tls";
import "perf_hooks";
import "./contas-DDIxwOxx.mjs";
import "./transacoes-4n2rYAxz.mjs";
import "./security-_znQzrXR.mjs";
import "./kyc-B4OyuALy.mjs";
import "./payment-links-DNqLy5sm.mjs";
import "./products-Cicf4h9Z.mjs";
import "./link-assets-DPpS-pFc.mjs";
import "./contatos-BEzs5q0h.mjs";
import "./tickets-BI66Bh2a.mjs";
import "./notificacoes-DcfE2_HS.mjs";
import "./login-events-n3_FXNMM.mjs";
import "./fees-Di-fo66A.mjs";
import "./webhook-deliveries-Cjgdvpl4.mjs";
import "./client-Be6LcfOk.mjs";
import "./kyc-CxI3RJVe.mjs";
import "./errors-DCp6SoFk.mjs";
import "./notificacoes-B47GDz5h.mjs";
import "./sign-2SvllH9P.mjs";
import "./cobranca-ZkmU1nbz.mjs";
import "./fee-engine-nDIOvC5J.mjs";
import "./ledger-CIKOnz2e.mjs";
import "./api-signature-CCRLFUaO.mjs";
const brl = (n) => new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
}).format(n);
function CheckoutPage() {
  const {
    slug
  } = Route$w.useParams();
  const {
    data: view,
    isLoading
  } = useQuery({
    queryKey: ["checkout", slug],
    queryFn: () => getCheckoutFn({
      data: {
        slug
      }
    })
  });
  const [payerName, setPayerName] = reactExports.useState("");
  const [amount, setAmount] = reactExports.useState("");
  const [coupon, setCoupon] = reactExports.useState("");
  const [result, setResult] = reactExports.useState(null);
  const [qrImage, setQrImage] = reactExports.useState("");
  const [paid, setPaid] = reactExports.useState(false);
  const [copied, setCopied] = reactExports.useState(false);
  reactExports.useEffect(() => {
    if (!result?.qrCode) {
      setQrImage("");
      return;
    }
    let active = true;
    QRCode.toDataURL(result.qrCode, {
      margin: 1,
      width: 220
    }).then((url) => {
      if (active) setQrImage(url);
    }).catch(() => {
      if (active) setQrImage("");
    });
    return () => {
      active = false;
    };
  }, [result?.qrCode]);
  const criar = useMutation({
    mutationFn: () => criarCheckoutCobrancaFn({
      data: {
        slug,
        payerName: payerName || void 0,
        amountCents: view?.priceMode === "open" && amount ? Math.round(parseFloat(amount.replace(",", ".")) * 100) : void 0,
        couponCode: coupon || void 0
      }
    }),
    onSuccess: (r) => {
      setResult({
        cobrancaId: r.cobrancaId,
        qrCode: r.qrCode,
        valor: r.valorExibicao
      });
      pollStatus(r.cobrancaId);
    }
  });
  const pollStatus = (cobrancaId) => {
    const iv = setInterval(async () => {
      const s = await getCheckoutStatusFn({
        data: {
          cobrancaId
        }
      });
      if (s.status === "paid") {
        setPaid(true);
        clearInterval(iv);
      }
      if (s.status === "expired" || s.status === "not_found") clearInterval(iv);
    }, 3e3);
    setTimeout(() => clearInterval(iv), 30 * 60 * 1e3);
  };
  if (isLoading) return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid min-h-dvh place-items-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-8 w-8 animate-spin text-primary" }) });
  if (!view) return /* @__PURE__ */ jsxRuntimeExports.jsx(Centered, { title: "Link não encontrado", subtitle: "Verifique o endereço e tente novamente." });
  if (view.paused) return /* @__PURE__ */ jsxRuntimeExports.jsx(Centered, { title: "Pagamento indisponível", subtitle: "Este link está pausado no momento." });
  if (view.expired) return /* @__PURE__ */ jsxRuntimeExports.jsx(Centered, { title: "Link expirado", subtitle: "Este link de pagamento não está mais ativo." });
  if (view.exhausted) return /* @__PURE__ */ jsxRuntimeExports.jsx(Centered, { title: "Limite atingido", subtitle: "Este link já atingiu o número máximo de pagamentos." });
  const primary = view.primaryColor;
  const banner = view.bannerAssetId ? `center/cover url(/api/link-asset/${view.bannerAssetId})` : `linear-gradient(135deg, ${view.primaryColor}, ${view.accentColor})`;
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "min-h-dvh bg-muted/30 py-8", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "mx-auto max-w-md overflow-hidden rounded-3xl border border-border bg-card shadow-elevated", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "h-28", style: {
      background: banner
    } }),
    /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-5 p-6", children: [
      /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-xl font-bold text-foreground", children: view.title }),
        view.description && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-1 text-sm text-muted-foreground", children: view.description })
      ] }),
      paid ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "grid place-items-center gap-3 py-8 text-center", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(CircleCheck, { className: "h-14 w-14", style: {
          color: primary
        } }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-lg font-bold text-foreground", children: "Pagamento confirmado!" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-muted-foreground", children: "Obrigado. Você já pode fechar esta página." })
      ] }) : result ? /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-4", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-center text-sm text-muted-foreground", children: "Escaneie o QR ou copie o código PIX" }),
        qrImage && /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid place-items-center", children: /* @__PURE__ */ jsxRuntimeExports.jsx("img", { src: qrImage, alt: "QR Code PIX", width: 220, height: 220, className: "rounded-2xl border border-border bg-white p-2" }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "rounded-2xl border border-border bg-background p-4", children: /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "break-all font-mono text-xs text-foreground", children: result.qrCode }) }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("button", { onClick: () => {
          navigator.clipboard?.writeText(result.qrCode);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }, className: "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white", style: {
          background: primary
        }, children: [
          copied ? /* @__PURE__ */ jsxRuntimeExports.jsx(Check, { className: "h-4 w-4" }) : /* @__PURE__ */ jsxRuntimeExports.jsx(Copy, { className: "h-4 w-4" }),
          " ",
          copied ? "Copiado!" : "Copiar código PIX"
        ] }),
        /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "flex items-center justify-center gap-2 text-xs text-muted-foreground", children: [
          /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-3 w-3 animate-spin" }),
          " Aguardando pagamento (",
          brl(result.valor),
          ")"
        ] })
      ] }) : /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "space-y-3", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-3xl font-bold", style: {
          color: primary
        }, children: view.priceMode === "fixed" && view.amountCents ? brl(view.amountCents / 100) : view.priceMode === "open" ? "Você escolhe" : view.amountCents ? brl(view.amountCents / 100) : "" }),
        view.priceMode === "open" && /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: amount, onChange: (e) => setAmount(e.target.value), inputMode: "decimal", placeholder: "Valor (R$)", className: "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" }),
        view.collectPayerName && /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: payerName, onChange: (e) => setPayerName(e.target.value), placeholder: "Seu nome", className: "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("input", { value: coupon, onChange: (e) => setCoupon(e.target.value.toUpperCase()), placeholder: "Cupom de desconto (opcional)", className: "w-full rounded-xl border border-border bg-background px-4 py-3 text-sm" }),
        view.feeMode === "pass" && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-xs text-muted-foreground", children: "A taxa de processamento será somada ao valor." }),
        criar.isError && /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "text-sm text-destructive", children: criar.error?.message ?? "Não foi possível gerar o pagamento." }),
        /* @__PURE__ */ jsxRuntimeExports.jsx("button", { onClick: () => criar.mutate(), disabled: criar.isPending || view.collectPayerName && !payerName || view.priceMode === "open" && !amount, className: "flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-sm font-semibold text-white disabled:opacity-60", style: {
          background: primary
        }, children: criar.isPending ? /* @__PURE__ */ jsxRuntimeExports.jsx(LoaderCircle, { className: "h-4 w-4 animate-spin" }) : "Pagar com PIX" })
      ] }),
      /* @__PURE__ */ jsxRuntimeExports.jsxs("p", { className: "flex items-center justify-center gap-1.5 pt-2 text-[11px] text-muted-foreground", children: [
        /* @__PURE__ */ jsxRuntimeExports.jsx(ShieldCheck, { className: "h-3.5 w-3.5" }),
        " Pagamento seguro via LaranjaPay"
      ] })
    ] })
  ] }) });
}
function Centered({
  title,
  subtitle
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("div", { className: "grid min-h-dvh place-items-center bg-muted/30 px-4", children: /* @__PURE__ */ jsxRuntimeExports.jsxs("div", { className: "max-w-sm rounded-3xl border border-border bg-card p-8 text-center shadow-elevated", children: [
    /* @__PURE__ */ jsxRuntimeExports.jsx("h1", { className: "text-lg font-bold text-foreground", children: title }),
    /* @__PURE__ */ jsxRuntimeExports.jsx("p", { className: "mt-2 text-sm text-muted-foreground", children: subtitle })
  ] }) });
}
export {
  CheckoutPage as component
};
